import { error, fail } from '@sveltejs/kit';
import { META_APP_SECRET, YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET } from '$app/env/private';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';

// §9e Programador de publicaciones (solo administradores). Lo que se arma acá lo publica solo
// el publicador automático a la hora elegida; nada sale sin la confirmación «Revisé…».
const TIPOS = /** @type {const} */ (['post', 'carrusel', 'reel', 'historia']);

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps } = await requireView(parent, 'media');
	if (!caps.admin) error(403, tr(locals.lang, 'El programador es solo para administradores.'));
	const db = locals.supabase;
	const [{ data: pubs }, { data: conexion }, { data: banco }] = await Promise.all([
		db.from('publicaciones').select('id, red, grupo, tipo, texto, medios, programada_para, estado, error, permalink, publicada_at, bot_id, created_at, bot_keys(nombre)')
			.neq('estado', 'cancelada').order('programada_para', { ascending: true, nullsFirst: false }).limit(300),
		db.rpc('redes_estado'),
		db.from('activity_media').select('id, drive_file_id, activity_id, coleccion, activities(name, start_date)').eq('kind', 'img').eq('apta_redes', true).order('id', { ascending: false }).limit(800)
	]);
	return {
		publicaciones: /** @type {any[]} */ (pubs ?? []),
		conexion: /** @type {{ red: string, usuario: string, vence: string | null }[]} */ (conexion ?? []).find((c) => c.red === 'instagram') ?? null,
		conexionFb: /** @type {{ red: string, usuario: string, vence: string | null }[]} */ (conexion ?? []).find((c) => c.red === 'facebook') ?? null,
		banco: /** @type {any[]} */ (banco ?? []),
		conexionYt: /** @type {{ red: string, usuario: string, vence: string | null }[]} */ (conexion ?? []).find((c) => c.red === 'youtube') ?? null,
		appLista: !!META_APP_SECRET,
		googleListo: !!(YOUTUBE_CLIENT_ID && YOUTUBE_CLIENT_SECRET),
		aviso: url.searchParams.get('aviso'),
		detalle: url.searchParams.get('detalle')
	};
}

/** Revisa los archivos según el tipo y la red @param {string} tipo @param {any[]} medios @param {'es'|'en'} lang @param {string[]} redes */
function revisarMedios(tipo, medios, lang, redes) {
	const img = medios.filter((m) => m.tipo === 'img').length, vid = medios.filter((m) => m.tipo === 'video').length;
	if (tipo === 'post' && !(img === 1 && vid === 0)) return tr(lang, 'Un post lleva una sola foto.');
	if (tipo === 'carrusel' && (medios.length < 2 || medios.length > 10)) return tr(lang, 'Un carrusel lleva entre 2 y 10 fotos o videos.');
	if (tipo === 'reel' && !(vid === 1 && img === 0)) return tr(lang, 'Un reel lleva un solo video.');
	if (tipo === 'historia' && medios.length !== 1) return tr(lang, 'Una historia lleva una sola foto o un solo video.');
	if (redes.includes('facebook') && tipo === 'carrusel' && vid) return tr(lang, 'En Facebook, una publicación con varias fotos no puede llevar videos.');
	if (redes.includes('facebook') && tipo === 'historia' && vid) return tr(lang, 'En Facebook, las historias se publican solo con foto.');
	if (redes.includes('youtube') && !(tipo === 'reel' && vid === 1 && img === 0)) return tr(lang, 'A YouTube solo va un video (tipo «Reel»).');
	return null;
}

