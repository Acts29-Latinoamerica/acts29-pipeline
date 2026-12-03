// Orquesta la sincronización: lee el Sheet, pide el estado a la base, decide (plan.js),
// escribe en el Sheet y guarda todo en la base de una sola vez (sheet_sync_apply).
// La base se toca solo con dos funciones (rpc), así que se puede probar con datos de
// ejemplo sin Supabase ni Google.
import { leerTabla, canonApp, haciaApp, haciaSheet, filaNueva, claveFila, mostrar } from './campos.js';
import { planificar, LIMITE_QUITADAS } from './plan.js';
import { partirNombre, norm } from './texto.js';

/**
 * @typedef {(fn: string, args: Record<string, unknown>) => Promise<any>} Rpc
 * @typedef {{ leer: () => Promise<string[][]>, escribir: (c: { fila: number, columna: number, valor: string }[]) => Promise<void>, borrarFila?: (fila: number) => Promise<void>, borrarFilas?: (filas: number[]) => Promise<void> }} Sheets
 * @typedef {{ rpc: Rpc, sheets: Sheets, token?: string | null, incluirEjemplo?: boolean, filasSolas?: boolean }} Ctx
 *   filasSolas: agrega y quita filas del Sheet sin esperar al botón (acordado con Facundo el 2 dic 2026)
 * @typedef {'boton'|'semanal'|'auto'|'hora'} Origen
 */

/** @param {Ctx} ctx */
const estadoDe = async (ctx) => /** @type {import('./plan.js').Estado} */ (await ctx.rpc('sheet_sync_state', { p_token: ctx.token ?? null }));
/** @param {Ctx} ctx @param {Record<string, unknown>} plan @param {Origen|'accion'} origen */
const aplicar = (ctx, plan, origen) => ctx.rpc('sheet_sync_apply', { p_plan: plan, p_origin: origen, p_token: ctx.token ?? null });

/** Como mucho, cuántas personas se agregan solas al Sheet por corrida (el resto, en la siguiente). */
export const MAX_AGREGAR = 10;

/**
 * Agrega solas al final del Sheet a las personas que van al Dashboard y no están (lista «falta»).
 * Cambia el plan y devuelve las celdas a escribir. No se conecta a nada.
 * @param {{ tabla: import('./campos.js').Tabla, estado: import('./plan.js').Estado, plan: ReturnType<typeof planificar>['plan'], hoy: string }} x
 */
export function filasParaAgregar({ tabla, estado, plan, hoy }) {
	/** @type {{ fila: number, columna: number, valor: string }[]} */
	const celdas = [];
	let fila = tabla.ultimaFila;
	let agregadas = 0;
	for (const x of [...plan.pending]) {
		if (x.kind !== 'falta' || agregadas >= MAX_AGREGAR) continue;
		const p = estado.people.find((y) => y.id === x.person_id);
		if (!p) continue;
		const a = canonApp(p);
		const nombre = `${p.first_name} ${p.last_name}`.trim();
		// si hay una fila con su email o nombre, no se duplica: queda en la lista para que alguien decida
		if (tabla.filas.some((f) => (a.email && f.emails.includes(a.email)) || norm(f.nombre) === norm(nombre))) continue;
		fila++;
		if ((tabla.valores[fila - 1] ?? []).some((c) => String(c ?? '').trim())) {
			plan.pending.push({ kind: 'aviso', data: { texto: `No agregué a ${nombre} al Sheet: la fila ${fila}, debajo de la tabla, no está vacía.` } });
			break;
		}
		for (const c of filaNueva(p, tabla, hoy)) celdas.push({ fila, columna: c.columna, valor: c.valor });
		plan.links.push({ person_id: p.id, sheet_key: claveFila(a.email ? [a.email] : [], nombre), sheet_row: fila, linked_by: 'agregada_sheet', base_app: a, base_sheet: a });
		plan.events.push({ person_id: p.id, kind: 'stage', summary: `Se agregó solo al Pipeline Dashboard (Sheet), fila ${fila}.` });
		plan.pending.splice(plan.pending.indexOf(x), 1);
		agregadas++;
	}
	/** @type {any} */ (plan.summary).agregadas = agregadas;
	plan.summary.faltan -= agregadas;
	return celdas;
}

