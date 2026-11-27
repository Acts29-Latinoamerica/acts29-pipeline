// Lo llama el reloj semanal de Supabase (pg_cron, lunes 6:00 de Uruguay).
// No hay sesión: se identifica con el token SHEET_SYNC_TOKEN, que también vive en
// Vault y la base vuelve a comprobar. La respuesta solo trae conteos, sin datos de personas.
import { error, json } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { SHEET_SYNC_TOKEN } from '$app/env/private';
import { contexto } from '#lib/server/sheet/conexion.js';
import { sincronizar } from '#lib/server/sheet/sync.js';

/** Compara sin delatar por el tiempo cuántos caracteres coinciden. @param {string} a @param {string} b */
function iguales(a, b) {
	let d = a.length ^ b.length;
	for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
	return d === 0;
}

/** @type {import('./$types').RequestHandler} */
export async function POST({ request }) {
	const token = SHEET_SYNC_TOKEN;
	if (!token || !iguales(request.headers.get('authorization') ?? '', `Bearer ${token}`)) error(401, 'No autorizado');
	const supabase = createClient(/** @type {string} */ (PUBLIC_SUPABASE_URL), /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY), {
		auth: { persistSession: false, autoRefreshToken: false }
	});
	try {
		return json({ ok: true, resumen: await sincronizar(contexto(supabase, token), 'semanal') });
	} catch (e) {
		return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
	}
}
