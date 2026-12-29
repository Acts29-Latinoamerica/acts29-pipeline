// Lo llama el reloj de Supabase (cada 5 minutos si hay algo con la hora cumplida, y una vez por día
// para revisar la conexión de Instagram). Sin sesión: se identifica con el mismo token del Sheet, que la base vuelve a comprobar.
import { error, json } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { SHEET_SYNC_TOKEN, RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO, META_APP_ID, META_APP_SECRET, YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET } from '$app/env/private';
import { correr } from '#lib/server/publicador.js';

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
	const base = /** @type {string} */ (PUBLIC_SUPABASE_URL);
	const db = createClient(base, /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY), { auth: { persistSession: false, autoRefreshToken: false } });
	try {
		const r = await correr(db, { token, base, app: url.origin, resend: { clave: RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO }, youtube: { clientId: YOUTUBE_CLIENT_ID, secreto: YOUTUBE_CLIENT_SECRET }, meta: { appId: META_APP_ID, secreto: META_APP_SECRET } });
		return json({ ok: true, ...r });
	} catch (e) {
		console.error('publicador', /** @type {Error} */ (e).message);
		return json({ ok: false }, { status: 500 });
	}
}
