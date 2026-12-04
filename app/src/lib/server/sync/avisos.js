// Avisos instantáneos del Sheet (por Google Drive) y de Notion (PRODUCT.md §11, 4 dic 2026).
// El aviso no trae datos que se usen: solo dice «algo cambió». La app lo anota en la cola de
// siempre (sync_aviso_externo) y la corrida trae los cambios con sus propias credenciales.
import { SHEET_SYNC_TOKEN } from '$app/env/private';
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';

/** Compara sin delatar por el tiempo cuántos caracteres coinciden. @param {string} a @param {string} b */
export function iguales(a, b) {
	let d = a.length ^ b.length;
	for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
	return d === 0;
}

/** @param {ArrayBuffer} buf */
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** HMAC-SHA256 en hexadecimal. @param {string} clave @param {string} texto */
export async function hmac(clave, texto) {
	const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto)));
}

/** La clave que Google devuelve en cada aviso: sale del token de la sincronización, sin guardarlo afuera. */
export const claveDrive = () => hmac(/** @type {string} */ (SHEET_SYNC_TOKEN), 'aviso-drive');

export function clienteSync() {
	return createClient(/** @type {string} */ (PUBLIC_SUPABASE_URL), /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY), {
		auth: { persistSession: false, autoRefreshToken: false }
	});
}

/** Anota el cambio externo y pide una corrida. @param {'sheet' | 'notion'} fuente */
export async function avisarCambio(fuente) {
	const { error } = await clienteSync().rpc('sync_aviso_externo', { p_fuente: fuente, p_token: SHEET_SYNC_TOKEN });
	if (error) throw new Error(error.message);
}
