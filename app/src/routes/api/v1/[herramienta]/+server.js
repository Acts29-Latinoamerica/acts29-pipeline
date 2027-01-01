// API para bots: POST /api/v1/{herramienta} con «Authorization: Bearer a29_…» y los argumentos en JSON.
// GET /api/v1/herramientas lista lo disponible.
import { json } from '@sveltejs/kit';
import { HERRAMIENTAS, llaveDe, llamar, problemaDeLlave } from '#lib/server/bots.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ params }) {
	if (params.herramienta !== 'herramientas') return json({ error: 'Usa POST para llamar una herramienta.' }, { status: 405 });
	return json({ herramientas: HERRAMIENTAS.map(({ name, nivel, description, inputSchema }) => ({ name, nivel, description, inputSchema })) });
}

/** @type {import('./$types').RequestHandler} */
export async function POST({ params, request, url }) {
	const llave = llaveDe(request);
	const p = await problemaDeLlave(llave);
	if (p) return json({ ok: false, error: p.error }, { status: p.estado });
	const args = await request.json().catch(() => ({}));
	const r = await llamar(llave, params.herramienta, args, url.origin);
	return r.ok ? json({ ok: true, datos: r.datos }) : json({ ok: false, error: r.error }, { status: r.estado });
}
