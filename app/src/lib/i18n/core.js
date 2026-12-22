// Traducción de la app (PRODUCT.md §14). El texto en español es la llave: si no hay traducción,
// se muestra el español. Cada área tiene su archivo en ./en/ y acá se juntan.
// Se usa igual en el servidor (tr) y en las pantallas (t, en ../i18n.svelte.js).
import comun from './en/comun.js';
import pipeline from './en/pipeline.js';
import ficha from './en/ficha.js';
import evaluaciones from './en/evaluaciones.js';
import plantador from './en/plantador.js';
import actividades from './en/actividades.js';
import gestion from './en/gestion.js';
import cuenta from './en/cuenta.js';
import programador from './en/programador.js';
import publico from './en/publico.js';
import decisiones from './en/decisiones.js';

/** @typedef {'es'|'en'} Lang */

/** @type {Record<string, string>} */
export const EN = { ...comun, ...pipeline, ...ficha, ...evaluaciones, ...plantador, ...actividades, ...gestion, ...cuenta, ...programador, ...publico, ...decisiones };

/** @param {unknown} v @returns {Lang} */
export const langDe = (v) => (v === 'en' ? 'en' : 'es');

/**
 * Traduce un texto en español al idioma pedido y completa {variables}.
 * @param {Lang} lang @param {string} es @param {Record<string, string | number>} [vars]
 */
export function tr(lang, es, vars) {
	const s = lang === 'en' ? (EN[es] ?? es) : es;
	return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Código para Intl (fechas y números) @param {Lang} lang */
export const locale = (lang) => (lang === 'en' ? 'en-US' : 'es');
