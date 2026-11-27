// Alertas del pipeline (PRODUCT.md §4.2). Plazos elegidos por Facundo el 27 nov 2026
// («más exigentes»). Para ajustarlos, cambiar PLAZOS: no hace falta tocar la base.

/** Días máximos esperados en cada etapa, en el pipeline completo y sin contacto. */
export const PLAZOS = {
	etapa: { rec: 30, ent: 180, ass: 90, c1: 180 },
	pipeline: 548, // 18 meses desde que entró hasta llegar a Cohort 2 (manual)
	contacto: 15
};
const NOMBRE = { rec: 'Reclutamiento', ent: 'Entrenamiento', ass: 'Assessment', c1: 'Cohort 1' };

export const TIPOS = {
	vencida: 'Próxima acción vencida',
	etapa: 'Trabado en su etapa',
	pipeline: 'Más de 18 meses en el pipeline',
	contacto: 'Sin contacto'
};

/** @param {string | null | undefined} d @param {Date} hoy */
const dias = (d, hoy) => (d ? Math.floor((hoy.getTime() - new Date(d + 'T12:00:00Z').getTime()) / 864e5) : null);
/** @param {number} n */
const tiempo = (n) => (n >= 60 ? `${Math.round(n / 30)} meses` : `${n} días`);

/**
 * Alertas de una persona del pipeline. Lo que no se sabe (por ejemplo, desde cuándo
 * está en una etapa si nunca se movió en la app) no genera alerta.
 * @param {{ stage: string | null, pipeline_status?: string, due_date?: string | null, stage_since?: string | null,
 *   pipeline_since?: string | null, last_contact_on?: string | null }} p
 * @param {Date} [hoy]
 * @returns {{ tipo: keyof typeof TIPOS, texto: string }[]}
 */
export function alertasDe(p, hoy = new Date()) {
	if (!p.stage || (p.pipeline_status && p.pipeline_status !== 'active')) return [];
	/** @type {{ tipo: keyof typeof TIPOS, texto: string }[]} */
	const out = [];
	const v = dias(p.due_date, hoy);
	if (v != null && v > 0) out.push({ tipo: 'vencida', texto: `La próxima acción venció hace ${tiempo(v)}.` });
	const limite = PLAZOS.etapa[/** @type {keyof typeof PLAZOS.etapa} */ (p.stage)];
	const desde = p.stage_since ?? (p.stage === 'rec' ? p.pipeline_since : null);
	const e = dias(desde, hoy);
	if (limite && e != null && e > limite)
		out.push({ tipo: 'etapa', texto: `${tiempo(e)} en ${NOMBRE[/** @type {keyof typeof NOMBRE} */ (p.stage)]} (lo esperado: hasta ${tiempo(limite)}).` });
	const t = dias(p.pipeline_since, hoy);
	if (p.stage !== 'c2' && t != null && t > PLAZOS.pipeline) out.push({ tipo: 'pipeline', texto: `${tiempo(t)} en el pipeline sin llegar a Cohort 2 (el manual dice 18 meses).` });
	const c = dias(p.last_contact_on, hoy);
	if (c != null && c > PLAZOS.contacto) out.push({ tipo: 'contacto', texto: `Sin contacto registrado hace ${tiempo(c)}.` });
	return out;
}
