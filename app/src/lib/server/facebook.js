// Página de Facebook de la red (graph.facebook.com). Solo servidor.
// Se conecta con la cuenta de Facebook que administra la página; de ahí sale la llave de la
// página, que no vence mientras esa persona siga siendo administradora.
// A diferencia de Instagram, en Facebook cada publicación sale en un solo paso.
const GRAPH = 'https://graph.facebook.com/v27.0';

/** @param {Response} r @param {string} que */
async function revisar(r, que) {
	if (r.ok) return /** @type {any} */ (await r.json());
	let msg = `${r.status}`;
	try { const j = /** @type {any} */ (await r.json()); msg = j?.error?.error_user_msg || j?.error?.message || msg; } catch { /* sin cuerpo */ }
	throw new Error(`Facebook (${que}): ${msg}`);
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

/**
 * Cambia el código por la llave de la página. Si la persona administra varias páginas, elige la
 * que coincide con `preferida` (por nombre) o la primera donde puede publicar.
 * @param {{ appId: string, secreto: string, vuelta: string, codigo: string, preferida?: RegExp }} o @param {typeof fetch} [f]
 */
export async function canjearPagina({ appId, secreto, vuelta, codigo, preferida = /acts\s*29/i }, f = fetch) {
	const corto = await revisar(await f(`${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: appId, client_secret: secreto, redirect_uri: vuelta, code: codigo })}`), 'ingreso');
	// llave de usuario larga: las llaves de página que salen de ella no vencen
	const largo = await revisar(await f(`${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: appId, client_secret: secreto, fb_exchange_token: corto.access_token })}`), 'llave larga');
	const paginas = /** @type {{ id: string, name: string, access_token: string, tasks?: string[] }[]} */ ((await get('me/accounts', { fields: 'id,name,access_token,tasks', limit: '100' }, largo.access_token, f)).data ?? []);
	const aptas = paginas.filter((p) => !p.tasks || p.tasks.includes('CREATE_CONTENT') || p.tasks.includes('MANAGE'));
	if (!aptas.length) throw new Error('Facebook (ingreso): esa cuenta no administra ninguna página donde pueda publicar.');
	const p = aptas.find((x) => preferida.test(x.name)) ?? aptas[0];
	return { token: p.access_token, vence: /** @type {string | null} */ (null), cuenta: p.id, usuario: p.name };
}

/** Enlace público de una publicación @param {string} id @param {string} token @param {typeof fetch} f */
async function enlace(id, token, f) {
	try {
		const j = await get(id, { fields: 'permalink_url' }, token, f);
		const u = /** @type {string} */ (j.permalink_url ?? '');
		return u ? (u.startsWith('http') ? u : `https://www.facebook.com${u}`) : null;
	} catch { return null; }
}

/**
 * Publica en la página. Devuelve el id y el enlace.
 * @param {{ pagina: string, token: string, tipo: string, texto: string, archivos: { url: string, tipo: 'img' | 'video' }[] }} o @param {typeof fetch} [f]
 */
export async function publicar({ pagina, token, tipo, texto, archivos }, f = fetch) {
	const fotos = archivos.filter((a) => a.tipo === 'img'), videos = archivos.filter((a) => a.tipo === 'video');
	if (tipo === 'historia') {
		if (videos.length) throw new Error('Facebook: las historias con video todavía no se pueden publicar desde la app; usa una foto.');
		const foto = await post(`${pagina}/photos`, { url: fotos[0].url, published: 'false' }, token, f);
		const h = await post(`${pagina}/photo_stories`, { photo_id: foto.id }, token, f);
		return { media: String(h.post_id ?? h.id ?? foto.id), enlace: null };
	}
	if (videos.length && !fotos.length && videos.length === 1) {
		// reel o post con un video: se publica como video de la página
		const v = await post(`${pagina}/videos`, { file_url: videos[0].url, ...(texto ? { description: texto } : {}) }, token, f);
		return { media: String(v.id), enlace: await enlace(v.id, token, f) };
	}
	if (videos.length) throw new Error('Facebook: una publicación con varias fotos no puede llevar videos.');
	if (fotos.length === 1) {
		const r = await post(`${pagina}/photos`, { url: fotos[0].url, ...(texto ? { message: texto } : {}), published: 'true' }, token, f);
		const id = String(r.post_id ?? r.id);
		return { media: id, enlace: await enlace(id, token, f) };
	}
	// varias fotos: se suben sin publicar y se juntan en una publicación
	/** @type {Record<string, string>} */
	const datos = texto ? { message: texto } : {};
	for (const [i, a] of fotos.slice(0, 10).entries()) {
		const ft = await post(`${pagina}/photos`, { url: a.url, published: 'false' }, token, f);
		datos[`attached_media[${i}]`] = JSON.stringify({ media_fbid: ft.id });
	}
	const r = await post(`${pagina}/feed`, datos, token, f);
	return { media: String(r.id), enlace: await enlace(r.id, token, f) };
}
