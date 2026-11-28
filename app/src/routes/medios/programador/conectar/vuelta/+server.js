// Vuelta del ingreso de Meta: cambia el código por la llave y la guarda en la tabla privada
// (la base comprueba que quien vuelve es administrador). La llave nunca llega al navegador.
// Sirve para Instagram y para la página de Facebook: la red viaja en la cookie de la marca de seguridad.
// Si algo falla, la pantalla muestra el motivo que dio Meta (sin la llave ni el código).
import { redirect } from '@sveltejs/kit';
import { META_APP_ID, META_APP_SECRET, YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET } from '$app/env/private';
import { canjear as canjearYoutube } from '#lib/server/youtube.js';
import { canjear } from '#lib/server/instagram.js';
import { canjearPagina } from '#lib/server/facebook.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ locals, url, cookies }) {
	/** @param {string} aviso @param {string} [detalle] @returns {never} */
	const volver = (aviso, detalle) => {
		const q = new URLSearchParams({ aviso });
		if (detalle) q.set('detalle', detalle.replace(/[A-Za-z0-9_-]{40,}/g, '…').slice(0, 240));
		redirect(303, `/medios/programador?${q}`);
	};
	const [red, esperado] = (cookies.get('ig_estado') ?? '').split(':');
	cookies.delete('ig_estado', { path: '/medios/programador' });
	if (url.searchParams.get('error')) volver('cancelado', url.searchParams.get('error_description') ?? url.searchParams.get('error_reason') ?? url.searchParams.get('error') ?? '');
	const codigo = url.searchParams.get('code') ?? '';
	if (!codigo) volver('vencido', 'Meta no devolvió el código de ingreso.');
	if (!esperado) volver('vencido', 'No se encontró la marca de seguridad de la conexión (cookie). Vuelve a tocar «Conectar» desde esta misma ventana.');
	if (url.searchParams.get('state') !== esperado) volver('vencido', 'La marca de seguridad no coincide. Vuelve a tocar «Conectar».');
	if (red === 'youtube') {
		if (!YOUTUBE_CLIENT_ID || !YOUTUBE_CLIENT_SECRET) volver('falta-google');
		/** @type {Awaited<ReturnType<typeof canjearYoutube>>} */
		let y;
		try {
			y = await canjearYoutube({ clientId: /** @type {string} */ (YOUTUBE_CLIENT_ID), secreto: /** @type {string} */ (YOUTUBE_CLIENT_SECRET), vuelta: `${url.origin}/medios/programador/conectar/vuelta`, codigo });
		} catch (e) {
			console.error('youtube: no se pudo conectar', /** @type {Error} */ (e).message);
			volver('fallo', /** @type {Error} */ (e).message);
		}
		const { error: ey } = await locals.supabase.rpc('redes_guardar', { p_red: 'youtube', p_cuenta: y.cuenta, p_usuario: y.usuario, p_token: y.token, p_vence: y.vence });
		if (ey) volver('fallo', `No se pudo guardar la conexión: ${ey.message}`);
		volver('conectado-yt');
	}
	if (!META_APP_ID || !META_APP_SECRET) volver('falta-app');
	const datos = { appId: /** @type {string} */ (META_APP_ID), secreto: /** @type {string} */ (META_APP_SECRET), vuelta: `${url.origin}/medios/programador/conectar/vuelta`, codigo };
	/** @type {{ token: string, vence: string | null, cuenta: string, usuario: string }} */
	let c;
	try {
		c = red === 'facebook' ? await canjearPagina(datos) : await canjear({ ...datos, preferida: 'acts29.latinoamerica' });
	} catch (e) {
		console.error(`${red}: no se pudo conectar`, /** @type {Error} */ (e).message);
		volver('fallo', /** @type {Error} */ (e).message);
	}
	const { error } = await locals.supabase.rpc('redes_guardar', { p_red: red === 'facebook' ? 'facebook' : 'instagram', p_cuenta: c.cuenta, p_usuario: c.usuario, p_token: c.token, p_vence: c.vence });
	if (error) volver('fallo', `No se pudo guardar la conexión: ${error.message}`);
	volver(red === 'facebook' ? 'conectado-fb' : 'conectado');
}
