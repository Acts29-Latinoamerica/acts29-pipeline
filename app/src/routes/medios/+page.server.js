import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';

const POR_PAGINA = 60;

// §9e Medios y marca: marca, banco de fotos (las de Actividades) y el formulario «Historias de la red».
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const db = locals.supabase;
	const region = url.searchParams.get('region') ?? 'all';
	const anio = url.searchParams.get('anio') ?? 'all';
	const aptas = url.searchParams.get('aptas') === '1';
	const pagina = Math.max(1, Number(url.searchParams.get('pagina')) || 1);
	// 'all' todo, 'act' solo actividades, o el nombre de una colección del banco general
	const grupo = url.searchParams.get('grupo') ?? 'all';

	// La base filtra, ordena, cuenta y devuelve solo la página que se ve (vista banco_fotos).
	// Primero las de actividades (de la más nueva a la más vieja); al final, el banco general por colección.
	// Las colecciones no tienen región ni año: con esos filtros quedan afuera solas.
	/** @param {any} q */
	const filtrar = (q) => {
		if (region !== 'all') q = q.eq('region_id', region);
		if (/^\d{4}$/.test(anio)) q = q.eq('anio', Number(anio));
		if (grupo === 'act') q = q.not('activity_id', 'is', null);
		else if (grupo !== 'all') q = q.eq('coleccion', grupo);
		return q;
	};
	let fotosQ = filtrar(db.from('banco_fotos').select('id, drive_file_id, name, apta_redes, activity_id, coleccion, act_name, region_id, city, country, start_date', { count: 'exact' }));
	if (aptas) fotosQ = fotosQ.eq('apta_redes', true);
	fotosQ = fotosQ.order('start_date', { ascending: false, nullsFirst: false }).order('activity_id').order('coleccion').order('id').range(0, pagina * POR_PAGINA - 1);

	// las consultas salen ya, sin esperar el permiso (la base igual solo devuelve lo que la persona puede ver)
	const datos = Promise.all([
		fotosQ,
		filtrar(db.from('banco_fotos').select('id', { count: 'exact', head: true })).eq('apta_redes', true),
		db.from('activity_media').select('coleccion').not('coleccion', 'is', null),
		db.from('activities').select('start_date'),
		db.from('app_settings').select('value').eq('key', 'canva').maybeSingle()
	]);
	const { caps } = await requireView(parent, 'media');
	const [{ data: fotos, count: total }, { count: aptasTotal }, { data: cols }, { data: todas }, { data: ajuste }] = await datos;

	return {
		fotos: (fotos ?? []).map((/** @type {any} */ f) => ({
			id: f.id, drive_file_id: f.drive_file_id, name: f.name, apta_redes: f.apta_redes, activity_id: f.activity_id, coleccion: f.coleccion,
			act: f.activity_id ? { id: f.activity_id, name: f.act_name, region_id: f.region_id, city: f.city, country: f.country, start_date: f.start_date } : undefined
		})),
		total: total ?? 0, aptasTotal: aptas ? (total ?? 0) : (aptasTotal ?? 0),
		filtros: { region, anio, aptas, pagina, grupo },
		colecciones: [...new Set((cols ?? []).map((c) => /** @type {string} */ (c.coleccion)))].sort(),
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
