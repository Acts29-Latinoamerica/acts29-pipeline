// Enlace de subida de un solo uso para los diseños de los bots (lo da subir_diseno).
// PUT con la imagen en el cuerpo: curl -X PUT -H "Content-Type: application/octet-stream" --data-binary @lamina1.png ".../api/v1/subida/<token>?nombre=lamina1.png"
// No lleva la llave del bot: el token sirve una sola vez, vence a los 30 minutos y la base sabe de qué bot es.
import { json } from '@sveltejs/kit';
import { guardarDiseno, leerHasta, MAX_DISENO } from '#lib/server/disenos.js';

/** @type {import('./$types').RequestHandler} */
export async function PUT({ params, request, url }) {
	if (!/^[0-9a-f]{48}$/.test(params.token)) return json({ ok: false, error: 'Enlace de subida inválido.' }, { status: 404 });
	if (Number(request.headers.get('content-length') ?? 0) > MAX_DISENO) return json({ ok: false, error: 'El archivo pesa más de 25 MB.' }, { status: 413 });
	try {
		const bytes = await leerHasta(request.body);
		const datos = await guardarDiseno({ subida: params.token, bytes, nombre: url.searchParams.get('nombre') ?? '' });
		return json({ ok: true, datos });
	} catch (e) {
		return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
	}
}

/** También acepta POST, para los programas que no mandan PUT. @type {import('./$types').RequestHandler} */
export const POST = PUT;

/** @type {import('./$types').RequestHandler} */
export function GET() {
	return json({ ok: false, error: 'Manda la imagen con PUT: curl -X PUT -H "Content-Type: application/octet-stream" --data-binary @archivo.png "<este enlace>?nombre=archivo.png"' }, { status: 405 });
}
