// API de Instagram con ingreso de Instagram (graph.instagram.com). Solo servidor.
// Publicar es en dos pasos: se crea un «contenedor» con la foto o el video (Instagram lo baja
// desde la dirección pública) y, cuando está listo, se publica.
const GRAPH = 'https://graph.instagram.com/v21.0';

/** Error de Instagram con su mensaje @param {Response} r @param {string} que */
async function revisar(r, que) {
	if (r.ok) return /** @type {any} */ (await r.json());
	let msg = `${r.status}`;
	try { const j = /** @type {any} */ (await r.json()); msg = j?.error?.error_user_msg || j?.error?.message || j?.error_message || msg; } catch { /* sin cuerpo */ }
	throw new Error(`Instagram (${que}): ${msg}`);
}

/** @param {string} ruta @param {Record<string, string>} datos @param {string} token @param {typeof fetch} f */
async function post(ruta, datos, token, f) {
	const r = await f(`${GRAPH}/${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...datos, access_token: token }) });
	return revisar(r, ruta.split('/').pop() ?? ruta);
}
/** @param {string} ruta @param {Record<string, string>} params @param {string} token @param {typeof fetch} f */
async function get(ruta, params, token, f) {
	const r = await f(`${GRAPH}/${ruta}?${new URLSearchParams({ ...params, access_token: token })}`);
	return revisar(r, ruta.split('/').pop() ?? ruta);
}

// ---------- ingreso (conectar la cuenta) ----------

export const ALCANCE = 'instagram_business_basic,instagram_business_content_publish';

/** Dirección a la que se manda al administrador para conectar @param {{ appId: string, vuelta: string, estado: string }} o */
export const linkIngreso = ({ appId, vuelta, estado }) =>
	`https://www.instagram.com/oauth/authorize?${new URLSearchParams({ enable_fb_login: '0', force_authentication: '1', client_id: appId, redirect_uri: vuelta, response_type: 'code', scope: ALCANCE, state: estado })}`;

/**
 * Cambia el código de la vuelta por una llave de 60 días y los datos de la cuenta.
 * @param {{ appId: string, secreto: string, vuelta: string, codigo: string }} o @param {typeof fetch} [f]
 */
export async function canjear({ appId, secreto, vuelta, codigo }, f = fetch) {
	const r1 = await f('https://api.instagram.com/oauth/access_token', { method: 'POST', body: new URLSearchParams({ client_id: appId, client_secret: secreto, grant_type: 'authorization_code', redirect_uri: vuelta, code: codigo }) });
	const corto = await revisar(r1, 'ingreso');
	const c = corto?.data?.[0] ?? corto;
	const r2 = await f(`https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: secreto, access_token: c.access_token })}`);
	const largo = await revisar(r2, 'llave de 60 días');
	const yo = await get('me', { fields: 'user_id,username,account_type' }, largo.access_token, f);
	return { token: /** @type {string} */ (largo.access_token), vence: new Date(Date.now() + Number(largo.expires_in ?? 5184000) * 1000).toISOString(), cuenta: String(yo.user_id ?? c.user_id), usuario: String(yo.username ?? '') };
}

/** Renueva la llave (vale si tiene más de 24 horas y no venció) @param {string} token @param {typeof fetch} [f] */
export async function renovar(token, f = fetch) {
	const r = await f(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token })}`);
	const j = await revisar(r, 'renovar la llave');
	return { token: /** @type {string} */ (j.access_token), vence: new Date(Date.now() + Number(j.expires_in ?? 5184000) * 1000).toISOString() };
}

// ---------- publicar ----------

/** @typedef {{ url: string, tipo: 'img' | 'video' }} Archivo */

/**
 * Crea el contenedor de un archivo suelto (post, reel, historia o parte de un carrusel).
 * @param {{ cuenta: string, token: string, tipo: string, archivo: Archivo, texto?: string, enCarrusel?: boolean }} o @param {typeof fetch} [f]
 */
export async function contenedor({ cuenta, token, tipo, archivo, texto, enCarrusel }, f = fetch) {
	/** @type {Record<string, string>} */
	const d = {};
	if (archivo.tipo === 'img') d.image_url = archivo.url; else d.video_url = archivo.url;
	if (enCarrusel) { d.is_carousel_item = 'true'; if (archivo.tipo === 'video') d.media_type = 'VIDEO'; }
	else if (tipo === 'reel') d.media_type = 'REELS';
	else if (tipo === 'historia') d.media_type = 'STORIES';
	if (texto && !enCarrusel && tipo !== 'historia') d.caption = texto;
	const j = await post(`${cuenta}/media`, d, token, f);
	return /** @type {string} */ (j.id);
}

/** Contenedor del carrusel con sus partes ya listas @param {{ cuenta: string, token: string, hijos: string[], texto: string }} o @param {typeof fetch} [f] */
export async function contenedorCarrusel({ cuenta, token, hijos, texto }, f = fetch) {
	const j = await post(`${cuenta}/media`, { media_type: 'CAROUSEL', children: hijos.join(','), ...(texto ? { caption: texto } : {}) }, token, f);
	return /** @type {string} */ (j.id);
}

/** Estado del contenedor: FINISHED, IN_PROGRESS, ERROR, EXPIRED o PUBLISHED @param {string} id @param {string} token @param {typeof fetch} [f] */
export async function estado(id, token, f = fetch) {
	const j = await get(id, { fields: 'status_code,status' }, token, f);
	return { codigo: /** @type {string} */ (j.status_code), detalle: /** @type {string} */ (j.status ?? '') };
}

/** Publica un contenedor listo y devuelve el id y el enlace @param {{ cuenta: string, token: string, id: string }} o @param {typeof fetch} [f] */
export async function publicar({ cuenta, token, id }, f = fetch) {
	const j = await post(`${cuenta}/media_publish`, { creation_id: id }, token, f);
	let enlace = null;
	try { enlace = (await get(j.id, { fields: 'permalink' }, token, f)).permalink ?? null; } catch { /* el enlace es opcional */ }
	return { media: /** @type {string} */ (j.id), enlace };
}
