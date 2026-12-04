// Avisos de Notion (webhook de la integración «Pipeline A29») cuando alguien edita una ficha.
//   1. Al crear la suscripción en Notion, Notion manda una sola vez { verification_token }:
//      se guarda en la base (privado) y se pega en Notion para verificar la suscripción.
//   2. Después, cada aviso llega firmado (X-Notion-Signature = HMAC-SHA256 del cuerpo con esa
//      clave). Si la firma está bien, se pide una sincronización (sin usar los datos del aviso).
import { error } from '@sveltejs/kit';
import { SHEET_SYNC_TOKEN } from '$app/env/private';
import { iguales, hmac, avisarCambio, clienteSync } from '#lib/server/sync/avisos.js';

/** @param {string | null} [nueva] */
async function clave(nueva = null) {
	const { data, error: e } = await clienteSync().rpc('sync_secreto', { p_fuente: 'notion', p_token: SHEET_SYNC_TOKEN, p_secreto: nueva });
	if (e) throw new Error(e.message);
	return /** @type {string | null} */ (data);
}

/** @type {import('./$types').RequestHandler} */
export async function POST({ request }) {
	const crudo = await request.text();
	/** @type {any} */ let cuerpo = {};
	try { cuerpo = JSON.parse(crudo); } catch { error(400, 'JSON inválido'); }

	// paso 1: la clave de verificación (llega sin firma, una sola vez)
	if (typeof cuerpo?.verification_token === 'string') {
		await clave(cuerpo.verification_token);
		return new Response(null, { status: 200 });
	}

	// paso 2: un aviso firmado
	const guardada = await clave();
	if (!guardada) error(401, 'Falta verificar la suscripción');
	const firma = request.headers.get('x-notion-signature') ?? '';
	if (!iguales(firma, `sha256=${await hmac(guardada, crudo)}`)) error(401, 'Firma inválida');
	if (/^(page|data_source|database)\./.test(String(cuerpo?.type ?? ''))) {
		await avisarCambio('notion').catch((e) => console.error('aviso de Notion:', e.message));
	}
	return new Response(null, { status: 200 });
}
