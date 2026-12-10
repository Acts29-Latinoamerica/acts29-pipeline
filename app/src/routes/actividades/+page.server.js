import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { COUNTRY_REGION } from '#lib/catalog.js';
import { TIPO_ACT, nombreCarpeta, leerCarpeta, elegirCarpetaExistente } from '#lib/actividades.js';
import { driveConfigurado, carpetaEventos, carpeta, crearCarpeta, listar, esCarpeta, linkCarpeta } from '#lib/server/drive.js';
import { mediosDe } from '#lib/server/importar-drive.js';
import { tr } from '#lib/i18n/core.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const db = locals.supabase;
	// las actividades salen ya, sin esperar el permiso (la base igual filtra con RLS)
	const actsP = db.from('activities').select('id, name, type, region_id, country, city, venue_type, venue_name, venue_address, start_date, end_date, attendees, description, drive_folder_id, source, assessment_event_id, cover_media_id, created_by, is_example')
		.order('start_date', { ascending: false });
	const { caps } = await requireView(parent, 'acts');
	const [{ data: acts, error: errActs }, { data: evs }] = await Promise.all([
		actsP,
		// las evaluaciones presenciales realizadas aparecen solas en la línea de tiempo (si no tienen actividad propia)
		caps.team ? db.from('assessment_events').select('id, city, country, region_id, start_date, end_date').eq('status', 'done') : Promise.resolve({ data: [] })
	]);
	if (errActs) console.error('actividades:', errActs.message);
	const vinculadas = new Set((acts ?? []).map((a) => a.assessment_event_id).filter(Boolean));
	return {
		actividades: /** @type {any[]} */ (acts ?? []),
		// las fotos y videos (miles) llegan después, sin frenar la pantalla
		medios: mediosDeActividades(db),
		evaluaciones: (evs ?? []).filter((e) => !vinculadas.has(e.id)),
		puede: { admin: caps.admin, regiones: /** @type {string[]} */ (caps.leaderRegions ?? []) },
		drive: driveConfigurado() ? linkCarpeta(/** @type {string} */ (carpetaEventos())) : null
	};
}

/**
 * Todas las fotos y videos de las actividades, de a 1000 (el tope de la base por consulta), en paralelo.
 * @param {import('@supabase/supabase-js').SupabaseClient} db
 * @returns {Promise<{ id: number, activity_id: number, drive_file_id: string, kind: string, name: string, apta_redes: boolean }[]>}
 */
async function mediosDeActividades(db) {
	const cols = 'id, activity_id, drive_file_id, kind, name, apta_redes';
	const base = () => db.from('activity_media').select(cols).not('activity_id', 'is', null).order('id');
	const { data: primera, count } = await db.from('activity_media').select(cols, { count: 'exact' }).not('activity_id', 'is', null).order('id').range(0, 999);
	const resto = Math.max(0, Math.ceil((count ?? 0) / 1000) - 1);
	const otras = await Promise.all(Array.from({ length: resto }, (_, i) => base().range((i + 1) * 1000, (i + 2) * 1000 - 1)));
	return /** @type {any[]} */ ([...(primera ?? []), ...otras.flatMap((r) => r.data ?? [])]);
}

const txt = (/** @type {FormDataEntryValue | null} */ v, max = 200) => String(v ?? '').trim().slice(0, max) || null;
const fecha = (/** @type {FormDataEntryValue | null} */ v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null);

