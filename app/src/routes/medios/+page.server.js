import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';

const POR_PAGINA = 60;

// §9e Medios y marca: marca, banco de fotos (las de Actividades) y el formulario «Historias de la red».
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps } = await requireView(parent, 'media');
	const db = locals.supabase;
	const region = url.searchParams.get('region') ?? 'all';
	const anio = url.searchParams.get('anio') ?? 'all';
	const aptas = url.searchParams.get('aptas') === '1';
	const pagina = Math.max(1, Number(url.searchParams.get('pagina')) || 1);
	// 'all' todo, 'act' solo actividades, o el nombre de una colección del banco general
	const grupo = url.searchParams.get('grupo') ?? 'all';

	// actividades (con el filtro) en orden de fecha; después sus fotos (sin videos), por páginas de la base
	let q = db.from('activities').select('id, name, region_id, city, country, start_date').order('start_date', { ascending: false });
	if (region !== 'all') q = q.eq('region_id', region);
	if (/^\d{4}$/.test(anio)) q = q.gte('start_date', `${anio}-01-01`).lte('start_date', `${anio}-12-31`);
	const [{ data: acts }, { data: ajuste }, { data: todas }] = await Promise.all([
		q, db.from('app_settings').select('value').eq('key', 'canva').maybeSingle(),
		db.from('activities').select('start_date')
	]);
	const lista = acts ?? [];
	const orden = new Map(lista.map((a, i) => [a.id, i]));
	/** @type {any[]} */
	const fotos = [];
	for (let i = 0; lista.length; i += 1000) {
		let m = db.from('activity_media').select('id, drive_file_id, name, apta_redes, activity_id').eq('kind', 'img').in('activity_id', lista.map((a) => a.id)).order('id').range(i, i + 999);
		if (aptas) m = m.eq('apta_redes', true);
		const { data: pag } = await m;
		fotos.push(...(pag ?? []));
		if (!pag || pag.length < 1000) break;
	}
	fotos.sort((a, b) => /** @type {number} */ (orden.get(a.activity_id)) - /** @type {number} */ (orden.get(b.activity_id)) || a.id - b.id);
	// banco general: fotos que no son de una actividad (stock, iglesias de la red…), agrupadas por colección.
	// No tienen región ni fecha: se muestran sin esos filtros, o al elegir su colección.
	const { data: cols } = await db.from('activity_media').select('coleccion').not('coleccion', 'is', null);
	const colecciones = [...new Set((cols ?? []).map((c) => /** @type {string} */ (c.coleccion)))].sort();
	let lista_fotos = fotos;
	if (grupo !== 'act' && (grupo !== 'all' || (region === 'all' && anio === 'all'))) {
		let g = db.from('activity_media').select('id, drive_file_id, name, apta_redes, activity_id, coleccion').eq('kind', 'img').not('coleccion', 'is', null).order('coleccion').order('id');
		if (grupo !== 'all') g = g.eq('coleccion', grupo);
		if (aptas) g = g.eq('apta_redes', true);
		const { data: gen } = await g;
		lista_fotos = grupo === 'all' ? [...fotos, ...(gen ?? [])] : (gen ?? []);
	}
	const porId = new Map(lista.map((a) => [a.id, a]));
	return {
		fotos: lista_fotos.slice(0, pagina * POR_PAGINA).map((f) => ({ ...f, act: porId.get(f.activity_id) })),
		total: lista_fotos.length, aptasTotal: lista_fotos.filter((f) => f.apta_redes).length,
		filtros: { region, anio, aptas, pagina, grupo }, colecciones,
		anios: [...new Set((todas ?? []).map((a) => a.start_date.slice(0, 4)))].sort().reverse(),
		canva: /** @type {{ nombre: string, url: string }[]} */ (/** @type {any} */ (ajuste)?.value?.plantillas ?? []),
		admin: caps.admin
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	apta: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await locals.supabase.from('activity_media').update({ apta_redes: f.get('v') === 'true' }).eq('id', Number(f.get('medio'))).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Solo un administrador marca las fotos aptas para redes.') });
		return { ok: f.get('v') === 'true' ? tr(locals.lang, 'Marcada como apta para redes.') : tr(locals.lang, 'Marcada como no apta para redes.') };
	},
	canva: async ({ locals, request }) => {
		const f = await request.formData();
		const nombres = f.getAll('nombre').map(String), urls = f.getAll('url').map(String);
		// enlaces de canva.com o enlaces de plantilla cortos (canva.link)
		const ES_CANVA = /^https:\/\/((www\.)?canva\.com|canva\.link)\//;
		const plantillas = nombres.map((nombre, i) => ({ nombre: nombre.trim().slice(0, 80), url: (urls[i] ?? '').trim() }))
			.filter((p) => p.nombre && ES_CANVA.test(p.url)).slice(0, 24);
		if (nombres.some((n, i) => n.trim() && !ES_CANVA.test((urls[i] ?? '').trim()))) return fail(400, { error: tr(locals.lang, 'Cada plantilla necesita un enlace de canva.com.') });
		const r = await locals.supabase.from('app_settings').upsert({ key: 'canva', value: { plantillas }, updated_at: new Date().toISOString() }).select('key');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Solo un administrador edita las plantillas.') });
		return { ok: tr(locals.lang, 'Plantillas de Canva guardadas.') };
	}
};