/**
 * Quita solas del Sheet las filas de quienes ya no van (lista «sacar»): salieron del pipeline,
 * son ancianos de su iglesia o pasaron a iglesia establecida. Si son demasiadas de golpe, no
 * borra ninguna (puede ser un error) y avisa. Devuelve los números de fila a borrar y el cambio
 * del plan, que se aplica recién si el Sheet aceptó el borrado.
 * @param {ReturnType<typeof planificar>['plan']} plan
 */
export function filasParaQuitar(plan) {
	const sacar = plan.pending.filter((x) => x.kind === 'sacar' && x.person_id != null && x.data?.fila);
	if (!sacar.length) return { filas: [], confirmar: () => {} };
	if (sacar.length > LIMITE_QUITADAS) {
		plan.pending.push({ kind: 'aviso', data: { texto: `Hay ${sacar.length} personas para sacar del Sheet de una vez. Por las dudas no borré ninguna fila: revísalas en «Para sacar del Sheet».` } });
		return { filas: [], confirmar: () => {} };
	}
	return {
		filas: sacar.map((x) => /** @type {number} */ (x.data.fila)),
		confirmar: () => {
			for (const x of sacar) {
				const pid = /** @type {number} */ (x.person_id);
				plan.pending.splice(plan.pending.indexOf(x), 1);
				plan.links = plan.links.filter((l) => l.person_id !== pid);
				plan.unlinks.push(pid);
				plan.events.push({ person_id: pid, kind: 'stage', summary: `Se quitó solo del Pipeline Dashboard (Sheet), fila ${x.data.fila}. ${x.data.motivo ?? ''}`.trim() });
			}
			/** @type {any} */ (plan.summary).sacadas = sacar.length;
			plan.summary.sacar -= sacar.length;
		}
	};
}

/** Sincronización completa. @param {Ctx} ctx @param {Origen} origen @param {string} [hoy] AAAA-MM-DD */
export async function sincronizar(ctx, origen, hoy = new Date().toISOString().slice(0, 10)) {
	try {
		const [estado, valores] = await Promise.all([estadoDe(ctx), ctx.sheets.leer()]);
		const tabla = leerTabla(valores);
		const { plan, escrituras } = planificar({ tabla, estado, incluirEjemplo: ctx.incluirEjemplo, hoy });
		const nuevas = ctx.filasSolas ? filasParaAgregar({ tabla, estado, plan, hoy }) : [];
		// Primero el Sheet: si falla, no se guarda nada y la próxima corrida lo intenta de nuevo.
		// Las filas nuevas van debajo de la tabla, así que no corren los números de las demás.
		await ctx.sheets.escribir([...escrituras, ...nuevas]);
		plan.summary.celdas_escritas = escrituras.length + nuevas.length;
		/** @type {string | null} */
		let aviso = null;
		if (ctx.filasSolas) {
			const q = filasParaQuitar(plan);
			if (q.filas.length) {
				try {
					// los números son de la lectura de recién y se borran de abajo hacia arriba
					if (ctx.sheets.borrarFilas) await ctx.sheets.borrarFilas(q.filas);
					else for (const n of [...q.filas].sort((a, b) => b - a)) await /** @type {Required<Sheets>} */ (ctx.sheets).borrarFila(n);
					q.confirmar();
				} catch (e) {
					aviso = `No pude quitar filas del Sheet: ${e instanceof Error ? e.message : e}`;
					/** @type {any} */ (plan.summary).aviso = aviso;
				}
			}
		}
		await aplicar(ctx, plan, origen);
		if (aviso) throw new Error(`Se guardó lo demás. ${aviso}`);
		return plan.summary;
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		if (!/Sin permiso|Se guardó lo demás/.test(msg)) await aplicar(ctx, { error: msg }, origen).catch(() => {});
		throw e;
	}
}

/** Busca la fila de una persona en el Sheet por su clave (email o nombre), nunca por el número de fila. */
async function filaActual(/** @type {Ctx} */ ctx, /** @type {string} */ clave) {
	const tabla = leerTabla(await ctx.sheets.leer());
	const fila = tabla.filas.find((f) => f.clave === clave);
	if (!fila) throw new Error('No encuentro a esta persona en el Sheet. Sincroniza de nuevo y vuelve a intentarlo.');
	return { tabla, fila };
}

/**
 * El coordinador elige qué valor queda en un conflicto.
 * @param {Ctx} ctx @param {number} id @param {'app'|'sheet'|'dismissed'} eleccion
 */
