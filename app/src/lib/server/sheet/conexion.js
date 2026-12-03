import { GOOGLE_SERVICE_ACCOUNT_KEY, PIPELINE_SHEET_ID, NOTION_TOKEN, NOTION_DATA_SOURCE_ID } from '$app/env/private';
import { crearSheets } from './google.js';
import { crearNotion } from '../notion/api.js';

/** Email del robot (para compartirle el Sheet), o null si todavía no se cargó la llave. */
export function robot() {
	if (!GOOGLE_SERVICE_ACCOUNT_KEY) return null;
	try { return /** @type {string} */ (JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY).client_email) ?? null; } catch { return null; }
}
export const sheetConectado = () => !!GOOGLE_SERVICE_ACCOUNT_KEY;
export const notionConectado = () => !!NOTION_TOKEN;

/** @param {import('@supabase/supabase-js').SupabaseClient} supabase */
export const rpcDe = (supabase) => /** @type {(fn: string, args: Record<string, unknown>) => Promise<any>} */ (async (fn, args) => {
	const { data, error } = await supabase.rpc(fn, args);
	if (error) throw new Error(error.message);
	return data;
});

/**
 * Contexto para sync.js: la base (con los permisos de quien llama) y el Sheet.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string | null} [token] solo los relojes
 * @returns {import('./sync.js').Ctx}
 */
export function contexto(supabase, token = null) {
	if (!GOOGLE_SERVICE_ACCOUNT_KEY) throw new Error('Todavía no está conectada la cuenta de servicio de Google (falta GOOGLE_SERVICE_ACCOUNT_KEY en Cloudflare).');
	return { token, rpc: rpcDe(supabase), filasSolas: true, sheets: crearSheets({ llave: GOOGLE_SERVICE_ACCOUNT_KEY, sheetId: /** @type {string} */ (PIPELINE_SHEET_ID) }) };
}

/**
 * Contexto para la sincronización con Notion.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase @param {string | null} [token]
 * @returns {import('../notion/sync.js').CtxN}
 */
export function contextoNotion(supabase, token = null) {
	if (!NOTION_TOKEN) throw new Error('Todavía no está conectada la app con Notion (falta NOTION_TOKEN en Cloudflare).');
	return { token, rpc: rpcDe(supabase), notion: crearNotion({ token: NOTION_TOKEN, dataSourceId: /** @type {string} */ (NOTION_DATA_SOURCE_ID) }) };
}
