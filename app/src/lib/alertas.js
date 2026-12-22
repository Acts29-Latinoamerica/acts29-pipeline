// Alertas del pipeline (PRODUCT.md §4.2). Plazos elegidos por Facundo el 27 nov 2026
// («más exigentes»). Para ajustarlos, cambiar PLAZOS: no hace falta tocar la base.
import { tr } from '#lib/i18n/core.js';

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

/** @typedef {{ desde?: string, hasta?: string } | null | undefined} Vacaciones */
/** Días de `d` a hoy que cayeron en las vacaciones del coordinador: no cuentan como «sin contacto».
 * @param {string | null | undefined} d @param {Date} hoy @param {Vacaciones} v */
function enPausa(d, hoy, v) {
	if (!d || !v?.desde || !v.hasta) return 0;
	const h = hoy.toISOString().slice(0, 10);
	const a = d > v.desde ? d : v.desde, b = h < v.hasta ? h : v.hasta;
	return b < a ? 0 : Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 864e5) + 1;
}

/** @typedef {(es: string, vars?: Record<string, string | number>) => string} Traductor */
/** @type {Traductor} */
const enEspanol = (es, vars) => tr('es', es, vars);

/**
 * Texto de una alerta en el idioma del traductor que se pase (en pantalla: t de i18n.svelte.js).
 * Los números en `vars` son días y se muestran como «N días» o «N meses»; los textos se traducen.
 * @param {{ es: string, vars: Record<string, string | number> }} a @param {Traductor} [t]
 */
export function textoAlerta(a, t = enEspanol) {
	/** @type {Record<string, string>} */
	const v = {};
	for (const [k, x] of Object.entries(a.vars))
		v[k] = typeof x === 'number' ? (x >= 60 ? t('{n} meses', { n: Math.round(x / 30) }) : t('{n} días', { n: x })) : t(x);
	return t(a.es, v);
}

/** @typedef {{ tipo: keyof typeof TIPOS, texto: string, es: string, vars: Record<string, string | number> }} Alerta */

/** @param {keyof typeof TIPOS} tipo @param {string} es @param {Record<string, string | number>} vars @returns {Alerta} */
const alerta = (tipo, es, vars) => ({ tipo, es, vars, texto: textoAlerta({ es, vars }) });

/**
 * Alertas de una persona del pipeline. Lo que no se sabe (por ejemplo, desde cuándo
 * está en una etapa si nunca se movió en la app) no genera alerta.
 * `texto` queda en español; para mostrarla en el idioma de la cuenta: textoAlerta(a, t).
 * @param {{ stage: string | null, pipeline_status?: string, due_date?: string | null, stage_since?: string | null,
 *   pipeline_since?: string | null, last_contact_on?: string | null }} p
 * @param {Date} [hoy] @param {Vacaciones} [vacaciones] esos días no cuentan para «sin contacto»
 * @returns {Alerta[]}
 */
export function alertasDe(p, hoy = new Date(), vacaciones = null) {
	if (!p.stage || (p.pipeline_status && p.pipeline_status !== 'active')) return [];
	/** @type {Alerta[]} */
	const out = [];
	const v = dias(p.due_date, hoy);
	if (v != null && v > 0) out.push(alerta('vencida', 'La próxima acción venció hace {t}.', { t: v }));
	const limite = PLAZOS.etapa[/** @type {keyof typeof PLAZOS.etapa} */ (p.stage)];
	const desde = p.stage_since ?? (p.stage === 'rec' ? p.pipeline_since : null);
	const e = dias(desde, hoy);
	if (limite && e != null && e > limite)
		out.push(alerta('etapa', '{t} en {etapa} (lo esperado: hasta {limite}).', { t: e, etapa: NOMBRE[/** @type {keyof typeof NOMBRE} */ (p.stage)], limite }));
	const t = dias(p.pipeline_since, hoy);
	if (p.stage !== 'c2' && t != null && t > PLAZOS.pipeline) out.push(alerta('pipeline', '{t} en el pipeline sin llegar a Cohort 2 (el manual dice 18 meses).', { t }));
	const sin = dias(p.last_contact_on, hoy);
	const c = sin == null ? null : sin - enPausa(p.last_contact_on, hoy, vacaciones);
	if (c != null && c > PLAZOS.contacto) out.push(alerta('contacto', 'Sin contacto registrado hace {t}.', { t: c }));
	return out;
}
