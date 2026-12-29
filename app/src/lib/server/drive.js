// §9b: conexión con el Drive de Acts 29 (carpeta de eventos) con la misma cuenta de servicio del
// Sheet. La carpeta de eventos se comparte con el robot como editor. La llave vive solo en el
// servidor; el navegador nunca habla con Google con permisos propios: pide miniaturas y archivos
// a la app, y para subir recibe un enlace de subida de un solo uso que arma el servidor.
import { GOOGLE_SERVICE_ACCOUNT_KEY, DRIVE_EVENTOS_ID, DRIVE_RESPALDOS_ID } from '$app/env/private';
import { b64url, pemABytes } from './sheet/google.js';

const SCOPE = 'https://www.googleapis.com/auth/drive';
const API = 'https://www.googleapis.com/drive/v3';
const CARPETA = 'application/vnd.google-apps.folder';

/** @type {{ token: string, vence: number } | null} */
let cache = null;

export const driveConfigurado = () => !!(GOOGLE_SERVICE_ACCOUNT_KEY && DRIVE_EVENTOS_ID);
export const carpetaEventos = () => DRIVE_EVENTOS_ID ?? null;
// carpeta privada para las copias de seguridad de la base (PRODUCT.md §15)
export const carpetaRespaldos = () => (GOOGLE_SERVICE_ACCOUNT_KEY && DRIVE_RESPALDOS_ID) ? DRIVE_RESPALDOS_ID : null;

async function token() {
	if (!GOOGLE_SERVICE_ACCOUNT_KEY) throw new Error('Falta la cuenta de servicio de Google (GOOGLE_SERVICE_ACCOUNT_KEY).');
	const ahora = Math.floor(Date.now() / 1000);
	if (cache && cache.vence > ahora + 60) return cache.token;
	const sa = JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY);
	const cuerpo = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 }))}`;
	const clave = await crypto.subtle.importKey('pkcs8', pemABytes(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
	const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', clave, new TextEncoder().encode(cuerpo));
	const r = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${cuerpo}.${b64url(firma)}` })
	});
	if (!r.ok) throw new Error(`Google no aceptó la cuenta de servicio (${r.status}).`);
	const j = await r.json();
	cache = { token: j.access_token, vence: ahora + (j.expires_in ?? 3600) };
	return cache.token;
}

/**
 * Pide a Google Drive que avise a `direccion` cada vez que cambie el archivo (sincronización al
 * instante con el Sheet, PRODUCT.md §11). Google vence la suscripción a las 24 h como mucho:
 * un reloj la renueva cada 12 h (las viejas se apagan solas al vencer).
 * @param {string} archivo id del archivo @param {string} direccion URL https que recibe el aviso
 * @param {string} clave texto que Google devuelve en cada aviso (X-Goog-Channel-Token)
 * @returns {Promise<{ id: string, vence: string | null }>}
 */
export async function vigilarArchivo(archivo, direccion, clave) {
	const r = await fetch(`${API}/files/${encodeURIComponent(archivo)}/watch?supportsAllDrives=true`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ id: crypto.randomUUID(), type: 'web_hook', address: direccion, token: clave, expiration: Date.now() + 7 * 864e5 })
	});
	if (!r.ok) {
		const j = await r.json().catch(() => ({}));
		throw new Error(`Google Drive no aceptó la suscripción (${r.status}${j?.error?.message ? `: ${j.error.message}` : ''}).`);
	}
	const j = await r.json();
	return { id: j.id, vence: j.expiration ? new Date(Number(j.expiration)).toISOString() : null };
}

/** @param {Response} r @param {string} que */
async function revisar(r, que) {
	if (r.ok) return;
	const j = await r.json().catch(() => ({}));
	const m = String(j?.error?.message ?? '');
	if (r.status === 403 && /has not been used|disabled/i.test(m)) throw new Error('Falta habilitar la API de Google Drive en Google Cloud (proyecto pipeline-a29-latinoamerica).');
	if (/storage quota/i.test(m)) throw new Error(`El Drive no deja ${que}: la cuenta de servicio no tiene espacio propio. La carpeta tiene que estar en una unidad compartida (por ejemplo «Latam»).`);
	if (r.status === 404 || r.status === 403) throw new Error(`El Drive no deja ${que}: comparte la carpeta con la cuenta de servicio como editor.`);
	throw new Error(`Error del Drive al ${que} (${r.status}${m ? `: ${m}` : ''}).`);
}

/**
 * Hijos directos de una carpeta (carpetas y archivos), con paginación.
 * @param {string} carpeta
 * @returns {Promise<{ id: string, name: string, mimeType: string, imageMediaMetadata?: { width?: number, height?: number }, videoMediaMetadata?: { width?: number, height?: number } }[]>}
 */
