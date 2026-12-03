// Fotos y videos de las actividades para el link público (§9d-bis). La base confirma que el
// link está activo y que el archivo es de una actividad; el Drive sigue cerrado.
import { error } from '@sveltejs/kit';
import { miniatura, contenido } from '#lib/server/drive.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params, url, locals, request }) {
	const { data: m } = await locals.supabase.rpc('publico_medio', { p_token: params.token, p_drive: params.id });
	if (!m) error(404, 'No encontré ese archivo.');
	const cache = { 'cache-control': 'private, max-age=86400', 'x-robots-tag': 'noindex' };
	const tam = Number(url.searchParams.get('tam') ?? 0);
	if (tam > 0) {
		const r = await miniatura(params.id, Math.min(2000, Math.max(120, tam)));
		if (!r) error(404, 'Sin miniatura.');
		return new Response(r.body, { headers: { 'content-type': r.headers.get('content-type') ?? 'image/jpeg', ...cache } });
	}
	const r = await contenido(params.id, request.headers.get('range'));
	/** @type {Record<string, string>} */
	const h = { 'content-type': m.mime_type, 'accept-ranges': 'bytes', ...cache };
	for (const k of ['content-length', 'content-range']) { const v = r.headers.get(k); if (v) h[k] = v; }
	return new Response(r.body, { status: r.status, headers: h });
}
