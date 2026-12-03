// Miniaturas, fotos y videos de las actividades (§9b). Pasan por la app: el Drive de Acts 29
// no está abierto a todos, y así solo los ve quien tiene acceso a Actividades (lo revisa la base).
import { error } from '@sveltejs/kit';
import { miniatura, contenido } from '#lib/server/drive.js';
import { tr } from '#lib/i18n/core.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, url, locals, request }) {
	if (!locals.user) error(401, tr(locals.lang, 'Entra para ver las fotos.'));
	let { data: m } = await locals.supabase.from('activity_media').select('kind, mime_type').eq('drive_file_id', params.id).maybeSingle();
	// los diseños que suben los bots para el programador (solo los ve quien maneja el programador)
	if (!m) {
		const { data: mime } = await locals.supabase.rpc('bot_subida_mime', { p_drive: params.id });
		if (mime) m = { kind: 'img', mime_type: mime };
	}
	if (!m) error(404, tr(locals.lang, 'No encontré ese archivo.'));
	const tam = Number(url.searchParams.get('tam') ?? 0);
	const priv = { 'cache-control': 'private, max-age=86400' };
	if (tam > 0) {
		const r = await miniatura(params.id, Math.min(2000, Math.max(120, tam)));
		if (!r) error(404, tr(locals.lang, 'Sin miniatura.'));
		return new Response(r.body, { headers: { 'content-type': r.headers.get('content-type') ?? 'image/jpeg', ...priv } });
	}
	// archivo completo; los videos se piden por tramos para poder adelantarlos
	const r = await contenido(params.id, request.headers.get('range'));
	/** @type {Record<string, string>} */
	const h = { 'content-type': m.mime_type, 'accept-ranges': 'bytes', ...priv };
	for (const k of ['content-length', 'content-range']) { const v = r.headers.get(k); if (v) h[k] = v; }
	return new Response(r.body, { status: r.status, headers: h });
}
