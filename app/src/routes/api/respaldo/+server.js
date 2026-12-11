// La llama el reloj de Supabase cada día (copia-de-seguridad-diaria): copia de la base al Drive.
import { json } from '@sveltejs/kit';
import { autorizarReloj } from '#lib/server/sync/reloj.js';
import { hacerRespaldo } from '#lib/server/respaldo.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request }) {
	const { supabase, token } = autorizarReloj(request);
	const r = await hacerRespaldo({ supabase, token, origen: 'reloj' });
	return json(r, { status: r.ok ? 200 : 500 });
}
