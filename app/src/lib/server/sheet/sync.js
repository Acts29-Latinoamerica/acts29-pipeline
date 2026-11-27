// Orquesta la sincronización: lee el Sheet, pide el estado a la base, decide (plan.js),
// escribe en el Sheet y guarda todo en la base de una sola vez (sheet_sync_apply).
// La base se toca solo con dos funciones (rpc), así que se puede probar con datos de
// ejemplo sin Supabase ni Google.
import { leerTabla, canonApp, haciaApp, haciaSheet, filaNueva, claveFila, mostrar } from './campos.js';
import { planificar } from './plan.js';
import { partirNombre, norm } from './texto.js';

/**
 * @typedef {(fn: string, args: Record<string, unknown>) => Promise<any>} Rpc
 * @typedef {{ leer: () => Promise<string[][]>, escribir: (c: { fila: number, columna: number, valor: string }[]) => Promise<void>, borrarFila?: (fila: number) => Promise<void> }} Sheets
 * @typedef {{ rpc: Rpc, sheets: Sheets, token?: string | null, incluirEjemplo?: boolean }} Ctx
 */

/** @param {Ctx} ctx */
const estadoDe = async (ctx) => /** @type {import('./plan.js').Estado} */ (await ctx.rpc('sheet_sync_state', { p_token: ctx.token ?? null }));
/** @param {Ctx} ctx @param {Record<string, unknown>} plan @param {'boton'|'semanal'|'accion'} origen */
const aplicar = (ctx, plan, origen) => ctx.rpc('sheet_sync_apply', { p_plan: plan, p_origin: origen, p_token: ctx.token ?? null });

/** Sincronización completa. @param {Ctx} ctx @param {'boton'|'semanal'} origen @param {string} [hoy] AAAA-MM-DD */
export async function sincronizar(ctx, origen, hoy) {
	try {
		const [estado, valores] = await Promise.all([estadoDe(ctx), ctx.sheets.leer()]);
		const tabla = leerTabla(valores);
		const { plan, escrituras } = planificar({ tabla, estado, incluirEjemplo: ctx.incluirEjemplo, hoy });
		// Primero el Sheet: si falla, no se guarda nada y la próxima corrida lo intenta de nuevo.
		await ctx.sheets.escribir(escrituras);
		plan.summary.celdas_escritas = escrituras.length;
		await aplicar(ctx, plan, origen);
		return plan.summary;
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		if (!/Sin permiso/.test(msg)) await aplicar(ctx, { error: msg }, origen).catch(() => {});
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
