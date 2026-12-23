// Orden de «Tus tareas»: qué va primero y por qué. Sin pantalla ni base, para poder probarlo aparte.
//   1. Alguien espera tu respuesta (escribió por la app y no lo leíste).
//   2. Tiene una evaluación presencial cerca: esa fecha no se mueve.
//   3. Tareas vencidas, y después las que vencen esta semana.
//   4. Con la misma urgencia, primero quien está más avanzado: hay más en juego y falta menos.
// Lo que no tiene fecha es seguimiento, no una tarea para hoy: va aparte, al final.

/** @typedef {{ id: number, first_name: string, last_name: string, city: string | null, stage: string, assessment_step?: number | null, next_action: string, due_date: string | null, last_contact_on?: string | null }} Tarea */
/** @typedef {{ es: string, vars?: Record<string, number>, urge?: boolean }} Motivo */
/** @typedef {{ clave: string, texto: string, items: (Tarea & { motivo: Motivo | null })[] }} Grupo personas con la misma tarea */

const EVALUACION_CERCA = 45;
const dias = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
/** Cuánto avanzó en el proceso @param {Tarea} p */
const avance = (p) => ({ c1: 6, c2: 5, ass: 1 + (p.assessment_step ?? 1), ent: 1, rec: 0 })[p.stage] ?? 0;
/** La misma tarea para varias personas se junta; lo que va entre paréntesis al final es de cada una @param {string} s */
const base = (s) => s.replace(/\s*\([^()]*\)\s*$/, '').trim();

/**
 * @param {Tarea[]} tareas
 * @param {{ mensajes: { person_id: number, created_at: string }[], evaluaciones: { person_id: number, fecha: string }[] }} extra
 * @param {string} hoy AAAA-MM-DD
 * @returns {{ id: 'ahora' | 'semana' | 'luego' | 'seguimiento', grupos: Grupo[], total: number }[]}
 */
export function ordenarTareas(tareas, extra, hoy) {
	/** @type {Map<number, string>} */ const escribio = new Map();
	for (const m of extra.mensajes) { const d = m.created_at.slice(0, 10); if (d < (escribio.get(m.person_id) ?? '9')) escribio.set(m.person_id, d); }
	/** @type {Map<number, string>} */ const evalua = new Map();
	for (const e of extra.evaluaciones) if (e.fecha >= hoy && e.fecha < (evalua.get(e.person_id) ?? '9')) evalua.set(e.person_id, e.fecha);

	const con = tareas.map((p) => {
		const vence = p.due_date ? dias(p.due_date, hoy) : null;
		const msj = escribio.get(p.id), ev = evalua.get(p.id);
		const faltan = ev ? dias(ev, hoy) : null;
		/** @type {'ahora' | 'semana' | 'luego' | 'seguimiento'} */ let sec;
		/** @type {Motivo | null} */ let motivo = null;
		let nivel = 9;
		if (msj) { sec = 'ahora'; nivel = 0; motivo = { es: 'Te escribió hace {n} d y espera respuesta', vars: { n: Math.max(0, dias(hoy, msj)) }, urge: true }; }
		else if (faltan != null && faltan <= EVALUACION_CERCA) { sec = 'ahora'; nivel = 1; motivo = { es: 'Su evaluación es en {n} d', vars: { n: faltan }, urge: true }; }
		else if (vence != null && vence < 0) { sec = 'ahora'; nivel = 2; }
		else if (vence != null && vence <= 1) { sec = 'ahora'; nivel = 3; }
		else if (vence != null && vence <= 7) sec = 'semana';
		else if (vence != null) sec = 'luego';
		else sec = 'seguimiento';
		return { p: { ...p, motivo }, sec, nivel, vence };
	});
	con.sort((a, b) => a.nivel - b.nivel
		// las que vencen más adelante, por fecha; entre las vencidas y las del mismo día manda el avance
		|| (a.nivel === 9 ? (a.vence ?? 0) - (b.vence ?? 0) : 0)
		|| avance(b.p) - avance(a.p) || (a.vence ?? 0) - (b.vence ?? 0)
		|| (a.p.last_contact_on ?? '').localeCompare(b.p.last_contact_on ?? '') || a.p.last_name.localeCompare(b.p.last_name));

	return /** @type {const} */ (['ahora', 'semana', 'luego', 'seguimiento']).map((id) => {
		/** @type {Map<string, Grupo>} */ const g = new Map();
		const suyos = con.filter((x) => x.sec === id);
		for (const { p } of suyos) {
			// quien tiene un motivo propio no se junta con el resto
			const clave = p.motivo ? `p${p.id}` : `${base(p.next_action)}|${p.due_date ?? ''}`;
			const x = g.get(clave) ?? { clave, texto: base(p.next_action), items: [] };
			x.items.push(p); g.set(clave, x);
		}
		return { id, total: suyos.length, grupos: [...g.values()] };
	}).filter((s) => s.total);
}
