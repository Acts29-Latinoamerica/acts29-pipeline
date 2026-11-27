// Corazón de la sincronización (PRODUCT.md §11). No se conecta a nada: recibe lo que
// dice el Sheet, lo que dice la app y lo que decía cada uno la vez anterior, y decide.
//
// Por cada persona y campo:
//   · iguales                         → nada
//   · cambió solo el Sheet            → se aplica en la app (queda en el historial)
//   · cambió solo la app              → se escribe en el Sheet
//   · cambiaron los dos, o es la primera vez y no coinciden → conflicto: elige un coordinador
//   · el Sheet está vacío             → no borra nada en la app (el Sheet no tiene el dato)
// Un conflicto abierto frena ese campo hasta que alguien elija.
import { CAMPOS, canonApp, igual, haciaApp, haciaSheet } from './campos.js';
import { norm, lev } from './texto.js';

/**
 * @typedef {import('./campos.js').Tabla} Tabla
 * @typedef {import('./campos.js').FilaSheet} FilaSheet
 * @typedef {import('./campos.js').PersonaApp} PersonaApp
 * @typedef {{ person_id: number, sheet_key: string, sheet_row: number | null, base_sheet: Record<string, string>, base_app: Record<string, string>, linked_by: string }} Vinculo
 * @typedef {{ id: number, person_id: number, field: string, app_value: string | null, sheet_value: string | null }} Conflicto
 * @typedef {{ id: number, kind: string, sheet_key: string | null, person_id: number | null, candidate_id: number | null, data: any }} Pendiente
 * @typedef {{ people: PersonaApp[], links: Vinculo[], conflicts: Conflicto[], ignored: string[], pending?: Pendiente[] }} Estado
 */

const nombreApp = (/** @type {PersonaApp} */ p) => `${p.first_name} ${p.last_name}`.trim();

/** Nota con la que queda alguien cuya fila borró otra persona en el Sheet, hasta que se confirme el motivo. */
export const MARCADOR_QUITADA = 'Su fila se quitó del Pipeline Dashboard; falta confirmar el motivo.';
/** Si de una corrida a otra desaparecen más filas que esto, no se saca a nadie (puede ser un error al editar el Sheet). */
export const LIMITE_QUITADAS = 5;

/** ¿Le corresponde estar en el Pipeline Dashboard? En el pipeline, activo y marcado «sí». @param {PersonaApp} p */
export const debeEstar = (p) => p.pipeline_status === 'active' && !!p.stage && p.dashboard === 'si';

const ESTADO = { paused: 'en pausa', not_recommended: 'no recomendado', former_member: 'transición / ex pastor', archived: 'abandonó el pipeline' };
/** Por qué alguien que está en el Sheet no debería estar. @param {PersonaApp} p */
function motivoSacar(p) {
	if (p.pipeline_status !== 'active') return `Salió del pipeline: ${ESTADO[/** @type {keyof typeof ESTADO} */ (p.pipeline_status)] ?? p.pipeline_status}${p.left_on ? ` (${p.left_on})` : ''}.`;
	if (!p.stage) return 'Pasó a miembro de iglesia establecida.';
	if (p.dashboard === 'anciano') return 'Está marcado como anciano de su iglesia: no va al Dashboard.';
	return 'No está marcado para el Dashboard.';
}
const tokens = (/** @type {string} */ s) => norm(s).split(' ').filter(Boolean);

/** ¿Se parecen los nombres? (mismo criterio que la importación) @param {string} a @param {string} b */
function parecido(a, b) {
	const t = tokens(a), u = tokens(b);
	if (t.length < 2 || !u.length) return false;
	const primero = u[0] === t[0] || (Math.min(u[0].length, t[0].length) >= 4 && (u[0].startsWith(t[0]) || t[0].startsWith(u[0])));
	const ultimo = u.slice(1).some((w) => w === t[t.length - 1] || (w.length > 4 && lev(w, t[t.length - 1]) <= 2));
	return primero && ultimo;
}

/**
 * @param {{ tabla: Tabla, estado: Estado, incluirEjemplo?: boolean, hoy?: string }} x
 */
