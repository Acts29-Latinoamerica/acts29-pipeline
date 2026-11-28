// Lo llama el reloj diario de Supabase (pg_cron, 7:00 de Uruguay): manda los recordatorios a los
// plantadores (si el interruptor está prendido) y, los lunes, el reporte «Trabados y vencidos» al
// equipo. Sin sesión: se identifica con el mismo token del Sheet, que la base vuelve a comprobar.
import { error, json } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { SHEET_SYNC_TOKEN, RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO } from '$app/env/private';
import { correr } from '#lib/server/recordatorios.js';

/** @param {string} a @param {string} b */
function iguales(a, b) {
	let d = a.length ^ b.length;
	for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
	return d === 0;
}

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, url }) {
	const token = SHEET_SYNC_TOKEN;
	if (!token || !iguales(request.headers.get('authorization') ?? '', `Bearer ${token}`)) error(401, 'No autorizado');
	const db = createClient(/** @type {string} */ (PUBLIC_SUPABASE_URL), /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY), { auth: { persistSession: false, autoRefreshToken: false } });
	const r = await correr(db, { token, clave: RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, app: url.origin });
	// solo conteos: sin nombres ni emails en la respuesta
	return json({ ok: !r.errores.length, hoy: r.hoy, activos: r.activos, recordatorios: r.recordatorios, enviados: r.enviados, reporte: r.reporte, errores: r.errores.length }, { status: r.errores.length ? 500 : 200 });
}
