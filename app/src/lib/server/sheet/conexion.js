import { GOOGLE_SERVICE_ACCOUNT_KEY, PIPELINE_SHEET_ID, NOTION_TOKEN, NOTION_DATA_SOURCE_ID } from '$app/env/private';
import { crearSheets } from './google.js';
import { crearNotion } from '../notion/api.js';
import { sincronizar } from './sync.js';
import { sincronizarNotion } from '../notion/sync.js';

/** Email del robot (para compartirle el Sheet), o null si todavía no se cargó la llave. */
export function robot() {
	if (!GOOGLE_SERVICE_ACCOUNT_KEY) return null;
	try { return /** @type {string} */ (JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY).client_email) ?? null; } catch { return null; }
}
export const notionConectado = () => !!NOTION_TOKEN;

/** @param {import('@supabase/supabase-js').SupabaseClient} supabase */
const rpcDe = (supabase) => /** @type {(fn: string, args: Record<string, unknown>) => Promise<any>} */ (async (fn, args) => {
	const { data, error } = await supabase.rpc(fn, args);
	if (error) throw new Error(error.message);
	return data;
});

/**
 * Contexto para sync.js: la base (con los permisos de quien llama) y el Sheet.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string | null} [token] solo el reloj semanal
 * @returns {import('./sync.js').Ctx}
 */
export function contexto(supabase, token = null) {
	if (!GOOGLE_SERVICE_ACCOUNT_KEY) throw new Error('Todavía no está conectada la cuenta de servicio de Google (falta GOOGLE_SERVICE_ACCOUNT_KEY en Cloudflare).');
	return { token, rpc: rpcDe(supabase), sheets: crearSheets({ llave: GOOGLE_SERVICE_ACCOUNT_KEY, sheetId: /** @type {string} */ (PIPELINE_SHEET_ID) }) };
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

/**
 * Sincroniza todo: primero el Sheet (manda en etapa y datos básicos) y después Notion.
 * Si una falla, la otra igual corre; los errores se devuelven juntos.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase @param {'boton'|'semanal'} origen @param {string | null} [token]
 */
export async function sincronizarTodo(supabase, origen, token = null) {
	const hoy = new Date().toISOString().slice(0, 10);
	/** @type {{ sheet?: any, notion?: any, errores: string[] }} */
	const r = { errores: [] };
	try { r.sheet = await sincronizar(contexto(supabase, token), origen, hoy); } catch (e) { r.errores.push(`Sheet: ${e instanceof Error ? e.message : e}`); }
	if (notionConectado()) {
		try { r.notion = await sincronizarNotion(contextoNotion(supabase, token), origen); } catch (e) { r.errores.push(`Notion: ${e instanceof Error ? e.message : e}`); }
	}
	return r;
}
