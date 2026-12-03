// Para las rutas que llama Supabase sin sesión (los relojes y los avisos de cambio):
// comprueba el token SHEET_SYNC_TOKEN y arma un cliente de Supabase sin usuario.
import { error } from '@sveltejs/kit';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { SHEET_SYNC_TOKEN } from '$app/env/private';

/** Compara sin delatar por el tiempo cuántos caracteres coinciden. @param {string} a @param {string} b */
function iguales(a, b) {
	let d = a.length ^ b.length;
	for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
	return d === 0;
}

/** @param {Request} request */
export function autorizarReloj(request) {
	const token = SHEET_SYNC_TOKEN;
	if (!token || !iguales(request.headers.get('authorization') ?? '', `Bearer ${token}`)) error(401, 'No autorizado');
	const supabase = createClient(/** @type {string} */ (PUBLIC_SUPABASE_URL), /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY), {
		auth: { persistSession: false, autoRefreshToken: false }
	});
	return { supabase, token };
}
