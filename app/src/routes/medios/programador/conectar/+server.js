// Conectar una red de la red: manda al administrador al ingreso de Meta.
//   ?red=instagram (por defecto): ingreso unificado, con Instagram o Facebook.
//   ?red=facebook: ingreso con la cuenta de Facebook que administra la página.
// Una marca al azar en una cookie evita que otro sitio complete la conexión por nosotros.
import { error, redirect } from '@sveltejs/kit';
import { META_APP_ID, META_CONFIG_ID, META_CONFIG_FB_ID, META_APP_SECRET } from '$app/env/private';
import { linkIngreso } from '#lib/server/instagram.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ locals, url, cookies }) {
	const { error: e } = await locals.supabase.rpc('redes_estado');
	if (e) error(403, 'Solo un administrador conecta las redes.');
	const red = url.searchParams.get('red') === 'facebook' ? 'facebook' : 'instagram';
	const configId = red === 'facebook' ? META_CONFIG_FB_ID : META_CONFIG_ID;
	if (!META_APP_ID || !configId || !META_APP_SECRET) redirect(303, '/medios/programador?aviso=falta-app');
	const estado = crypto.randomUUID();
	cookies.set('ig_estado', `${red}:${estado}`, { path: '/medios/programador', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 900 });
	// solo se permite salir hacia el ingreso de Meta
	redirect(303, linkIngreso({ appId: META_APP_ID, configId, vuelta: `${url.origin}/medios/programador/conectar/vuelta`, estado }), { external: ['https://www.facebook.com'] });
}