/** @type {import('./$types').Actions} */
export const actions = {
	guardar: async ({ locals, request }) => {
		const f = await request.formData();
		const id = Number(f.get('id')) || null;
		const tipo = String(f.get('tipo'));
		const texto = String(f.get('texto') ?? '').slice(0, 2200);
		const accion = f.get('accion') === 'programar' ? 'programar' : 'borrador';
		/** @type {any[]} */ let medios = [];
		try { medios = JSON.parse(String(f.get('medios') ?? '[]')); } catch { /* vacío */ }
		medios = medios.filter((m) => m && typeof m.ruta === 'string' && /^[\w/.-]+$/.test(m.ruta) && (m.tipo === 'img' || m.tipo === 'video'))
			.map((m) => ({ ruta: m.ruta, tipo: m.tipo, origen: m.origen === 'banco' ? 'banco' : 'subida', ...(m.medio_id ? { medio_id: Number(m.medio_id) } : {}) })).slice(0, 10);
		if (!TIPOS.includes(/** @type {any} */ (tipo))) return fail(400, { error: tr(locals.lang, 'Elige el tipo de publicación.') });
		// redes: al crear se puede elegir una o las dos (una fila por red, unidas por «grupo»); al editar, la red no cambia
		const redes = [...new Set(f.getAll('redes').map(String))].filter((r) => r === 'instagram' || r === 'facebook' || r === 'youtube');
		if (!id && !redes.length) return fail(400, { error: tr(locals.lang, 'Elige al menos una red.') });
		const fechaTxt = String(f.get('fecha') ?? '');
		const fecha = fechaTxt ? new Date(fechaTxt) : null;
		if (fecha && Number.isNaN(fecha.getTime())) return fail(400, { error: tr(locals.lang, 'La fecha no es válida.') });

		/** @type {Record<string, any>} */
		const fila = { tipo, texto, medios, programada_para: fecha?.toISOString() ?? null, estado: 'borrador' };
		if (accion === 'programar') {
			if (f.get('confirmo') !== 'si') return fail(400, { error: tr(locals.lang, 'Para programar, confirma que revisaste el texto, los archivos y los permisos de las fotos.') });
			const mal = revisarMedios(tipo, medios, locals.lang, id ? [String(f.get('red') ?? 'instagram')] : redes);
			if (mal) return fail(400, { error: mal });
			if (!fecha) return fail(400, { error: tr(locals.lang, 'Elige la fecha y la hora.') });
			if (fecha.getTime() < Date.now() - 5 * 60000) fila.programada_para = new Date().toISOString();
			fila.estado = 'programada';
		}
		if (id) {
			const { data: ant } = await locals.supabase.from('publicaciones').select('estado').eq('id', id).maybeSingle();
			if (!ant) return fail(404, { error: tr(locals.lang, 'No encontré esa publicación.') });
			if (['publicando', 'publicada'].includes(ant.estado)) return fail(400, { error: tr(locals.lang, 'Esa publicación ya salió o está saliendo: no se puede cambiar.') });
			// si estaba programada y se vuelve a programar, se renueva la aprobación
			if (ant.estado === 'programada' && fila.estado === 'programada') await locals.supabase.from('publicaciones').update({ estado: 'borrador' }).eq('id', id);
			const r = await locals.supabase.from('publicaciones').update(fila).eq('id', id).select('id');
			if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo guardar.') });
		} else {
			const grupo = redes.length > 1 ? crypto.randomUUID() : null;
			const r = await locals.supabase.from('publicaciones').insert(redes.map((red) => ({ ...fila, red, grupo }))).select('id');
			if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo guardar.') });
		}
		return { ok: fila.estado === 'programada' ? tr(locals.lang, 'Programada. Sale sola a la hora elegida.') : tr(locals.lang, 'Borrador guardado.') };
	},

	cancelar: async ({ locals, request }) => {
		const id = Number((await request.formData()).get('id'));
		const r = await locals.supabase.from('publicaciones').update({ estado: 'cancelada' }).eq('id', id).in('estado', ['borrador', 'revisar', 'programada', 'error']).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Esa publicación ya salió o está saliendo: no se puede cancelar.') });
		return { ok: tr(locals.lang, 'Publicación cancelada.') };
	},

	reintentar: async ({ locals, request }) => {
		const id = Number((await request.formData()).get('id'));
		const r = await locals.supabase.from('publicaciones').update({ estado: 'programada', programada_para: new Date().toISOString() }).eq('id', id).eq('estado', 'error').select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo.') });
		return { ok: tr(locals.lang, 'Vuelve a intentarse en los próximos minutos.') };
	},

	desconectar: async ({ locals, request }) => {
		const pedida = (await request.formData()).get('red');
		const red = pedida === 'facebook' || pedida === 'youtube' ? pedida : 'instagram';
		const { error: e } = await locals.supabase.rpc('redes_desconectar', { p_red: red });
		if (e) return fail(400, { error: e.message });
		if (red === 'youtube') return { ok: tr(locals.lang, 'YouTube desconectado. Los videos programados para el canal no van a salir hasta que lo vuelvas a conectar.') };
		return { ok: red === 'facebook' ? tr(locals.lang, 'Facebook desconectado. Lo programado para la página no va a salir hasta que la vuelvas a conectar.') : tr(locals.lang, 'Instagram desconectado. Lo programado no va a salir hasta que lo vuelvas a conectar.') };
	}
};
