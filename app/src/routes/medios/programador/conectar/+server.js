// Conectar el Instagram de la red: manda al administrador al ingreso de Instagram.
// Una marca al azar en una cookie evita que otro sitio complete la conexión por nosotros.
import { error, redirect } from '@sveltejs/kit';
import { INSTAGRAM_APP_ID } from '$app/env/private';
import { linkIngreso } from '#lib/server/instagram.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ locals, url, cookies }) {
	const { error: e } = await locals.supabase.rpc('redes_estado');
	if (e) error(403, 'Solo un administrador conecta las redes.');
	if (!INSTAGRAM_APP_ID) redirect(303, '/medios/programador?aviso=falta-app');
	const estado = crypto.randomUUID();
	cookies.set('ig_estado', estado, { path: '/medios/programador', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 900 });
	redirect(303, linkIngreso({ appId: INSTAGRAM_APP_ID, vuelta: `${url.origin}/medios/programador/conectar/vuelta`, estado }));
}