/** @type {import('./$types').Actions} */
export const actions = {
	guardar: async ({ locals, request }) => {
		const f = await request.formData();
		const country = String(f.get('country') ?? '');
		const region_id = COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (country)];
		const type = String(f.get('type') ?? '');
		const d = {
			name: txt(f.get('name'), 160), type, region_id, country, city: txt(f.get('city'), 80),
			venue_type: ['church', 'hotel', 'rented', 'retreat_center', 'other'].includes(String(f.get('venue_type'))) ? String(f.get('venue_type')) : null,
			venue_name: txt(f.get('venue_name')), venue_address: txt(f.get('venue_address')),
			start_date: fecha(f.get('start_date')), end_date: fecha(f.get('end_date')),
			attendees: f.get('attendees') ? Math.max(0, Math.round(Number(f.get('attendees')) || 0)) : null,
			description: txt(f.get('description'), 3000), updated_at: new Date().toISOString()
		};
		if (!d.name) return fail(400, { error: tr(locals.lang, 'Ponle un nombre a la actividad.') });
		if (!region_id) return fail(400, { error: tr(locals.lang, 'Elige un país de la red.') });
		if (!d.city) return fail(400, { error: tr(locals.lang, 'Escribe la ciudad donde se hizo.') });
		if (!TIPO_ACT[type]) return fail(400, { error: tr(locals.lang, 'Elige el tipo de actividad.') });
		if (!d.start_date) return fail(400, { error: tr(locals.lang, 'Elige la fecha.') });
		if (d.end_date && d.end_date < d.start_date) return fail(400, { error: tr(locals.lang, 'La fecha de cierre no puede ser anterior a la de inicio.') });
		const id = Number(f.get('id'));
		if (id) {
			const r = await locals.supabase.from('activities').update(d).eq('id', id).select('id');
			if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No tienes permiso para editar esta actividad.') });
			return { ok: tr(locals.lang, 'Actividad guardada.'), id };
		}
		const r = await locals.supabase.from('activities').insert({ ...d, created_by: locals.user?.id }).select('id').single();
		if (r.error) return fail(400, { error: r.error.message });
		// §9b: busca una carpeta del mismo mes y país en el Drive antes de crear una nueva
		let aviso = '';
		if (driveConfigurado()) {
			try {
				const anioNum = Number(d.start_date.slice(0, 4));
				const mes = Number(d.start_date.slice(5, 7));
				const anioId = await carpeta(/** @type {string} */ (carpetaEventos()), String(anioNum));
				const hijosAnio = (await listar(anioId)).filter(esCarpeta);
				const carpetasMes = hijosAnio.filter((h) => {
					const p = leerCarpeta(h.name, anioNum);
					return p.soloMes && p.mes === mes;
				});
				const subsMes = (await Promise.all(carpetasMes.map((m) => listar(m.id))))
					.flat().filter(esCarpeta).map((h) => ({ ...h, mes }));
				const { data: conCarpeta } = await locals.supabase.from('activities').select('drive_folder_id').not('drive_folder_id', 'is', null);
				const usadas = new Set((conCarpeta ?? []).map((x) => /** @type {string} */ (x.drive_folder_id)));
				const nombre = nombreCarpeta({ start_date: d.start_date, country, city: /** @type {string} */ (d.city), type });
				const cid = elegirCarpetaExistente([...hijosAnio, ...subsMes], { anio: anioNum, mes, pais: country, tipo: type, nombre, usadas })
					?? await crearCarpeta(anioId, nombre);
				await locals.supabase.from('activities').update({ drive_folder_id: cid, source: 'app' }).eq('id', r.data.id);
			} catch (e) { aviso = ' ' + tr(locals.lang, 'No se pudo crear la carpeta en el Drive: {e}', { e: /** @type {Error} */ (e).message }); }
		} else aviso = ' ' + tr(locals.lang, 'Las fotos se podrán subir cuando esté conectado el Drive.');
		return { ok: tr(locals.lang, 'Actividad registrada.') + aviso, id: r.data.id };
	},
	borrar: async ({ locals, request }) => {
		const id = Number((await request.formData()).get('id'));
		const r = await locals.supabase.from('activities').delete().eq('id', id).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Solo un administrador puede borrar actividades.') });
		return { ok: tr(locals.lang, 'Actividad borrada. Las fotos siguen en el Drive.'), borrada: id };
	},
	portada: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await locals.supabase.from('activities').update({ cover_media_id: Number(f.get('medio')) }).eq('id', Number(f.get('id'))).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No tienes permiso para cambiar la portada.') });
		return { ok: tr(locals.lang, 'Portada cambiada.'), id: Number(f.get('id')) };
	},
	apta: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await locals.supabase.from('activity_media').update({ apta_redes: f.get('v') === 'true' }).eq('id', Number(f.get('medio'))).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Solo un administrador marca las fotos aptas para redes.') });
		return { ok: '', id: Number(f.get('id')) };
	},
	// Trae las fotos y videos que estén en la carpeta del Drive y todavía no estén en la galería
	actualizar: async ({ locals, request }) => {
		const id = Number((await request.formData()).get('id'));
		const { data: a } = await locals.supabase.from('activities').select('id, drive_folder_id').eq('id', id).maybeSingle();
		if (!a?.drive_folder_id) return fail(400, { error: tr(locals.lang, 'Esta actividad no tiene carpeta en el Drive.') });
		try {
			const fs = (await mediosDe([a.drive_folder_id]))[a.drive_folder_id] ?? [];
			const { data: ya } = await locals.supabase.from('activity_media').select('drive_file_id').eq('activity_id', id);
			const tengo = new Set((ya ?? []).map((m) => m.drive_file_id));
			const nuevos = fs.filter((x) => !tengo.has(x.id));
			if (nuevos.length) {
				const r = await locals.supabase.from('activity_media').upsert(nuevos.map((x) => {
					const meta = x.imageMediaMetadata ?? x.videoMediaMetadata ?? {};
					return { activity_id: id, drive_file_id: x.id, name: x.name, mime_type: x.mimeType, kind: x.mimeType.startsWith('video/') ? 'video' : 'img', width: meta.width ?? null, height: meta.height ?? null };
				}), { onConflict: 'drive_file_id', ignoreDuplicates: true });
				if (r.error) return fail(400, { error: r.error.message });
			}
			return { ok: nuevos.length ? tr(locals.lang, 'Se sumaron {n} fotos y videos del Drive.', { n: nuevos.length }) : tr(locals.lang, 'No hay fotos nuevas en la carpeta del Drive.'), id };
		} catch (e) { return fail(400, { error: /** @type {Error} */ (e).message }); }
	},
	quitar: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await locals.supabase.from('activity_media').delete().eq('id', Number(f.get('medio'))).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Solo un administrador quita fotos.') });
		return { ok: tr(locals.lang, 'Quitada de la galería. El archivo sigue en el Drive.'), id: Number(f.get('id')) };
	}
};
