// Vuelta del ingreso de Instagram: cambia el código por la llave de 60 días y la guarda en la
// tabla privada (la base comprueba que quien vuelve es administrador). La llave nunca llega al navegador.
import { redirect } from '@sveltejs/kit';
import { INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET } from '$app/env/private';
import { canjear } from '#lib/server/instagram.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ locals, url, cookies }) {
	/** @param {string} aviso @returns {never} */
	const volver = (aviso) => redirect(303, `/medios/programador?aviso=${aviso}`);
	const esperado = cookies.get('ig_estado');
	cookies.delete('ig_estado', { path: '/medios/programador' });
	if (url.searchParams.get('error')) volver('cancelado');
	const codigo = (url.searchParams.get('code') ?? '').replace(/#_$/, '');
	if (!codigo || !esperado || url.searchParams.get('state') !== esperado) volver('vencido');
	if (!INSTAGRAM_APP_ID || !INSTAGRAM_APP_SECRET) volver('falta-app');
	/** @type {Awaited<ReturnType<typeof canjear>>} */
	let c;
	try {
		c = await canjear({ appId: /** @type {string} */ (INSTAGRAM_APP_ID), secreto: /** @type {string} */ (INSTAGRAM_APP_SECRET), vuelta: `${url.origin}/medios/programador/conectar/vuelta`, codigo });
	} catch (e) {
		console.error('instagram: no se pudo conectar', /** @type {Error} */ (e).message);
		volver('fallo');
	}
	const { error } = await locals.supabase.rpc('redes_guardar', { p_red: 'instagram', p_cuenta: c.cuenta, p_usuario: c.usuario, p_token: c.token, p_vence: c.vence });
	volver(error ? 'fallo' : 'conectado');
}
