// Traducción en las pantallas. El idioma sale de la cuenta de cada persona (Mi cuenta › Idioma),
// que el layout raíz deja en page.data.lang. Uso: t('Guardar'), t('Vence en {n} d', { n }).
import { page } from '$app/state';
import { tr, locale } from '#lib/i18n/core.js';

/** Idioma actual: 'es' o 'en' @returns {import('#lib/i18n/core.js').Lang} */
export function lang() {
	try { return page.data?.lang === 'en' ? 'en' : 'es'; } catch { return 'es'; }
}

/** @param {string} es @param {Record<string, string | number>} [vars] */
export const t = (es, vars) => tr(lang(), es, vars);

/** Código para Intl.DateTimeFormat / NumberFormat */
export const loc = () => locale(lang());
