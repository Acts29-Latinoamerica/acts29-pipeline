import { GOOGLE_SERVICE_ACCOUNT_KEY, PIPELINE_SHEET_ID } from '$app/env/private';
import { crearSheets } from './google.js';

/** Email del robot (para compartirle el Sheet), o null si todavía no se cargó la llave. */
export function robot() {
	if (!GOOGLE_SERVICE_ACCOUNT_KEY) return null;
	try { return /** @type {string} */ (JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY).client_email) ?? null; } catch { return null; }
}

/**
 * Contexto para sync.js: la base (con los permisos de quien llama) y el Sheet.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string | null} [token] solo el reloj semanal
 * @returns {import('./sync.js').Ctx}
 */
export function contexto(supabase, token = null) {
	if (!GOOGLE_SERVICE_ACCOUNT_KEY) throw new Error('Todavía no está conectada la cuenta de servicio de Google (falta GOOGLE_SERVICE_ACCOUNT_KEY en Cloudflare).');
	return {
		token,
		sheets: crearSheets({ llave: GOOGLE_SERVICE_ACCOUNT_KEY, sheetId: /** @type {string} */ (PIPELINE_SHEET_ID) }),
		rpc: async (fn, args) => {
			const { data, error } = await supabase.rpc(fn, args);
			if (error) throw new Error(error.message);
			return data;
		}
	};
}
