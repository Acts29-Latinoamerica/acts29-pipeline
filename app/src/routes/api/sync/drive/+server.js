// Avisos de Google Drive cuando alguien edita el Pipeline Dashboard (Sheet).
//   · Google llama acá con los encabezados X-Goog-*: se comprueba la clave del canal y se pide
//     una sincronización (sin leer nada del aviso).
//   · El reloj de la base (cada 12 h) llama con Authorization y { accion: 'renovar' } para
//     volver a suscribirse, porque Google vence la suscripción a las 24 h.
import { json, error } from '@sveltejs/kit';
import { SHEET_SYNC_TOKEN, PIPELINE_SHEET_ID } from '$app/env/private';
import { vigilarArchivo, driveConfigurado } from '#lib/server/drive.js';
import { iguales, claveDrive, avisarCambio } from '#lib/server/sync/avisos.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, url }) {
	const canal = request.headers.get('x-goog-channel-id');
	if (canal) {
		if (!iguales(request.headers.get('x-goog-channel-token') ?? '', await claveDrive())) error(401, 'No autorizado');
		const estado = request.headers.get('x-goog-resource-state');
		// «sync» es el saludo inicial al suscribirse; «update» y «change» son ediciones
		if (estado === 'update' || estado === 'change') await avisarCambio('sheet').catch((e) => console.error('aviso del Sheet:', e.message));
		return new Response(null, { status: 200 });
	}

	// renovar la suscripción (lo llama el reloj de la base con el token de la sincronización)
	if (!SHEET_SYNC_TOKEN || !iguales(request.headers.get('authorization') ?? '', `Bearer ${SHEET_SYNC_TOKEN}`)) error(401, 'No autorizado');
	if (!PIPELINE_SHEET_ID || !driveConfigurado()) return json({ ok: false, error: 'Falta el Sheet o la cuenta de servicio.' }, { status: 400 });
	try {
		const r = await vigilarArchivo(PIPELINE_SHEET_ID, `${url.origin}/api/sync/drive`, await claveDrive());
		return json({ ok: true, vence: r.vence });
	} catch (e) {
		return json({ ok: false, error: /** @type {Error} */ (e).message }, { status: 502 });
	}
}