export async function listar(carpeta) {
	/** @type {any[]} */ const out = [];
	let page = '';
	do {
		const q = new URLSearchParams({
			q: `'${carpeta.replace(/'/g, "\\'")}' in parents and trashed = false`,
			fields: 'nextPageToken, files(id, name, mimeType, imageMediaMetadata(width,height), videoMediaMetadata(width,height))',
			pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', orderBy: 'name'
		});
		if (page) q.set('pageToken', page);
		const r = await fetch(`${API}/files?${q}`, { headers: { Authorization: `Bearer ${await token()}` } });
		await revisar(r, 'leer la carpeta');
		const j = await r.json();
		out.push(...(j.files ?? []));
		page = j.nextPageToken ?? '';
	} while (page);
	return out;
}
/**
 * Hijos de varias carpetas a la vez, en pocas consultas (Cloudflare permite ~50 llamadas por pedido).
 * @param {string[]} carpetas
 * @returns {Promise<{ id: string, name: string, mimeType: string, parents: string[], imageMediaMetadata?: any, videoMediaMetadata?: any }[]>}
 */
export async function listarVarios(carpetas) {
	/** @type {any[]} */ const out = [];
	for (let i = 0; i < carpetas.length; i += 30) {
		const grupo = carpetas.slice(i, i + 30);
		let page = '';
		do {
			const q = new URLSearchParams({
				q: `(${grupo.map((c) => `'${c.replace(/'/g, "\\'")}' in parents`).join(' or ')}) and trashed = false`,
				fields: 'nextPageToken, files(id, name, mimeType, parents, imageMediaMetadata(width,height), videoMediaMetadata(width,height))',
				pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true'
			});
			if (page) q.set('pageToken', page);
			const r = await fetch(`${API}/files?${q}`, { headers: { Authorization: `Bearer ${await token()}` } });
			await revisar(r, 'leer las carpetas');
			const j = await r.json();
			out.push(...(j.files ?? []));
			page = j.nextPageToken ?? '';
		} while (page);
	}
	return out;
}
export const esCarpeta =(/** @type {{ mimeType: string }} */ f) => f.mimeType === CARPETA;
export const esMedio = (/** @type {{ mimeType: string }} */ f) => /^(image|video)\//.test(f.mimeType);

/** Crea una carpeta dentro de otra. @param {string} padre @param {string} nombre */
export async function crearCarpeta(padre, nombre) {
	const r = await fetch(`${API}/files?supportsAllDrives=true&fields=id`, {
		method: 'POST', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ name: nombre, mimeType: CARPETA, parents: [padre] })
	});
	await revisar(r, 'crear la carpeta');
	return /** @type {string} */ ((await r.json()).id);
}

/** Busca una carpeta por nombre dentro de otra, o la crea. @param {string} padre @param {string} nombre */
export async function carpeta(padre, nombre) {
	const hijos = await listar(padre);
	const ya = hijos.find((h) => esCarpeta(h) && h.name.trim().toLowerCase() === nombre.trim().toLowerCase());
	if (ya) return ya.id;
	return crearCarpeta(padre, nombre);
}

/**
 * Abre una subida «reanudable»: devuelve la dirección a la que el navegador manda el archivo
 * directamente (sin pasar por la app ni ver la llave). Sirve una sola vez para ese archivo.
 * @param {{ carpeta: string, nombre: string, tipo: string, tamano: number, origen: string }} o
 */
export async function abrirSubida({ carpeta: padre, nombre, tipo, tamano, origen }) {
	const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,imageMediaMetadata(width,height),videoMediaMetadata(width,height)', {
		method: 'POST',
		headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo, 'X-Upload-Content-Length': String(tamano), Origin: origen },
		body: JSON.stringify({ name: nombre, parents: [padre] })
	});
	await revisar(r, 'subir archivos');
	const url = r.headers.get('location');
	if (!url) throw new Error('El Drive no devolvió la dirección de subida.');
	return url;
}

/**
 * Sube un archivo desde el servidor (lo usan los diseños que mandan los bots).
 * @param {{ carpeta: string, nombre: string, tipo: string, cuerpo: Uint8Array }} o
 * @returns {Promise<{ id: string, name: string, mimeType: string, imageMediaMetadata?: { width?: number, height?: number } }>}
 */
export async function subirArchivo({ carpeta: padre, nombre, tipo, cuerpo }) {
	const sesion = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,imageMediaMetadata(width,height)', {
		method: 'POST',
		headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo, 'X-Upload-Content-Length': String(cuerpo.byteLength) },
		body: JSON.stringify({ name: nombre, parents: [padre] })
	});
	await revisar(sesion, 'subir archivos');
	const url = sesion.headers.get('location');
	if (!url) throw new Error('El Drive no devolvió la dirección de subida.');
	const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': tipo }, body: /** @type {BodyInit} */ (/** @type {unknown} */ (cuerpo)) });
	await revisar(r, 'subir el archivo');
	return /** @type {any} */ (await r.json());
}

/**
 * Archivos de una carpeta con su fecha de creación (para ordenar las copias de seguridad).
 * @param {string} carpeta
 * @returns {Promise<{ id: string, name: string, createdTime: string }[]>}
 */
