// §9: paquete para evaluadores (PDF). Arma el contenido a partir de la evaluación,
// las fichas de los aplicantes y sus datos «solo equipo». Sin red ni servicios externos:
// el PDF lo genera lib/pdf.js en el navegador. Mismo armado que la maqueta aprobada.
// Sale en español o en inglés (lang), aparte del idioma de la app: los títulos, el programa,
// el lugar, los países y las fechas se traducen; lo que cargó el equipo queda como está.
import { tr, locale } from './i18n/core.js';

export const PROGRAMA = [['Presentación estratégica', '15′ + 10′'], ['Predicación', '20′ + 10′'], ['Café con esposas', '—'], ['Entrevista · parte 1', '60′'], ['Caso pastoral', '40′'], ['Entrevista · parte 2', '60′']];
export const LUGAR = { church: 'Iglesia', hotel: 'Hotel', rented: 'Local alquilado', retreat_center: 'Centro de retiros o campamento', other: 'Otro' };

/** @param {string} s */
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Rango de fechas con año, en el idioma del paquete: «11–12 feb 2027» o «Feb 11–12, 2027». @param {string} a @param {string} b @param {import('./i18n/core.js').Lang} lang */
export function rangoPaquete(a, b, lang) {
	const x = new Date(a + 'T12:00:00Z'), y = new Date(b + 'T12:00:00Z');
	const mes = (/** @type {Date} */ d) => new Intl.DateTimeFormat(locale(lang), { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
	const [dx, dy, mx, my, yr] = [x.getUTCDate(), y.getUTCDate(), mes(x), mes(y), y.getUTCFullYear()];
	const mismoMes = x.getUTCMonth() === y.getUTCMonth() && x.getUTCFullYear() === y.getUTCFullYear();
	if (lang === 'en') return a === b ? `${mx} ${dx}, ${yr}` : mismoMes ? `${mx} ${dx}–${dy}, ${yr}` : `${mx} ${dx} – ${my} ${dy}, ${yr}`;
	return a === b ? `${dx} ${mx} ${yr}` : mismoMes ? `${dx}–${dy} ${mx} ${yr}` : `${dx} ${mx} – ${dy} ${my} ${yr}`;
}

/**
 * @param {any} e evaluación (con evaluators)
 * @param {any[]} people fichas de los aplicantes
 * @param {any[]} privados filas de person_private
 * @param {Date} hoy
 * @param {import('./i18n/core.js').Lang} [lang] idioma del paquete (por defecto, español)
 * @returns {{ file: string, title: string, sub: string, blocks: import('./pdf.js').Block[], brand: string, footer: string, pagina: string, de: string }}
 */
export function armarPaquete(e, people, privados, hoy, lang = 'es') {
	/** @param {string} es @param {Record<string, string | number>} [vars] */
	const T = (es, vars) => tr(lang, es, vars);
	const priv = new Map(privados.map((x) => [x.person_id, x]));
	const apps = [...people].sort((a, b) => a.last_name.localeCompare(b.last_name, 'es') || a.first_name.localeCompare(b.first_name, 'es'));
	const edad = (/** @type {string | null} */ d) => (d ? Math.floor((hoy.getTime() - new Date(d + 'T12:00:00Z').getTime()) / (365.25 * 864e5)) : null);
	const rango = rangoPaquete(e.start_date, e.end_date, lang);
	let tipo = e.venue_type ? T(LUGAR[/** @type {keyof typeof LUGAR} */ (e.venue_type)] ?? '') : '';
	if (tipo && String(e.venue_name ?? '').toLowerCase().startsWith(tipo.toLowerCase())) tipo = ''; // «Iglesia · Iglesia X» → «Iglesia X»
	const lugar = e.venue_name ? `${tipo ? tipo + ' · ' : ''}${e.venue_name}${e.venue_address ? ', ' + e.venue_address : ''}` : T('a definir');
	const evs = (e.evaluators ?? []).filter((/** @type {any} */ v) => v.status !== 'declined');
	const generado = new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(hoy);
	/** @type {any[]} */
	const B = [
		{ t: 'h2', s: T('Datos generales') },
		{ t: 'p', s: T('Fechas: {f}', { f: rango }) },
		{ t: 'p', s: T('Lugar: {l}', { l: lugar }) },
		{ t: 'p', s: T('Aplicantes: {a} · Evaluadores: {e}', { a: apps.length, e: evs.length }) },
		{ t: 'h2', s: T('Evaluadores') },
		...(evs.length ? evs.map((/** @type {any} */ v) => ({ t: 'li', s: v.name + (v.status === 'confirmed' ? '' : ` (${T('por confirmar')})`) })) : [{ t: 'meta', s: T('Todavía sin evaluadores.') }]),
		{ t: 'h2', s: T('Programa · 2 días') },
		...PROGRAMA.map(([t, d], i) => ({ t: 'ol', n: i + 1, s: `${T(t)} (${d})` })),
		{ t: 'h2', s: T('Aplicantes') },
		...apps.map((p) => ({ t: 'li', s: `${p.first_name} ${p.last_name} · ${p.city}, ${T(p.country)}` }))
	];
	const lista = (/** @type {string} */ h, /** @type {string[] | undefined} */ a, /** @type {string} */ vacio) =>
		[{ t: 'h2', s: T(h) }, ...(a?.length ? a.map((s) => ({ t: 'li', s })) : [{ t: 'meta', s: T(vacio) }])];
	for (const p of apps) {
		const x = priv.get(p.id);
		const a = edad(p.birth_date);
		B.push({ t: 'break' }, { t: 'h1', s: `${p.first_name} ${p.last_name}` },
			{ t: 'meta', s: [`${p.city}, ${T(p.country)}`, p.church_name, p.spouse_name ? T('esposa: {n}', { n: p.spouse_name }) : '', a ? T('{n} años', { n: a }) : ''].filter(Boolean).join(' · ') },
			{ t: 'h2', s: T('Resumen') }, x?.bio_summary ? { t: 'p', s: x.bio_summary } : { t: 'meta', s: T('Todavía sin resumen.') },
			...lista('Lo más relevante de sus formularios', x?.form_highlights, 'Sin resumen de formularios todavía.'),
			...lista('Fortalezas', x?.strengths, 'Se completa con los formularios.'),
			...lista('Áreas de crecimiento', x?.growth_areas, 'Se completa con los formularios.'),
			{ t: 'h2', s: T('Preguntas para la evaluación presencial') },
			...(x?.questions_eval?.length ? x.questions_eval.map((/** @type {string} */ s, /** @type {number} */ i) => ({ t: 'ol', n: i + 1, s })) : [{ t: 'meta', s: T('Sin preguntas todavía.') }]));
	}
	const ejemplo = apps.some((p) => p.is_example);
	return {
		file: `${lang === 'en' ? 'assessor-packet' : 'paquete-evaluadores'}-${slug(e.city)}-${e.start_date}${ejemplo ? (lang === 'en' ? '-example' : '-ejemplo') : ''}.pdf`,
		title: T('Paquete para evaluadores'),
		sub: T('Evaluación presencial · {lugar} · {fechas} · generado el {hoy}', { lugar: `${e.city}, ${T(e.country)}`, fechas: rango, hoy: generado }),
		blocks: B,
		brand: T('ACTS 29 AMÉRICA LATINA'),
		pagina: T('Página'),
		de: T('de'),
		footer: T('Confidencial · solo evaluadores de Acts 29 América Latina') + (ejemplo ? ' · ' + T('datos de ejemplo') : '')
	};
}
