// Ruta vieja del reloj de los lunes. Desde el 2 dic 2026 la sincronización es automática
// (/api/sync), pero esta sigue andando por si algo la llama: hace una corrida completa.
import { json } from '@sveltejs/kit';
import { ejecutarSync } from '#lib/server/sync/motor.js';
import { autorizarReloj } from '#lib/server/sync/reloj.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request }) {
	const { supabase, token } = autorizarReloj(request);
	const r = await ejecutarSync(supabase, 'semanal', token);
	return json({ ok: !r.errores.length, ocupado: r.ocupado, errores: r.errores }, { status: r.errores.length ? 500 : 200 });
}
