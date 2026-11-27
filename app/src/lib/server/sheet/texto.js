// Limpiezas de texto, países y ciudades: las mismas reglas que usó la importación
// (scripts/importar-reales.mjs), para que la sincronización compare igual que la carga.

/** @param {unknown} s */
export const clean = (s) => (s == null ? '' : String(s)).replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
/** @param {unknown} s */
export const norm = (s) => clean(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** @param {unknown} s */
export const emailsDe = (s) => clean(s).split(/[\s/,;]+/).filter((x) => x.includes('@')).map((x) => x.toLowerCase());

/** @param {string} a @param {string} b */
export const lev = (a, b) => {
	const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
	for (let j = 1; j <= b.length; j++) d[0][j] = j;
	for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
		d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
	return d[a.length][b.length];
};

/** @param {string} s */
const titulo = (s) => (s === s.toUpperCase() && /[A-Z]/.test(s) ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()) : s);
/** Nombre sin apodos entre comillas ni «(y …)». @param {unknown} s */
export const nombreLimpio = (s) => titulo(clean(String(s ?? '').replace(/[“"][^”"]*[”"]/g, ' ').replace(/\s*\(y\s[^)]*\)/i, '')));

/** Primera palabra = nombre; si hay 4 palabras o más, las dos primeras. @param {string} full */
export function partirNombre(full) {
	const w = full.split(' ').filter(Boolean);
	if (w.length <= 1) return [full, ''];
	if (w.length >= 4) return [w.slice(0, 2).join(' '), w.slice(2).join(' ')];
	return [w[0], w.slice(1).join(' ')];
}

// ---------- Países y regiones (PRODUCT.md §5) ----------
/** País en español → [región, nombre en inglés como lo escribe el Sheet] */
const PAISES = {
	'México': ['mex', 'Mexico'],
	Cuba: ['car', 'Cuba'], 'República Dominicana': ['car', 'Dominican Republic'], 'Puerto Rico': ['car', 'Puerto Rico'], 'Haití': ['car', 'Haiti'],
	Jamaica: ['car', 'Jamaica'], Bahamas: ['car', 'Bahamas'], 'Trinidad y Tobago': ['car', 'Trinidad and Tobago'], Barbados: ['car', 'Barbados'],
	'Antigua y Barbuda': ['car', 'Antigua and Barbuda'], Dominica: ['car', 'Dominica'], Granada: ['car', 'Grenada'],
	'San Vicente y las Granadinas': ['car', 'Saint Vincent and the Grenadines'], 'Santa Lucía': ['car', 'Saint Lucia'], 'San Cristóbal y Nieves': ['car', 'Saint Kitts and Nevis'],
	Guatemala: ['cam', 'Guatemala'], Belice: ['cam', 'Belize'], Honduras: ['cam', 'Honduras'], 'El Salvador': ['cam', 'El Salvador'],
	Nicaragua: ['cam', 'Nicaragua'], 'Costa Rica': ['cam', 'Costa Rica'], 'Panamá': ['cam', 'Panama'],
	Colombia: ['atl', 'Colombia'], Venezuela: ['atl', 'Venezuela'], Guyana: ['atl', 'Guyana'], Surinam: ['atl', 'Suriname'], 'Guayana Francesa': ['atl', 'French Guiana'],
	Ecuador: ['and', 'Ecuador'], 'Perú': ['and', 'Peru'], Bolivia: ['and', 'Bolivia'],
	Uruguay: ['cs', 'Uruguay'], Chile: ['cs', 'Chile'], Argentina: ['cs', 'Argentina'], Paraguay: ['cs', 'Paraguay']
};
/** Región → «Subregion» del Sheet */
export const SUBREGION_SHEET = { mex: 'Mexico', car: 'Caribbean', cam: 'Central Am', atl: 'Atlantic', and: 'Andine', cs: 'Southern Cone' };

/** @type {Map<string, {pais: string, region: string}>} */
const PAIS = new Map();
for (const [es, [region, en]] of Object.entries(PAISES)) {
	PAIS.set(norm(es), { pais: es, region });
	PAIS.set(norm(en), { pais: es, region });
}
for (const [alias, p] of [['rep dom', 'República Dominicana'], ['rd', 'República Dominicana']]) PAIS.set(alias, /** @type {any} */ (PAIS.get(norm(p))));
const FUERA = new Set(['brasil', 'brazil', 'canada', 'estados unidos', 'eeuu', 'usa', 'united states']);

/** @param {unknown} s @returns {{pais: string, region: string} | {fuera: string} | null} */
export function paisDe(s) {
	const n = norm(s);
	if (!n) return null;
	if (FUERA.has(n)) return { fuera: clean(s) };
	if (PAIS.has(n)) return /** @type {any} */ (PAIS.get(n));
	const ultima = norm(String(s).split(',').slice(-1)[0]);
	if (PAIS.has(ultima)) return /** @type {any} */ (PAIS.get(ultima));
	for (const [k, v] of PAIS) if (k.length > 3 && (` ${n} `).includes(` ${k} `)) return v;
	return null;
}
/** Nombre del país como lo escribe el Sheet (en inglés). @param {string} es */
export const paisEnIngles = (es) => PAISES[/** @type {keyof typeof PAISES} */ (es)]?.[1] ?? es;

// ---------- Ciudades ----------
/** @type {Record<string, string>} */
const CIUDAD_ES = { 'guatemala city': 'Ciudad de Guatemala', 'cdad de guatemala': 'Ciudad de Guatemala', cuzco: 'Cusco', havana: 'La Habana', 'mexico city': 'Ciudad de México' };
/** Ciudad limpia: sin «, Estado, País», sin direcciones, en español. @param {unknown} raw @param {string} [pais] */
export function ciudadDe(raw, pais) {
	let s = clean(raw);
	if (!s) return '';
	s = s.replace(/,?\s*\S*\.\.\.$/, '');
	let partes = s.split(',').map((x) => x.trim()).filter(Boolean);
	if (partes.length > 1 && /^(zone|zona)\s*\d+|\d|blvd|carr\.|interior|\(/i.test(partes[0])) partes = partes.slice(1);
	s = partes[0] ?? '';
	s = CIUDAD_ES[norm(s)] ?? s;
	if (pais && norm(s) === norm(pais)) s = '';
	return s;
}