export async function listarConFecha(carpeta) {
	/** @type {any[]} */ const out = [];
	let page = '';
	do {
		const q = new URLSearchParams({
			q: `'${carpeta.replace(/'/g, "\\'")}' in parents and trashed = false and mimeType != '${CARPETA}'`,
			fields: 'nextPageToken, files(id, name, createdTime)',
			pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', orderBy: 'createdTime desc'
		});
		if (page) q.set('pageToken', page);
		const r = await fetch(`${API}/files?${q}`, { headers: { Authorization: `Bearer ${await token()}` } });
		await revisar(r, 'leer la carpeta');
		const j = await r.json();
		out.push(...(j.files ?? []));
		page = j.nextPageToken ?? '';
	} while (page);
	return out;
}

/** Manda un archivo a la papelera del Drive (se puede recuperar por 30 días). @param {string} id */
export async function aPapelera(id) {
	const r = await fetch(`${API}/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id`, {
		method: 'PATCH', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ trashed: true })
	});
	await revisar(r, 'mandar a la papelera');
}

/** Datos de un archivo. @param {string} id */
export async function archivo(id) {
	const r = await fetch(`${API}/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id,name,mimeType,parents,thumbnailLink,imageMediaMetadata(width,height),videoMediaMetadata(width,height)`, { headers: { Authorization: `Bearer ${await token()}` } });
	await revisar(r, 'leer el archivo');
	return /** @type {any} */ (await r.json());
}

/** Miniatura de una foto o video (tamaño en píxeles del lado mayor). @param {string} id @param {number} tam */
export async function miniatura(id, tam) {
	const a = await archivo(id);
	if (a.thumbnailLink) {
		const r = await fetch(String(a.thumbnailLink).replace(/=s\d+$/, `=s${tam}`), { headers: { Authorization: `Bearer ${await token()}` } });
		if (r.ok) return r;
	}
	if (String(a.mimeType).startsWith('image/')) return contenido(id, null);
	return null;
}

/** Ancho y alto de un JPEG, por su encabezado (null si no es JPEG) @param {Uint8Array} b */
export function medidasJpeg(b) {
	if (b[0] !== 0xff || b[1] !== 0xd8) return null;
	for (let i = 2; i + 8 < b.length; i += 2 + b[i + 2] * 256 + b[i + 3]) {
		const m = b[i + 1];
		if (b[i] !== 0xff) return null;
		if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { alto: b[i + 5] * 256 + b[i + 6], ancho: b[i + 7] * 256 + b[i + 8] };
	}
	return null;
}

/** El recorte que admite Instagram en posts y carruseles (4:5 a 1,91:1), o null si ya entra @param {number} ancho @param {number} alto */
export function recorte(ancho, alto) {
	if (ancho / alto < 0.8) return { ancho, alto: Math.floor(ancho / 0.8) };
	if (ancho / alto > 1.91) return { ancho: Math.floor(alto * 1.91), alto };
	return null;
}

/**
 * Una foto del Drive lista para publicar: JPEG de hasta 1440 px, recortada al centro si hace falta.
 * La convierte Google en su dirección de miniaturas (-rj: JPEG; -n: recorte al centro), porque acá no hay canvas.
 * Hace lo mismo que aJpeg() en la pantalla del programador. @param {string} id @param {boolean} recortar
 */
export async function fotoJpeg(id, recortar) {
	const a = await archivo(id);
	if (!a.thumbnailLink) throw new Error(`El Drive todavía no preparó la foto «${a.name}». Prueba de nuevo en un minuto.`);
	const bajar = async (/** @type {string} */ medida) => {
		const r = await fetch(String(a.thumbnailLink).replace(/=s\d+$/, `=${medida}-rj`), { headers: { Authorization: `Bearer ${await token()}` } });
		const b = new Uint8Array(await r.arrayBuffer());
		const m = r.ok ? medidasJpeg(b) : null;
		if (!m) throw new Error(`No se pudo convertir la foto «${a.name}» a JPEG.`);
		return { b, ...m };
	};
	const foto = await bajar('s1440');
	const c = recortar ? recorte(foto.ancho, foto.alto) : null;
	if (!c) return foto.b;
	const cortada = await bajar(`w${c.ancho}-h${c.alto}-n`);
	if (cortada.ancho !== c.ancho || cortada.alto !== c.alto) throw new Error(`No se pudo recortar la foto «${a.name}».`);
	return cortada.b;
}

/** El archivo completo (o un tramo, para que los videos se puedan adelantar). @param {string} id @param {string | null} rango */
export async function contenido(id, rango) {
	const r = await fetch(`${API}/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {
		headers: { Authorization: `Bearer ${await token()}`, ...(rango ? { Range: rango } : {}) }
	});
	if (!r.ok && r.status !== 206) await revisar(r, 'leer el archivo');
	return r;
}

/** Enlace para abrir una carpeta en el Drive. @param {string} id */
export const linkCarpeta = (id) => `https://drive.google.com/drive/folders/${id}`;
