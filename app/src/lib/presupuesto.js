// §9c Presupuesto por región: categorías de gasto (los mismos valores que la base) y formato en USD.
export const CATEGORIAS = /** @type {const} */ ([
	{ id: 'venue', n: 'Lugar', en: 'Venue', hex: '#BD9555' },
	{ id: 'lodging', n: 'Alojamiento', en: 'Lodging', hex: '#5B8FE3' },
	{ id: 'meals', n: 'Comidas', en: 'Meals', hex: '#6FB36F' },
	{ id: 'travel', n: 'Viajes y traslados', en: 'Travel', hex: '#3FA9C9' },
	{ id: 'materials', n: 'Materiales e impresión', en: 'Materials and printing', hex: '#9C86DA' },
	{ id: 'honoraria', n: 'Ofrendas y honorarios', en: 'Honoraria', hex: '#D9A25F' },
	{ id: 'other', n: 'Otros', en: 'Other', hex: '#8FA6B5' }
]);
export const CAT = /** @type {Record<string, typeof CATEGORIAS[number]>} */ (Object.fromEntries(CATEGORIAS.map((c) => [c.id, c])));

const fEs = new Intl.NumberFormat('es', { style: 'currency', currency: 'USD', maximumFractionDigits: 0, useGrouping: 'always' });
const fEn = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
/** @param {number} n @param {'es'|'en'} [lang] */
export const usd = (n, lang = 'es') => (lang === 'en' ? fEn : fEs).format(n);