export async function resolverConflicto(ctx, id, eleccion) {
	const estado = await estadoDe(ctx);
	const k = estado.conflicts.find((c) => c.id === id);
	if (!k) throw new Error('Ese conflicto ya se resolvió.');
	const p = estado.people.find((x) => x.id === k.person_id);
	const v = estado.links.find((l) => l.person_id === k.person_id);
	if (!p || !v) throw new Error('No encuentro la ficha o su fila del Sheet.');
	const campo = /** @type {import('./campos.js').Campo} */ (k.field);
	const actualApp = canonApp(p)[campo];
	/** @type {Record<string, any>} */
	const plan = { conflicts_close: [{ id, status: eleccion }], summary: { conflicto: id, eleccion } };

	if (eleccion === 'sheet') {
		const r = haciaApp(campo, k.sheet_value ?? '', p);
		if ('motivo' in r) {
			if (campo === 'etapa' && actualApp.startsWith('fuera:') && k.sheet_value) {
				// el coordinador decide volverlo al pipeline: se reactiva con la etapa del Sheet
				plan.updates = [{ person_id: p.id, patch: { stage: k.sheet_value, assessment_step: k.sheet_value === 'ass' ? 1 : null, pipeline_status: 'active' } }];
			} else throw new Error(r.motivo);
		} else plan.updates = [{ person_id: p.id, patch: r.patch }];
		if (campo === 'etapa') plan.events = [{ person_id: p.id, kind: 'stage', summary: `Etapa elegida del Pipeline Dashboard (Sheet): ${mostrar('etapa', actualApp)} → ${mostrar('etapa', k.sheet_value)}.` }];
		plan.links = [{ person_id: p.id, sheet_key: v.sheet_key, base_app: { [campo]: k.sheet_value ?? '' }, base_sheet: { [campo]: k.sheet_value ?? '' } }];
	} else if (eleccion === 'app') {
		const { tabla, fila } = await filaActual(ctx, v.sheet_key);
		const w = haciaSheet(campo, actualApp, fila, tabla, p);
		if ('motivo' in w) throw new Error(`${w.motivo} Elige «Dejar así» si quieres que cada lado quede como está.`);
		await ctx.sheets.escribir(w.celdas.map((c) => ({ fila: fila.fila, columna: c.columna, valor: c.valor })));
		plan.links = [{ person_id: p.id, sheet_key: campo === 'email' ? claveFila([actualApp], fila.nombre) : v.sheet_key, base_app: { [campo]: actualApp }, base_sheet: { [campo]: actualApp } }];
	} else {
		plan.links = [{ person_id: p.id, sheet_key: v.sheet_key, base_app: { [campo]: actualApp }, base_sheet: { [campo]: k.sheet_value ?? '' } }];
	}
	return aplicar(ctx, plan, 'accion');
}

/** Agrega a una persona al final de la tabla del Sheet y devuelve el vínculo nuevo. */
async function agregarFila(/** @type {Ctx} */ ctx, /** @type {import('./campos.js').PersonaApp} */ p, /** @type {string} */ hoy) {
	const tabla = leerTabla(await ctx.sheets.leer());
	const a = canonApp(p);
	const nombre = `${p.first_name} ${p.last_name}`.trim();
	if (tabla.filas.some((f) => (a.email && f.emails.includes(a.email)) || norm(f.nombre) === norm(nombre)))
		throw new Error('Ya hay una fila con ese email o nombre en el Sheet. Sincroniza de nuevo para que se unan.');
	const fila = tabla.ultimaFila + 1;
	const ocupada = (tabla.valores[fila - 1] ?? []).some((c) => String(c ?? '').trim());
	if (ocupada) throw new Error(`La fila ${fila} del Sheet no está vacía; no escribo encima. Revisa el final de la tabla.`);
	const celdas = filaNueva(p, tabla, hoy);
	await ctx.sheets.escribir(celdas.map((c) => ({ fila, columna: c.columna, valor: c.valor })));
	return { person_id: p.id, sheet_key: claveFila(a.email ? [a.email] : [], nombre), sheet_row: fila, linked_by: 'agregada_sheet', base_app: a, base_sheet: a };
}

/** Motivos para confirmar por qué alguien salió del Sheet (lista «quitada»). */
const MOTIVO = { m_abandono: 'abandono', m_transicion: 'transicion', m_establecida: 'establecida', m_pausa: 'pausa', m_no_recomendado: 'no_recomendado' };

