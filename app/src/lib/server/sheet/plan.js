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
 * @param {{ tabla: Tabla, estado: Estado, incluirEjemplo?: boolean }} x
 */
export function planificar({ tabla, estado, incluirEjemplo = false }) {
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
		/** @type {{ person_id: number, field: string, app_value: string, sheet_value: string, reason: string }[]} */ conflicts_open: [],
		/** @type {{ id: number, status: string }[]} */ conflicts_close: [],
		/** @type {{ kind: string, sheet_key?: string, person_id?: number, candidate_id?: number, data: Record<string, unknown> }[]} */ pending: [],
		summary: { filas: tabla.filas.length, vinculadas: 0, actualizadas: 0, celdas_escritas: 0, conflictos: 0, nuevas: 0, faltan: 0, avisos: 0 }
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
		const p = /** @type {PersonaApp} */ (porId.get(pid));
		const v = vinculoDe.get(pid);
		const bS = v?.base_sheet ?? {};
		const bA = v?.base_app ?? {};
		const A = canonApp(p);
		/** @type {Record<string, string>} */ const nS = {};
		/** @type {Record<string, string>} */ const nA = {};
		/** @type {Record<string, unknown>} */ const patch = {};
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

		plan.links.push({ person_id: pid, sheet_key: f.clave, sheet_row: f.fila, base_sheet: nS, base_app: nA, ...(v && v.sheet_key === f.clave ? {} : { linked_by: comoSeUnio.get(pid) || 'manual' }) });
	}

	// ---------- 3. Lo que falta del otro lado ----------
	for (const p of gente) {
		if (filaDe.has(p.id) || ignorado.has(`persona:${p.id}`)) continue;
		const v = vinculoDe.get(p.id);
		if (v) plan.pending.push({ kind: 'aviso', person_id: p.id, data: { texto: `Ya no la encuentro en el Sheet (estaba en la fila ${v.sheet_row ?? '?'}). ¿La borraron o le cambiaron el email?` } });
		else if (p.pipeline_status === 'active' && p.stage) plan.pending.push({ kind: 'falta', person_id: p.id, data: {} });
	}

	plan.summary.vinculadas = filaDe.size;
	plan.summary.conflictos = plan.conflicts_open.length;
	plan.summary.nuevas = plan.pending.filter((x) => x.kind === 'nueva' || x.kind === 'dudosa').length;
	plan.summary.faltan = plan.pending.filter((x) => x.kind === 'falta').length;
	plan.summary.avisos = plan.pending.filter((x) => x.kind === 'aviso').length;
	return { plan, escrituras };
}
