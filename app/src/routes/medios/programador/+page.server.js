import { error, fail } from '@sveltejs/kit';
import { META_APP_SECRET, YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET } from '$app/env/private';
import { requireView } from '#lib/server/guard.js';
import { copiarFotos } from '#lib/server/disenos.js';
import { tr } from '#lib/i18n/core.js';

// §9e Programador de publicaciones (solo administradores). Lo que se arma acá lo publica solo
// el publicador automático a la hora elegida; nada sale sin la confirmación «Revisé…».
// Una publicación para varias redes = una fila por red, unidas por «grupo». Cada fila guarda su
// propio texto (así se personaliza por red); el resto (tipo, archivos, fecha) se edita junto.
const TIPOS = /** @type {const} */ (['post', 'carrusel', 'reel', 'historia']);
const REDES = /** @type {const} */ (['instagram', 'facebook', 'youtube']);
const EDITABLES = ['borrador', 'revisar', 'programada', 'error'];
const COLUMNAS = 'id, red, grupo, tipo, texto, medios, programada_para, estado, error, permalink, publicada_at, bot_id, created_at, bot_keys(nombre)';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps } = await requireView(parent, 'media');
	if (!caps.admin) error(403, tr(locals.lang, 'El programador es solo para administradores.'));
	const db = locals.supabase;
	const [{ data: pendientes }, { data: publicadas }, { data: conexion }, { data: banco }] = await Promise.all([
		db.from('publicaciones').select(COLUMNAS).in('estado', ['borrador', 'revisar', 'programada', 'publicando', 'error'])
			.order('programada_para', { ascending: true, nullsFirst: false }).limit(600),
		db.from('publicaciones').select(COLUMNAS).eq('estado', 'publicada').order('publicada_at', { ascending: false }).limit(200),
		db.rpc('redes_estado'),
		db.from('activity_media').select('id, drive_file_id, activity_id, coleccion, activities!activity_media_activity_id_fkey(name, start_date)').eq('kind', 'img').eq('apta_redes', true).order('id', { ascending: false }).limit(800)
	]);
	const conexiones = /** @type {{ red: string, usuario: string, vence: string | null, problema: string | null }[]} */ (conexion ?? []);
	return {
		publicaciones: /** @type {any[]} */ ([...(pendientes ?? []), ...(publicadas ?? [])]),
		conexion: conexiones.find((c) => c.red === 'instagram') ?? null,
		conexionFb: conexiones.find((c) => c.red === 'facebook') ?? null,
		conexionYt: conexiones.find((c) => c.red === 'youtube') ?? null,
		banco: /** @type {any[]} */ (banco ?? []),
		appLista: !!META_APP_SECRET,
		googleListo: !!(YOUTUBE_CLIENT_ID && YOUTUBE_CLIENT_SECRET),
		aviso: url.searchParams.get('aviso'),
		detalle: url.searchParams.get('detalle')
	};
}

/** Revisa los archivos según el tipo y la red @param {string} tipo @param {any[]} medios @param {'es'|'en'} lang @param {string[]} redes */
function revisarMedios(tipo, medios, lang, redes) {
	const img = medios.filter((m) => m.tipo === 'img').length, vid = medios.filter((m) => m.tipo === 'video').length;
	if (medios.some((m) => !m.ruta)) return tr(lang, 'Hay fotos que todavía no se copiaron del Drive. Abre la publicación con «Editar» y espera a que terminen.');
	if (tipo === 'post' && !(img === 1 && vid === 0)) return tr(lang, 'Un post lleva una sola foto.');
	if (tipo === 'carrusel' && (medios.length < 2 || medios.length > 10)) return tr(lang, 'Un carrusel lleva entre 2 y 10 fotos o videos.');
	if (tipo === 'reel' && !(vid === 1 && img === 0)) return tr(lang, 'Un reel lleva un solo video.');
	if (tipo === 'historia' && medios.length !== 1) return tr(lang, 'Una historia lleva una sola foto o un solo video.');
	if (redes.includes('facebook') && tipo === 'carrusel' && vid) return tr(lang, 'En Facebook, una publicación con varias fotos no puede llevar videos.');
	if (redes.includes('facebook') && tipo === 'historia' && vid) return tr(lang, 'En Facebook, las historias se publican solo con foto.');
	if (redes.includes('youtube') && !(tipo === 'reel' && vid === 1 && img === 0)) return tr(lang, 'A YouTube solo va un video (tipo «Reel»).');
	return null;
}

