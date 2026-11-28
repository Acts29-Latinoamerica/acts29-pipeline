// Canal de YouTube de la red (API de datos de YouTube v3). Solo servidor.
// Se conecta una vez con la cuenta de Google que administra el canal; se guarda la llave de
// renovación (refresh token) y, en cada publicación, se pide una llave de acceso nueva.
// Mientras Google no apruebe la auditoría del proyecto, YouTube deja los videos en «privado».
const API = 'https://www.googleapis.com';
export const ALCANCE = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';

/** @param {Response} r @param {string} que */
async function revisar(r, que) {
	if (r.ok) return /** @type {any} */ (await r.json());
	let msg = `${r.status}`;
	try { const j = /** @type {any} */ (await r.json()); msg = j?.error?.message || j?.error_description || j?.error || msg; } catch { /* sin cuerpo */ }
	throw new Error(`YouTube (${que}): ${msg}`);
}

/** Dirección del ingreso con Google @param {{ clientId: string, vuelta: string, estado: string }} o */
export const linkIngreso = ({ clientId, vuelta, estado }) =>
	`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: clientId, redirect_uri: vuelta, response_type: 'code', scope: ALCANCE, access_type: 'offline', prompt: 'consent select_account', include_granted_scopes: 'true', state: estado })}`;

/**
 * Cambia el código por la llave de renovación y busca el canal.
 * @param {{ clientId: string, secreto: string, vuelta: string, codigo: string }} o @param {typeof fetch} [f]
 */
export async function canjear({ clientId, secreto, vuelta, codigo }, f = fetch) {
	const t = await revisar(await f('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId, client_secret: secreto, redirect_uri: vuelta, code: codigo, grant_type: 'authorization_code' }) }), 'ingreso');
	if (!t.refresh_token) throw new Error('YouTube (ingreso): Google no entregó la llave de renovación. Quita el acceso de «Pipeline A29» en tu cuenta de Google y vuelve a conectar.');
	const c = await revisar(await f(`${API}/youtube/v3/channels?part=snippet&mine=true`, { headers: { Authorization: `Bearer ${t.access_token}` } }), 'canal');
	const canal = c.items?.[0];
	if (!canal) throw new Error('YouTube (ingreso): esa cuenta de Google no tiene un canal. Elige la cuenta (o el canal de marca) de Acts 29 Latinoamérica.');
	return { token: /** @type {string} */ (t.refresh_token), vence: /** @type {string | null} */ (null), cuenta: String(canal.id), usuario: String(canal.snippet?.title ?? '') };
}

/** Llave de acceso de una hora a partir de la de renovación @param {{ clientId: string, secreto: string, refresh: string }} o @param {typeof fetch} f */
async function acceso({ clientId, secreto, refresh }, f) {
	const t = await revisar(await f('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId, client_secret: secreto, refresh_token: refresh, grant_type: 'refresh_token' }) }), 'llave');
	return /** @type {string} */ (t.access_token);
}

/** Título (primera línea, hasta 100) y descripción (el resto) a partir del texto @param {string} texto */
export function tituloYDescripcion(texto) {
	const lineas = (texto ?? '').trim().split(/\r?\n/);
	const titulo = (lineas[0] ?? '').replace(/[<>]/g, '').trim().slice(0, 100) || 'Acts 29 América Latina';
	return { titulo, descripcion: lineas.slice(1).join('\n').replace(/[<>]/g, '').trim().slice(0, 5000) };
}

/**
 * Sube el video al canal (subida reanudable en dos pasos: abrir la sesión y mandar el archivo).
 * @param {{ clientId: string, secreto: string, refresh: string, texto: string, video: string }} o @param {typeof fetch} [f]
 */
export async function publicar({ clientId, secreto, refresh, texto, video }, f = fetch) {
	const token = await acceso({ clientId, secreto, refresh }, f);
	const archivo = await f(video);
	if (!archivo.ok || !archivo.body) throw new Error(`YouTube: no se pudo leer el video (${archivo.status}).`);
	const largo = archivo.headers.get('content-length') ?? '';
	const tipo = archivo.headers.get('content-type') || 'video/mp4';
	const { titulo, descripcion } = tituloYDescripcion(texto);
	const sesion = await f(`${API}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo, ...(largo ? { 'X-Upload-Content-Length': largo } : {}) },
		body: JSON.stringify({
			snippet: { title: titulo, description: descripcion, categoryId: '29', defaultLanguage: 'es', defaultAudioLanguage: 'es' },
			status: { privacyStatus: 'public', selfDeclaredMadeForKids: false, embeddable: true }
		})
	});
	if (!sesion.ok) await revisar(sesion, 'abrir la subida');
	const destino = sesion.headers.get('location');
	if (!destino) throw new Error('YouTube: no devolvió la dirección de subida.');
	const r = await revisar(await f(destino, { method: 'PUT', headers: { 'Content-Type': tipo, ...(largo ? { 'Content-Length': largo } : {}) }, body: archivo.body, // @ts-ignore: hace falta para mandar el archivo sin cargarlo entero en memoria
		duplex: 'half' }), 'subir el video');
	return { media: String(r.id), enlace: `https://youtu.be/${r.id}`, privado: r.status?.privacyStatus === 'private' };
}
