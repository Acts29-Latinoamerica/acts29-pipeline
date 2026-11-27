// §9: paquete para evaluadores (PDF). Arma el contenido a partir de la evaluación,
// las fichas de los aplicantes y sus datos «solo equipo». Sin red ni servicios externos:
// el PDF lo genera lib/pdf.js en el navegador. Mismo armado que la maqueta aprobada.
import { rangeTxt, fmtYear } from './format.js';

export const PROGRAMA = [['Presentación estratégica', '15′ + 10′'], ['Predicación', '20′ + 10′'], ['Café con esposas', '—'], ['Entrevista · parte 1', '60′'], ['Caso pastoral', '40′'], ['Entrevista · parte 2', '60′']];
export const LUGAR = { church: 'Iglesia', hotel: 'Hotel', rented: 'Local alquilado', retreat_center: 'Centro de retiros o campamento', other: 'Otro' };

/** @param {string} s */
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * @param {any} e evaluación (con evaluators)
 * @param {any[]} people fichas de los aplicantes
 * @param {any[]} privados filas de person_private
 * @param {Date} hoy
 * @returns {{ file: string, title: string, sub: string, blocks: import('./pdf.js').Block[], footer: string }}
 */
export function armarPaquete(e, people, privados, hoy) {
	const priv = new Map(privados.map((x) => [x.person_id, x]));
	const apps = [...people].sort((a, b) => a.last_name.localeCompare(b.last_name, 'es') || a.first_name.localeCompare(b.first_name, 'es'));
	const edad = (/** @type {string | null} */ d) => (d ? Math.floor((hoy.getTime() - new Date(d + 'T12:00:00Z').getTime()) / (365.25 * 864e5)) : null);
	const anio = e.start_date.slice(0, 4);
	const r = rangeTxt(e.start_date, e.end_date);
	const rango = r.endsWith(anio) ? r : `${r} ${anio}`;
	let tipo = e.venue_type ? LUGAR[/** @type {keyof typeof LUGAR} */ (e.venue_type)] ?? '' : '';
	if (tipo && String(e.venue_name ?? '').toLowerCase().startsWith(tipo.toLowerCase())) tipo = ''; // «Iglesia · Iglesia X» → «Iglesia X»
	const lugar = e.venue_name ? `${tipo ? tipo + ' · ' : ''}${e.venue_name}${e.venue_address ? ', ' + e.venue_address : ''}` : 'a definir';
	const evs = (e.evaluators ?? []).filter((/** @type {any} */ v) => v.status !== 'declined');
	/** @type {any[]} */
	const B = [
		{ t: 'h2', s: 'Datos generales' },
		{ t: 'p', s: `Fechas: ${rango}` },
		{ t: 'p', s: `Lugar: ${lugar}` },
		{ t: 'p', s: `Aplicantes: ${apps.length} · Evaluadores: ${evs.length}` },
		{ t: 'h2', s: 'Evaluadores' },
		...(evs.length ? evs.map((/** @type {any} */ v) => ({ t: 'li', s: v.name + (v.status === 'confirmed' ? '' : ' (por confirmar)') })) : [{ t: 'meta', s: 'Todavía sin evaluadores.' }]),
		{ t: 'h2', s: 'Programa · 2 días' },
		...PROGRAMA.map(([t, d], i) => ({ t: 'ol', n: i + 1, s: `${t} (${d})` })),
		{ t: 'h2', s: 'Aplicantes' },
		...apps.map((p) => ({ t: 'li', s: `${p.first_name} ${p.last_name} · ${p.city}, ${p.country}` }))
	];
	const lista = (/** @type {string} */ h, /** @type {string[] | undefined} */ a, /** @type {string} */ vacio) =>
		[{ t: 'h2', s: h }, ...(a?.length ? a.map((s) => ({ t: 'li', s })) : [{ t: 'meta', s: vacio }])];
	for (const p of apps) {
		const x = priv.get(p.id);
		const a = edad(p.birth_date);
		B.push({ t: 'break' }, { t: 'h1', s: `${p.first_name} ${p.last_name}` },
			{ t: 'meta', s: [`${p.city}, ${p.country}`, p.church_name, p.spouse_name ? `esposa: ${p.spouse_name}` : '', a ? `${a} años` : ''].filter(Boolean).join(' · ') },
			{ t: 'h2', s: 'Resumen' }, x?.bio_summary ? { t: 'p', s: x.bio_summary } : { t: 'meta', s: 'Todavía sin resumen.' },
			...lista('Lo más relevante de sus formularios', x?.form_highlights, 'Sin resumen de formularios todavía.'),
			...lista('Fortalezas', x?.strengths, 'Se completa con los formularios.'),
			...lista('Áreas de crecimiento', x?.growth_areas, 'Se completa con los formularios.'),
			{ t: 'h2', s: 'Preguntas para la evaluación presencial' },
			...(x?.questions_eval?.length ? x.questions_eval.map((/** @type {string} */ s, /** @type {number} */ i) => ({ t: 'ol', n: i + 1, s })) : [{ t: 'meta', s: 'Sin preguntas todavía.' }]));
	}
	const ejemplo = apps.some((p) => p.is_example);
	return {
		file: `paquete-evaluadores-${slug(e.city)}-${e.start_date}${ejemplo ? '-ejemplo' : ''}.pdf`,
		title: 'Paquete para evaluadores',
		sub: `Evaluación presencial · ${e.city}, ${e.country} · ${rango} · generado el ${fmtYear.format(hoy)}`,
		blocks: B,
		footer: `Confidencial · solo evaluadores de Acts 29 América Latina${ejemplo ? ' · datos de ejemplo' : ''}`
	};
}