/**
 * Acciones sobre las listas de pendientes.
 *   nueva/dudosa: crear · vincular · ignorar
 *   falta/espera: agregar · todavia · anciano
 *   sacar: quitar · si · volver · ignorar
 *   quitada: m_abandono · m_transicion · m_establecida · m_pausa · m_no_recomendado · m_error
 * @param {Ctx} ctx @param {number} id @param {string} accion @param {string} hoy AAAA-MM-DD
 */
export async function accionPendiente(ctx, id, accion, hoy) {
	const estado = await estadoDe(ctx);
	const x = (estado.pending ?? []).find((y) => y.id === id);
	if (!x) throw new Error('Ese pendiente ya no está. Puede que otra persona lo haya resuelto.');
	const p = x.person_id ? estado.people.find((y) => y.id === x.person_id) : undefined;
	if (x.person_id && !p) throw new Error('No encuentro la ficha.');
	const persona = /** @type {import('./campos.js').PersonaApp} */ (p);
	/** @type {Record<string, any>} */
	const plan = { pending_delete: [id], summary: { pendiente: id, accion } };

	if (accion === 'ignorar') {
		plan.ignore = [x.sheet_key ?? `persona:${x.person_id}`];
	} else if (accion === 'todavia' || accion === 'anciano' || accion === 'si') {
		plan.updates = [{ person_id: persona.id, patch: { dashboard: accion } }];
	} else if (accion === 'quitar') {
		const v = estado.links.find((l) => l.person_id === persona.id);
		if (!v) throw new Error('No encuentro su fila del Sheet. Sincroniza de nuevo.');
		// se busca por la clave (su email o su nombre), recién leída: nunca por un número de fila viejo
		const { fila } = await filaActual(ctx, v.sheet_key);
		await /** @type {Required<Sheets>} */ (ctx.sheets).borrarFila(fila.fila);
		plan.unlinks = [persona.id];
		plan.events = [{ person_id: persona.id, kind: 'stage', summary: `Se quitó del Pipeline Dashboard (Sheet), fila ${fila.fila}.` }];
	} else if (accion === 'volver') {
		await ctx.rpc('registrar_salida', { p_person: persona.id, p_motivo: 'volver', p_fecha: hoy, p_nota: 'sigue en el Pipeline Dashboard', p_etapa: x.data?.etapa || null });
		plan.updates = [{ person_id: persona.id, patch: { dashboard: 'si' } }];
	} else if (accion in MOTIVO) {
		await ctx.rpc('registrar_salida', { p_person: persona.id, p_motivo: MOTIVO[/** @type {keyof typeof MOTIVO} */ (accion)], p_fecha: persona.left_on ?? hoy, p_nota: null, p_etapa: null });
	} else if (accion === 'm_error') {
		// fue un error: vuelve al pipeline con su etapa y se lo agrega de nuevo al Sheet
		await ctx.rpc('registrar_salida', { p_person: persona.id, p_motivo: 'volver', p_fecha: hoy, p_nota: 'se había quitado del Sheet por error', p_etapa: x.data?.etapa || null });
		plan.links = [await agregarFila(ctx, { ...persona, pipeline_status: 'active', stage: x.data?.etapa || persona.stage || 'rec' }, hoy)];
	} else if (accion === 'crear') {
		const d = x.data;
		if (!d.region_id) throw new Error('La fila no tiene un país de la red: completalo en el Sheet y sincronizá de nuevo.');
		const [first_name, last_name] = partirNombre(d.nombre);
		plan.create = [{
			sheet_key: x.sheet_key,
			person: { first_name, last_name, region_id: d.region_id, country: d.pais, city: d.ciudad, email: d.email, stage: d.etapa || 'rec', church_name: d.iglesia },
			base_sheet: d.base_sheet ?? {},
			base_app: { etapa: d.etapa || 'rec', pais: d.pais, ciudad: d.ciudad, email: d.email, iglesia: d.iglesia }
		}];
	} else if (accion === 'vincular') {
		if (!x.candidate_id || !x.sheet_key) throw new Error('No hay a quién vincular.');
		// sin bases: la próxima sincronización compara de cero y muestra lo que no coincida
		plan.links = [{ person_id: x.candidate_id, sheet_key: x.sheet_key, linked_by: 'manual', base_sheet: {}, base_app: {} }];
	} else if (accion === 'agregar') {
		plan.links = [await agregarFila(ctx, persona, hoy)];
		plan.updates = [{ person_id: persona.id, patch: { dashboard: 'si' } }];
	} else throw new Error('Acción inválida.');
	return aplicar(ctx, plan, 'accion');
}
