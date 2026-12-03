// Lo llama Supabase (pg_net) cuando hay cambios para mandar al Sheet y a Notion:
//   · enseguida después de un cambio en la app (motivo «cambio»),
//   · cada minuto si quedó algo pendiente (motivo «reloj»),
//   · cada hora, para traer lo editado a mano en el Sheet y Notion (motivo «hora»).
// No hay sesión: se identifica con el token SHEET_SYNC_TOKEN, que también vive en Vault
// y la base vuelve a comprobar. La respuesta solo trae conteos, nunca datos de personas.
import { json } from '@sveltejs/kit';
import { ejecutarSync } from '#lib/server/sync/motor.js';
import { autorizarReloj } from '#lib/server/sync/reloj.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request }) {
	const { supabase, token } = autorizarReloj(request);
	const cuerpo = await request.json().catch(() => ({}));
	const origen = cuerpo?.motivo === 'hora' ? 'hora' : 'auto';
	const r = await ejecutarSync(supabase, origen, token);
	const ok = !r.errores.length;
	return json({ ok, ocupado: r.ocupado, errores: r.errores, repetir: r.repetir, destinos: Object.fromEntries(Object.entries(r.destinos).map(([k, v]) => [k, v.ok])) }, { status: ok ? 200 : 500 });
}
