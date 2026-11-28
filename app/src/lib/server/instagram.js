// API de Instagram con inicio de sesión unificado (graph.facebook.com). Solo servidor.
// Al conectar, Meta entrega una llave «de usuario del sistema» del portfolio de Acts 29 que no vence.
// Publicar es en dos pasos: se crea un «contenedor» con la foto o el video (Instagram lo baja
// desde la dirección pública) y, cuando está listo, se publica.
const GRAPH = 'https://graph.facebook.com/v27.0';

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

/** Dirección del ingreso (Instagram o Facebook, a elección) @param {{ appId: string, configId: string, vuelta: string, estado: string }} o */
export const linkIngreso = ({ appId, configId, vuelta, estado }) =>
	`https://www.facebook.com/v27.0/dialog/oauth?${new URLSearchParams({ client_id: appId, config_id: configId, redirect_uri: vuelta, response_type: 'code', override_default_response_type: 'true', prompt: 'login', state: estado })}`;

/**
 * Cambia el código de la vuelta por la llave (no vence) y busca la cuenta de Instagram compartida.
 * Si se compartió más de una, se queda con `preferida` (por nombre de usuario) o con la primera.
 * @param {{ appId: string, secreto: string, vuelta: string, codigo: string, preferida?: string }} o @param {typeof fetch} [f]
 */
export async function canjear({ appId, secreto, vuelta, codigo, preferida }, f = fetch) {
	const r = await f(`${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: appId, client_secret: secreto, redirect_uri: vuelta, code: codigo })}`);
	const j = await revisar(r, 'ingreso');
	const token = /** @type {string} */ (j.access_token);
	const cuentas = /** @type {{ id: string, username: string }[]} */ ((await get('me/assigned_instagram_accounts', { fields: 'id,username' }, token, f)).data ?? []);
	if (!cuentas.length) throw new Error('Instagram (ingreso): no se compartió ninguna cuenta de Instagram.');
	const c = cuentas.find((x) => x.username === preferida) ?? cuentas[0];
	return { token, vence: j.expires_in ? new Date(Date.now() + Number(j.expires_in) * 1000).toISOString() : null, cuenta: String(c.id), usuario: String(c.username ?? '') };
}

/** Renovar no hace falta con esta llave; queda por si Meta algún día la entrega con vencimiento @param {string} token */
export async function renovar(token) {
	return { token, vence: /** @type {string | null} */ (null) };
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
