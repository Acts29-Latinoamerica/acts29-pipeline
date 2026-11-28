import { error, fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { COUNTRY_REGION } from '#lib/catalog.js';
import { TIPO_ACT, tituloDe } from '#lib/actividades.js';
import { driveConfigurado, carpetaEventos, linkCarpeta } from '#lib/server/drive.js';
import { escanear, mediosDe } from '#lib/server/importar-drive.js';
import { robot } from '#lib/server/sheet/conexion.js';
import { tr } from '#lib/i18n/core.js';

// Cloudflare deja ~50 llamadas por pedido (al Drive y a la base): se importa de a pocas carpetas.
const LOTE = 12;

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const { caps } = await requireView(parent, 'acts');
	if (!caps.admin) error(403, tr(locals.lang, 'Solo los administradores importan desde el Drive.'));
	const { data: items } = await locals.supabase.from('drive_import_items').select('*').order('path');
	return { items: items ?? [], configurado: driveConfigurado(), raiz: driveConfigurado() ? linkCarpeta(/** @type {string} */ (carpetaEventos())) : null, robot: robot() };
}

/** @type {import('./$types').Actions} */
export const actions = {
	escanear: async ({ locals }) => {
		if (!driveConfigurado()) return fail(400, { error: tr(locals.lang, 'Todavía no está conectada la carpeta de eventos del Drive.') });
		try {
			const encontradas = await escanear(/** @type {string} */ (carpetaEventos()));
			const { data: ya } = await locals.supabase.from('drive_import_items').select('drive_folder_id, status');
			const viejas = new Map((ya ?? []).map((x) => [x.drive_folder_id, x.status]));
			const nuevas = encontradas.filter((e) => !viejas.has(e.drive_folder_id));
			if (nuevas.length) {
				const r = await locals.supabase.from('drive_import_items').insert(nuevas);
				if (r.error) return fail(400, { error: r.error.message });
			}
			// las que ya estaban y todavía no se importaron: se actualiza el conteo y la ruta (en una sola llamada;
			// se conserva lo que el administrador ya corrigió)
			const { data: previas } = await locals.supabase.from('drive_import_items').select('drive_folder_id, status, parsed').in('status', ['listo', 'revisar']);
			const prev = new Map((previas ?? []).map((x) => [x.drive_folder_id, x]));
			const act = encontradas.filter((x) => prev.has(x.drive_folder_id)).map((e) => {
				const p = /** @type {any} */ (prev.get(e.drive_folder_id));
				return { ...e, status: p.parsed?.editado ? p.status : e.status, parsed: p.parsed?.editado ? p.parsed : e.parsed, scanned_at: new Date().toISOString() };
			});
			if (act.length) {
				const r = await locals.supabase.from('drive_import_items').upsert(act, { onConflict: 'drive_folder_id' });
				if (r.error) return fail(400, { error: r.error.message });
			}
			return { ok: tr(locals.lang, 'Listo: {n} carpetas en el Drive, {m} nuevas para revisar.', { n: encontradas.length, m: nuevas.length }) };
		} catch (e) { return fail(400, { error: /** @type {Error} */ (e).message }); }
	},
	editar: async ({ locals, request }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const { data: it } = await locals.supabase.from('drive_import_items').select('parsed').eq('id', id).maybeSingle();
		if (!it) return fail(404, { error: tr(locals.lang, 'No encontré esa carpeta.') });
		const pais = String(f.get('pais') ?? '');
		const tipo = String(f.get('tipo') ?? '');
		const fecha = String(f.get('fecha') ?? '');
		const ciudad = String(f.get('ciudad') ?? '').trim().slice(0, 80) || null;
		if (!COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (pais)]) return fail(400, { error: tr(locals.lang, 'Elige el país.') });
		if (!TIPO_ACT[tipo]) return fail(400, { error: tr(locals.lang, 'Elige el tipo.') });
		if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fail(400, { error: tr(locals.lang, 'Elige la fecha (al menos el mes).') });
		const parsed = { ...it.parsed, pais, region: COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (pais)], tipo, tipos: [tipo], ciudad, fecha, faltan: [], titulo: String(f.get('titulo') ?? '').trim().slice(0, 160) || tituloDe(tipo, ciudad ?? pais, pais), editado: true };
		const r = await locals.supabase.from('drive_import_items').update({ parsed, status: 'listo' }).eq('id', id);
		return r.error ? fail(400, { error: r.error.message }) : { ok: tr(locals.lang, 'Lista para importar.') };
	},
	ignorar: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await locals.supabase.from('drive_import_items').update({ status: f.get('volver') ? 'revisar' : 'ignorada' }).eq('id', Number(f.get('id')));
		return r.error ? fail(400, { error: r.error.message }) : { ok: '' };
	},
	// Quita de la galería (no del Drive) las fotos importadas que no estén en una subcarpeta permitida:
	// por ejemplo, imágenes dentro de «Formularios Confidenciales» o «Reportes».
	limpiar: async ({ locals }) => {
		const db = locals.supabase;
		const { data: acts } = await db.from('activities').select('id, drive_folder_id').eq('source', 'drive').not('drive_folder_id', 'is', null);
		if (!acts?.length) return { ok: tr(locals.lang, 'No hay actividades importadas.') };
		try {
			const permitidos = await mediosDe(acts.map((a) => /** @type {string} */ (a.drive_folder_id)));
			// la base devuelve hasta 1000 filas por consulta: se lee por páginas
			/** @type {{ id: number, activity_id: number, drive_file_id: string }[]} */
			const medios = [];
			for (let i = 0; ; i += 1000) {
				const { data: pag, error: e } = await db.from('activity_media').select('id, activity_id, drive_file_id').in('activity_id', acts.map((a) => a.id)).order('id').range(i, i + 999);
				if (e) return fail(400, { error: e.message });
				medios.push(...(pag ?? []));
				if (!pag || pag.length < 1000) break;
			}
			const ok = new Map(acts.map((a) => [a.id, new Set((permitidos[/** @type {string} */ (a.drive_folder_id)] ?? []).map((f) => f.id))]));
			const quitar = medios.filter((m) => !ok.get(m.activity_id)?.has(m.drive_file_id)).map((m) => m.id);
			for (let i = 0; i < quitar.length; i += 200) {
				const r = await db.from('activity_media').delete().in('id', quitar.slice(i, i + 200));
				if (r.error) return fail(400, { error: r.error.message });
			}
			return { ok: quitar.length ? tr(locals.lang, 'Se quitaron de la galería {n} archivos que estaban en carpetas privadas o de gastos (siguen en el Drive).', { n: quitar.length }) : tr(locals.lang, 'Revisadas {n} fotos y videos: ninguno venía de carpetas privadas.', { n: medios.length }) };
		} catch (e) { return fail(400, { error: /** @type {Error} */ (e).message }); }
	},
	importar: async ({ locals, request }) => {
		const ids = (await request.formData()).getAll('ids').map(Number).filter(Boolean);
		const db = locals.supabase;
		const { data: items } = await db.from('drive_import_items').select('*').in('id', ids.length ? ids : [0]).eq('status', 'listo').limit(LOTE);
		if (!items?.length) return fail(400, { error: tr(locals.lang, 'Elige carpetas listas para importar.') });
		try {
			const medios = await mediosDe(items.map((i) => i.drive_folder_id));
			const { data: evs } = await db.from('assessment_events').select('id, country, start_date');
			let hechas = 0, fotos = 0;
			for (const it of items) {
				const p = it.parsed ?? {};
				if (!p.pais || !p.fecha || !TIPO_ACT[p.tipo]) continue;
				// evaluación presencial: se vincula con la que ya está en la app (mismo país y mes)
				const ev = p.tipo === 'assessment' ? (evs ?? []).find((e) => e.country === p.pais && e.start_date.slice(0, 7) === p.fecha.slice(0, 7)) : null;
				const ins = await db.from('activities').insert({
					name: p.titulo || tituloDe(p.tipo, p.ciudad ?? p.pais, p.pais), type: p.tipo, region_id: COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (p.pais)], country: p.pais,
					city: p.ciudad || p.pais, start_date: ev ? ev.start_date : p.fecha, source: 'drive', drive_folder_id: it.drive_folder_id, drive_path: it.path,
					assessment_event_id: ev?.id ?? null, created_by: locals.user?.id
				}).select('id').single();
				if (ins.error) throw new Error(`${it.path}: ${ins.error.message}`);
				const fs = medios[it.drive_folder_id] ?? [];
				if (fs.length) {
					const r = await db.from('activity_media').upsert(fs.map((x) => {
						const meta = x.imageMediaMetadata ?? x.videoMediaMetadata ?? {};
						return { activity_id: ins.data.id, drive_file_id: x.id, name: x.name, mime_type: x.mimeType, kind: x.mimeType.startsWith('video/') ? 'video' : 'img', width: meta.width ?? null, height: meta.height ?? null };
					}), { onConflict: 'drive_file_id', ignoreDuplicates: true });
					if (r.error) throw new Error(`${it.path}: ${r.error.message}`);
				}
				await db.from('drive_import_items').update({ status: 'importada', activity_id: ins.data.id, files_count: fs.length }).eq('id', it.id);
				hechas++; fotos += fs.length;
			}
			return { ok: tr(locals.lang, hechas === 1 ? 'Importadas {n} actividad con {f} fotos y videos.' : 'Importadas {n} actividades con {f} fotos y videos.', { n: hechas, f: fotos }) + (ids.length > LOTE ? ' ' + tr(locals.lang, 'Se importan de a {n}: vuelve a tocar «Importar» para seguir con las demás.', { n: LOTE }) : '') };
		} catch (e) { return fail(400, { error: /** @type {Error} */ (e).message }); }
	}
};