/** Trae del Drive las fotos que falten (las que cargó un bot) y devuelve las filas al día @param {App.Locals['supabase']} db @param {number[]} ids */
async function conFotos(db, ids) {
	const leer = async () => (await db.from('publicaciones').select('id, red, tipo, medios, estado').in('id', ids)).data ?? [];
	const filas = await leer();
	const faltan = filas.filter((p) => EDITABLES.includes(p.estado) && (p.medios ?? []).some((/** @type {any} */ m) => !m.ruta));
	if (!faltan.length) return filas;
	// si no se puede, revisarMedios avisa que faltan
	for (const p of faltan) await copiarFotos(p.id).catch((e) => console.error('copiarFotos', p.id, e));
	return leer();
}

/** Los id que manda el formulario (uno o varios «id») @param {FormData} f */
const idsDe = (f) => [...new Set(f.getAll('id').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 10);

/** @type {import('./$types').Actions} */
export const actions = {
	guardar: async ({ locals, request }) => {
		const db = locals.supabase, lang = locals.lang;
		const f = await request.formData();
		const ids = idsDe(f);
		const tipo = String(f.get('tipo'));
		const accion = f.get('accion') === 'programar' ? 'programar' : 'borrador';
		/** @type {any[]} */ let medios = [];
		try { medios = JSON.parse(String(f.get('medios') ?? '[]')); } catch { /* vacío */ }
		medios = medios.filter((m) => m && (m.tipo === 'img' || m.tipo === 'video') && ((typeof m.ruta === 'string' && /^[\w/.-]+$/.test(m.ruta)) || (!m.ruta && typeof m.drive_file_id === 'string')))
			.map((m) => ({ ...(m.ruta ? { ruta: m.ruta } : { drive_file_id: String(m.drive_file_id) }), tipo: m.tipo, origen: m.origen === 'banco' ? 'banco' : 'subida', ...(m.medio_id ? { medio_id: Number(m.medio_id) } : {}) })).slice(0, 10);
		/** @type {Record<string, unknown>} */ let textos = {};
		try { textos = JSON.parse(String(f.get('textos') ?? '{}')) ?? {}; } catch { /* vacío */ }
		if (!TIPOS.includes(/** @type {any} */ (tipo))) return fail(400, { error: tr(lang, 'Elige el tipo de publicación.') });
		const redes = [...new Set(f.getAll('redes').map(String))].filter((r) => REDES.includes(/** @type {any} */ (r)));
		if (!redes.length) return fail(400, { error: tr(lang, 'Elige al menos una red.') });
		const fechaTxt = String(f.get('fecha') ?? '');
		const fecha = fechaTxt ? new Date(fechaTxt) : null;
		if (fecha && Number.isNaN(fecha.getTime())) return fail(400, { error: tr(lang, 'La fecha no es válida.') });

		/** @type {Record<string, any>} */
		const comun = { tipo, medios, programada_para: fecha?.toISOString() ?? null, estado: 'borrador' };
		if (accion === 'programar') {
			if (f.get('confirmo') !== 'si') return fail(400, { error: tr(lang, 'Para programar, confirma que revisaste el texto, los archivos y los permisos de las fotos.') });
			const mal = revisarMedios(tipo, medios, lang, redes);
			if (mal) return fail(400, { error: mal });
			if (!fecha) return fail(400, { error: tr(lang, 'Elige la fecha y la hora.') });
			if (fecha.getTime() < Date.now() - 5 * 60000) comun.programada_para = new Date().toISOString();
			comun.estado = 'programada';
		}
		const textoDe = (/** @type {string} */ red) => String(textos[red] ?? '').slice(0, 2200);

		// las filas que ya existen (la publicación que se está editando) y, si tienen grupo, las demás del grupo
		/** @type {any[]} */ let filas = [];
		let grupo = /** @type {string | null} */ (null);
		if (ids.length) {
			const { data } = await db.from('publicaciones').select('id, red, grupo, estado').in('id', ids);
			filas = data ?? [];
			if (filas.length !== ids.length) return fail(404, { error: tr(lang, 'No encontré esa publicación.') });
			if (filas.some((p) => !EDITABLES.includes(p.estado))) return fail(400, { error: tr(lang, 'Esa publicación ya salió o está saliendo: no se puede cambiar.') });
			grupo = filas.find((p) => p.grupo)?.grupo ?? null;
		}
		/** @type {any[]} */ let hermanas = [];
		if (grupo) {
			const { data } = await db.from('publicaciones').select('id, red, estado').eq('grupo', grupo).neq('estado', 'cancelada');
			hermanas = (data ?? []).filter((p) => !ids.includes(p.id));
		}
		const porRed = new Map(filas.map((p) => [p.red, p]));
		const nuevas = redes.filter((r) => !porRed.has(r));
		const repetida = nuevas.find((r) => hermanas.some((h) => h.red === r));
		if (repetida) return fail(400, { error: tr(lang, 'Esta publicación ya tiene su versión para esa red.') });
		const quitar = filas.filter((p) => !redes.includes(p.red));
		if (!grupo && redes.length + hermanas.length > 1) grupo = crypto.randomUUID();

		const quedan = filas.filter((p) => redes.includes(p.red));
		// si estaba programada y se vuelve a programar, se renueva la aprobación
		const renovar = quedan.filter((p) => p.estado === 'programada' && comun.estado === 'programada').map((p) => p.id);
		if (renovar.length) await db.from('publicaciones').update({ estado: 'borrador' }).in('id', renovar);
		for (const p of quedan) {
			const r = await db.from('publicaciones').update({ ...comun, texto: textoDe(p.red), grupo }).eq('id', p.id).in('estado', EDITABLES).select('id');
			if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(lang, 'No se pudo guardar.') });
		}
		if (nuevas.length) {
			const r = await db.from('publicaciones').insert(nuevas.map((red) => ({ ...comun, red, grupo, texto: textoDe(red) }))).select('id');
			if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(lang, 'No se pudo guardar.') });
		}
		if (quitar.length) await db.from('publicaciones').update({ estado: 'cancelada' }).in('id', quitar.map((p) => p.id)).in('estado', EDITABLES);
		return { ok: comun.estado === 'programada' ? tr(lang, 'Programada. Sale sola a la hora elegida.') : tr(lang, 'Borrador guardado.') };
	},

	publicarAhora: async ({ locals, request }) => {
		const ids = idsDe(await request.formData());
		const filas = await conFotos(locals.supabase, ids);
		const lista = filas.filter((p) => EDITABLES.includes(p.estado));
		if (!lista.length) return fail(400, { error: tr(locals.lang, 'Esa publicación ya salió o está saliendo.') });
		for (const p of lista) {
			const mal = revisarMedios(p.tipo, p.medios ?? [], locals.lang, [p.red]);
			if (mal) return fail(400, { error: mal });
		}
		const r = await locals.supabase.from('publicaciones').update({ estado: 'programada', programada_para: new Date().toISOString() }).in('id', lista.map((p) => p.id)).in('estado', EDITABLES).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo.') });
		return { ok: tr(locals.lang, 'Sale en los próximos 5 minutos.') };
	},

	// Un borrador (o algo «Para revisar») pasa a la cola con su fecha y hora, sin abrir el editor
	// (pedido de Facundo, 4 dic 2026). Pide la misma confirmación y los mismos controles que «Programar».
	aCola: async ({ locals, request }) => {
		const f = await request.formData();
		const ids = idsDe(f);
		const lang = locals.lang;
		if (f.get('confirmo') !== 'si') return fail(400, { error: tr(lang, 'Para programar, confirma que revisaste el texto, los archivos y los permisos de las fotos.') });
		const fecha = new Date(String(f.get('fecha') ?? ''));
		if (Number.isNaN(fecha.getTime())) return fail(400, { error: tr(lang, 'Elige la fecha y la hora.') });
		if (fecha.getTime() < Date.now() - 5 * 60000) return fail(400, { error: tr(lang, 'Esa hora ya pasó. Elige una fecha futura.') });
		const filas = await conFotos(locals.supabase, ids);
		const lista = filas.filter((p) => p.estado === 'borrador' || p.estado === 'revisar');
		if (!lista.length) return fail(400, { error: tr(lang, 'Esa publicación ya salió o está saliendo: no se puede cambiar.') });
		for (const p of lista) {
			const mal = revisarMedios(p.tipo, p.medios ?? [], lang, [p.red]);
			if (mal) return fail(400, { error: mal });
		}
		const r = await locals.supabase.from('publicaciones').update({ estado: 'programada', programada_para: new Date(Math.max(fecha.getTime(), Date.now())).toISOString() })
			.in('id', lista.map((p) => p.id)).in('estado', ['borrador', 'revisar']).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(lang, 'No se pudo.') });
		return { ok: tr(lang, 'En la cola. Sale sola a la hora elegida.') };
	},

	duplicar: async ({ locals, request }) => {
		const ids = idsDe(await request.formData());
		const { data: filas } = await locals.supabase.from('publicaciones').select('red, tipo, texto, medios, programada_para').in('id', ids);
		if (!filas?.length) return fail(404, { error: tr(locals.lang, 'No encontré esa publicación.') });
		const grupo = filas.length > 1 ? crypto.randomUUID() : null;
		const r = await locals.supabase.from('publicaciones').insert(filas.map((p) => ({ red: p.red, tipo: p.tipo, texto: p.texto, medios: p.medios, grupo, estado: 'borrador', programada_para: null }))).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo.') });
		return { ok: tr(locals.lang, 'Copia guardada en Borradores, sin fecha.') };
	},

	reprogramar: async ({ locals, request }) => {
		const f = await request.formData();
		const ids = idsDe(f);
		const fecha = new Date(String(f.get('fecha') ?? ''));
		if (Number.isNaN(fecha.getTime())) return fail(400, { error: tr(locals.lang, 'La fecha no es válida.') });
		if (fecha.getTime() < Date.now() - 5 * 60000) return fail(400, { error: tr(locals.lang, 'Esa hora ya pasó. Elige una fecha futura.') });
		const r = await locals.supabase.from('publicaciones').update({ programada_para: fecha.toISOString() }).in('id', ids).in('estado', EDITABLES).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Esa publicación ya salió o está saliendo: no se puede cambiar.') });
		return { ok: tr(locals.lang, 'Fecha cambiada.') };
	},

	cancelar: async ({ locals, request }) => {
		const ids = idsDe(await request.formData());
		const r = await locals.supabase.from('publicaciones').update({ estado: 'cancelada' }).in('id', ids).in('estado', EDITABLES).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Esa publicación ya salió o está saliendo: no se puede cancelar.') });
		return { ok: tr(locals.lang, 'Publicación cancelada.') };
	},

	reintentar: async ({ locals, request }) => {
		const ids = idsDe(await request.formData());
		const r = await locals.supabase.from('publicaciones').update({ estado: 'programada', programada_para: new Date().toISOString() }).in('id', ids).eq('estado', 'error').select('id');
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