export function planificar({ tabla, estado, incluirEjemplo = false, hoy = new Date().toISOString().slice(0, 10) }) {
	const gente = estado.people.filter((p) => incluirEjemplo || !p.is_example);
	const porId = new Map(gente.map((p) => [p.id, p]));
	const ignorado = new Set(estado.ignored);
	const vinculoDe = new Map(estado.links.map((l) => [l.person_id, l]));
	const personaDeClave = new Map(estado.links.filter((l) => porId.has(l.person_id)).map((l) => [l.sheet_key, l.person_id]));
	const abiertos = new Map(estado.conflicts.map((c) => [`${c.person_id}|${c.field}`, c]));
	const clavesEnSheet = new Set(tabla.filas.map((f) => f.clave));

	const plan = {
		/** @type {{ person_id: number, patch: Record<string, unknown> }[]} */ updates: [],
		/** @type {{ person_id: number, kind: string, summary: string }[]} */ events: [],
		/** @type {Partial<Vinculo>[]} */ links: [],
		/** @type {number[]} */ unlinks: [],
		/** @type {{ person_id: number, field: string, app_value: string, sheet_value: string, reason: string }[]} */ conflicts_open: [],
		/** @type {{ id: number, status: string }[]} */ conflicts_close: [],
		/** @type {{ kind: string, sheet_key?: string, person_id?: number, candidate_id?: number, data: Record<string, unknown> }[]} */ pending: [],
		summary: { filas: tabla.filas.length, vinculadas: 0, actualizadas: 0, celdas_escritas: 0, conflictos: 0, nuevas: 0, faltan: 0, sacar: 0, quitadas: 0, avisos: 0 }
	};
	/** @type {{ fila: number, columna: number, valor: string, person_id: number, campo: string }[]} */
	const escrituras = [];

	// ---------- 1. Emparejar cada fila con su persona ----------
	/** @type {Map<number, FilaSheet>} */
	const filaDe = new Map();
	/** @type {Map<number, string>} */
	const comoSeUnio = new Map();
	const libre = (/** @type {PersonaApp} */ p) => !filaDe.has(p.id) && (!vinculoDe.has(p.id) || !clavesEnSheet.has(/** @type {Vinculo} */ (vinculoDe.get(p.id)).sheet_key));
	const vistas = new Set();
	/** @type {FilaSheet[]} */
	const sinPersona = [];

	for (const f of tabla.filas) {
		if (vistas.has(f.clave)) {
			plan.pending.push({ kind: 'aviso', sheet_key: f.clave, data: { fila: f.fila, nombre: f.nombre, texto: 'Aparece dos veces en el Sheet (mismo email o nombre). Solo se sincroniza la primera.' } });
			continue;
		}
		vistas.add(f.clave);
		for (const a of f.avisos) plan.pending.push({ kind: 'aviso', sheet_key: f.clave, data: { fila: f.fila, nombre: f.nombre, texto: `Fila ${f.fila}: ${a}.` } });
		if (ignorado.has(f.clave)) continue;
		const pid = personaDeClave.get(f.clave);
		/** @type {PersonaApp | undefined} */
		let p = pid != null && !filaDe.has(pid) ? porId.get(pid) : undefined;
		let como = p ? /** @type {Vinculo} */ (vinculoDe.get(p.id)).linked_by : '';
		if (!p) { p = gente.find((x) => libre(x) && x.email && f.emails.includes(x.email.toLowerCase())); if (p) como = 'email'; }
		if (!p) {
			const mismos = gente.filter((x) => libre(x) && norm(nombreApp(x)) === norm(f.nombre));
			if (mismos.length === 1) { p = mismos[0]; como = 'nombre'; }
		}
		if (p) { filaDe.set(p.id, f); comoSeUnio.set(p.id, como); }
		else sinPersona.push(f);
	}

	// filas que no se pudieron unir: nuevas o dudosas (nombre parecido)
	for (const f of sinPersona) {
		const cands = gente.filter((x) => !filaDe.has(x.id) && parecido(f.nombre, nombreApp(x)));
		const data = { fila: f.fila, nombre: f.nombre, email: f.canon.email, pais: f.canon.pais, region_id: f.region_id, ciudad: f.canon.ciudad, etapa: f.canon.etapa, iglesia: f.canon.iglesia, base_sheet: { ...f.canon } };
		if (cands.length === 1) plan.pending.push({ kind: 'dudosa', sheet_key: f.clave, candidate_id: cands[0].id, data });
		else plan.pending.push({ kind: 'nueva', sheet_key: f.clave, data });
	}

	// ---------- 2. Comparar campo por campo ----------
	for (const [pid, f] of filaDe) {
		let p = /** @type {PersonaApp} */ (porId.get(pid));
		const v = vinculoDe.get(pid);
		/** @type {Record<string, unknown>} */ const patch = {};
		const unir = v && v.sheet_key === f.clave ? {} : { linked_by: comoSeUnio.get(pid) || 'manual' };
		// Está en el Sheet y en la app figuraba «todavía no»: el Sheet manda, pasa a «sí».
		if (p.pipeline_status === 'active' && p.stage && p.dashboard === 'todavia') { patch.dashboard = 'si'; p = { ...p, dashboard: 'si' }; }
		// Está en el Sheet pero no le corresponde (anciano, salió del pipeline, iglesia establecida): no se compara; se ofrece sacarlo.
		if (!debeEstar(p)) {
			plan.pending.push({ kind: 'sacar', sheet_key: f.clave, person_id: pid, data: { fila: f.fila, motivo: motivoSacar(p), etapa: f.canon.etapa,
				accion: p.pipeline_status !== 'active' ? 'volver' : p.stage ? 'si' : null } });
			plan.links.push({ person_id: pid, sheet_key: f.clave, sheet_row: f.fila, ...unir });
			continue;
		}
		const bS = v?.base_sheet ?? {};
		const bA = v?.base_app ?? {};
		const A = canonApp(p);
		/** @type {Record<string, string>} */ const nS = {};
		/** @type {Record<string, string>} */ const nA = {};
		const conflicto = (/** @type {string} */ campo, /** @type {string} */ motivo) =>
			plan.conflicts_open.push({ person_id: pid, field: campo, app_value: A[/** @type {keyof typeof A} */ (campo)], sheet_value: f.canon[/** @type {keyof typeof f.canon} */ (campo)], reason: motivo });

		for (const campo of CAMPOS) {
			const S = f.canon[campo], a = A[campo];
			const abierto = abiertos.get(`${pid}|${campo}`);
			nS[campo] = S; nA[campo] = a;
			if (igual(campo, S, a)) { if (abierto) plan.conflicts_close.push({ id: abierto.id, status: 'same' }); continue; }
			if (abierto) { conflicto(campo, ''); continue; } // sigue esperando que alguien elija; se actualizan los valores
			const primeraVez = !(campo in bS) || !(campo in bA);
			const cambioSheet = !primeraVez && !igual(campo, S, bS[campo]);
			const cambioApp = !primeraVez && !igual(campo, a, bA[campo]);
			if (!S) {
				// el Sheet no tiene el dato: si la app lo cambió, se lo pasa; si no, no se toca nada
				if (cambioApp) {
					const w = haciaSheet(campo, a, f, tabla, p);
					if ('celdas' in w) { for (const c of w.celdas) escrituras.push({ fila: f.fila, columna: c.columna, valor: c.valor, person_id: pid, campo }); nS[campo] = a; }
				}
				continue;
			}
			if (primeraVez) { conflicto(campo, 'No coinciden desde el arranque de la sincronización.'); continue; }
			if (!cambioSheet && !cambioApp) continue; // diferencia ya conocida y aceptada
			if (cambioSheet && cambioApp) { conflicto(campo, 'Cambió en los dos lados desde la última sincronización.'); continue; }
			if (cambioSheet) {
				const r = haciaApp(campo, S, p);
				if ('motivo' in r) { conflicto(campo, `Cambió en el Sheet. ${r.motivo}`); continue; }
				Object.assign(patch, r.patch);
				if (r.evento) plan.events.push({ person_id: pid, kind: 'stage', summary: r.evento });
				nA[campo] = S;
			} else {
				const w = haciaSheet(campo, a, f, tabla, p);
				if ('motivo' in w) { conflicto(campo, `Cambió en la app. ${w.motivo}`); continue; }
				for (const c of w.celdas) escrituras.push({ fila: f.fila, columna: c.columna, valor: c.valor, person_id: pid, campo });
				nS[campo] = a;
			}
		}
		if (Object.keys(patch).length) { plan.updates.push({ person_id: pid, patch }); plan.summary.actualizadas++; }

		// evaluación presencial: solo del Sheet a la app, como nota en el historial
		const ev = f.canon.evaluacion;
		nS.evaluacion = ev;
		if (ev && 'evaluacion' in bS && bS.evaluacion !== ev)
			plan.events.push({ person_id: pid, kind: 'note', summary: `Evaluación presencial: ${ev} (según el Pipeline Dashboard).` });

		plan.links.push({ person_id: pid, sheet_key: f.clave, sheet_row: f.fila, base_sheet: nS, base_app: nA, ...unir });
	}

	// ---------- 3. Filas que desaparecieron del Sheet ----------
	// Si otro administrador borró la fila a mano, se respeta: la persona sale del pipeline
	// (pasa al Archivo) y la pantalla pide confirmar el motivo. Si desaparecen demasiadas de
	// golpe, no se saca a nadie: puede ser un error al editar el Sheet.
	/** @type {PersonaApp[]} */
	const quitadas = [];
	for (const p of gente) {
		const v = vinculoDe.get(p.id);
		if (!v || filaDe.has(p.id)) continue;
		if (debeEstar(p)) quitadas.push(p);
		else plan.unlinks.push(p.id); // ya no le correspondía estar: se olvida la fila sin más
	}
	/** @type {Set<number>} */
	const recienArchivadas = new Set();
	if (quitadas.length > LIMITE_QUITADAS) {
		plan.pending.push({ kind: 'aviso', data: { texto: `Desaparecieron ${quitadas.length} filas del Sheet de una vez. Por las dudas no saqué a nadie del pipeline: revisá el Sheet. Si de verdad salieron, registrá la salida en cada ficha.` } });
	} else {
		for (const p of quitadas) {
			plan.updates.push({ person_id: p.id, patch: { pipeline_status: 'archived', left_on: hoy, left_note: MARCADOR_QUITADA } });
			plan.events.push({ person_id: p.id, kind: 'stage', summary: 'Su fila se quitó del Pipeline Dashboard: sale del pipeline y pasa al Archivo hasta confirmar el motivo.' });
			plan.unlinks.push(p.id);
			recienArchivadas.add(p.id);
			plan.summary.actualizadas++;
		}
	}

	// ---------- 4. Listas para decidir ----------
	for (const p of gente) {
		const v = vinculoDe.get(p.id);
		if (recienArchivadas.has(p.id) || (p.pipeline_status !== 'active' && p.left_note === MARCADOR_QUITADA)) {
			plan.pending.push({ kind: 'quitada', person_id: p.id, data: { etapa: p.stage, fila: v?.sheet_row ?? null } });
			continue;
		}
		if (filaDe.has(p.id) || v) continue;
		if (debeEstar(p)) plan.pending.push({ kind: 'falta', person_id: p.id, data: {} });
		else if (p.pipeline_status === 'active' && p.stage && p.dashboard === 'todavia') plan.pending.push({ kind: 'espera', person_id: p.id, data: {} });
	}

	plan.summary.vinculadas = filaDe.size;
	plan.summary.conflictos = plan.conflicts_open.length;
	plan.summary.nuevas = plan.pending.filter((x) => x.kind === 'nueva' || x.kind === 'dudosa').length;
	plan.summary.faltan = plan.pending.filter((x) => x.kind === 'falta').length;
	plan.summary.sacar = plan.pending.filter((x) => x.kind === 'sacar').length;
	plan.summary.quitadas = recienArchivadas.size;
	plan.summary.avisos = plan.pending.filter((x) => x.kind === 'aviso').length;
	return { plan, escrituras };
}
