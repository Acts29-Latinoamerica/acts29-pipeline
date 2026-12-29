// Diseños que suben los bots (carruseles y posts hechos en Canva o en la compu) para el programador.
// El archivo llega a la app, se guarda en el Drive de Acts 29 (carpeta «Diseños para redes», dentro de la
// de eventos) y se anota en la base con el token del servidor. Después crear_publicacion lo acepta en «fotos».
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { SHEET_SYNC_TOKEN } from '$app/env/private';
import { carpeta, carpetaEventos, driveConfigurado, fotoJpeg, subirArchivo } from '#lib/server/drive.js';

export const MAX_DISENO = 25 * 1024 * 1024; // 25 MB por imagen
const CARPETA_DISENOS = 'Diseños para redes';
/** @type {string | null} */ let carpetaCache = null;

const db = () => createClient(/** @type {string} */ (PUBLIC_SUPABASE_URL), /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY), { auth: { persistSession: false, autoRefreshToken: false } });

/** Qué imagen es, por sus primeros bytes (no por lo que diga el nombre o el encabezado) @param {Uint8Array} b */
export function tipoDeImagen(b) {
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
	if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
	if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
	return null;
}

/**
 * Lee un cuerpo (de una subida o de una descarga) cortando si pasa el máximo.
 * @param {ReadableStream<Uint8Array> | null} cuerpo
 */
export async function leerHasta(cuerpo) {
	if (!cuerpo) throw new Error('No llegó ningún archivo.');
	const lector = cuerpo.getReader();
	/** @type {Uint8Array[]} */ const partes = [];
	let total = 0;
	for (;;) {
		const { done, value } = await lector.read();
		if (done) break;
		total += value.byteLength;
		if (total > MAX_DISENO) { await lector.cancel(); throw new Error('El archivo pesa más de 25 MB.'); }
		partes.push(value);
	}
	const todo = new Uint8Array(total);
	let i = 0;
	for (const p of partes) { todo.set(p, i); i += p.byteLength; }
	return todo;
}

/**
 * Guarda un diseño con el enlace de subida de un solo uso que dio subir_diseno.
 * @param {{ subida: string, bytes: Uint8Array, nombre: string }} o
 * @returns {Promise<{ archivo: string, nombre: string, ancho: number | null, alto: number | null, mensaje: string }>}
 */
export async function guardarDiseno({ subida, bytes, nombre }) {
	if (!driveConfigurado() || !SHEET_SYNC_TOKEN) throw new Error('La app todavía no tiene conectado el Drive para guardar diseños.');
	if (!bytes.byteLength) throw new Error('El archivo llegó vacío.');
	const tipo = tipoDeImagen(bytes);
	if (!tipo) throw new Error('Solo imágenes JPEG, PNG o WebP (los videos todavía se suben desde la app).');
	const base = db();
	const { data: t, error: e1 } = await base.rpc('bot_subida_tomar', { p_token: SHEET_SYNC_TOKEN, p_subida: subida });
	if (e1) throw new Error(e1.message);
	const ext = tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg';
	const limpio = (nombre || 'diseno').replace(/[\\/]/g, '-').replace(/\.(jpe?g|png|webp)$/i, '').slice(0, 120) || 'diseno';
	const fecha = new Date().toISOString().slice(0, 10);
	carpetaCache ??= await carpeta(/** @type {string} */ (carpetaEventos()), CARPETA_DISENOS);
	const f = await subirArchivo({ carpeta: carpetaCache, nombre: `${fecha} ${t.bot} · ${limpio}.${ext}`, tipo, cuerpo: bytes });
	const ancho = f.imageMediaMetadata?.width ?? null;
	const alto = f.imageMediaMetadata?.height ?? null;
	const { error: e2 } = await base.rpc('bot_subida_guardar', { p_token: SHEET_SYNC_TOKEN, p_id: t.id, p_drive: f.id, p_nombre: f.name, p_mime: tipo, p_ancho: ancho, p_alto: alto });
	if (e2) throw new Error(e2.message);
	return { archivo: f.id, nombre: f.name, ancho, alto, mensaje: 'Diseño guardado. Usa «archivo» en fotos de crear_publicacion (en el orden del carrusel).' };
}

/**
 * Copia a la carpeta pública las fotos de una publicación que todavía están solo en el Drive.
 * Instagram las baja de ahí. @param {number} id
 */
export async function copiarFotos(id) {
	if (!driveConfigurado() || !SHEET_SYNC_TOKEN) throw new Error('La app no tiene conectado el Drive para copiar las fotos.');
	const base = db();
	const { data, error } = await base.rpc('publicacion_copias_reservar', { p_token: SHEET_SYNC_TOKEN, p_id: id });
	if (error) throw new Error(error.message);
	const copias = /** @type {{ ruta: string, drive_file_id: string }[]} */ (data.copias);
	if (!copias.length) return;
	// de a una: el servidor tiene poca memoria y pocos pedidos por llamada
	for (const c of copias) {
		const foto = await fotoJpeg(c.drive_file_id, data.tipo === 'post' || data.tipo === 'carrusel');
		const { error: e } = await base.storage.from('publicaciones').upload(c.ruta, foto, { contentType: 'image/jpeg', cacheControl: '31536000' });
		if (e) throw new Error(`No se pudo copiar una foto: ${e.message}`);
	}
	const { error: e2 } = await base.rpc('publicacion_copias_listas', { p_token: SHEET_SYNC_TOKEN, p_id: id, p_rutas: copias.map((c) => c.ruta) });
	if (e2) throw new Error(e2.message);
}

/** Una dirección pública de internet (no la red interna ni direcciones sueltas) @param {string} s */
export function urlPublica(s) {
	let u;
	try { u = new URL(s); } catch { return null; }
	if (u.protocol !== 'https:') return null;
	const h = u.hostname.toLowerCase();
	if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || /^[\d.]+$/.test(h) || h.includes(':')) return null;
	return u;
}

/** Descarga un diseño desde una URL pública (p. ej. la que da Canva al exportar) @param {string} s */
export async function bajarDiseno(s) {
	const u = urlPublica(s);
	if (!u) throw new Error('La URL tiene que ser https y pública.');
	const r = await fetch(u, { redirect: 'follow', headers: { accept: 'image/*' } });
	if (!r.ok) throw new Error(`No se pudo descargar la URL (${r.status}).`);
	if (Number(r.headers.get('content-length') ?? 0) > MAX_DISENO) throw new Error('El archivo pesa más de 25 MB.');
	const nombre = decodeURIComponent(u.pathname.split('/').pop() ?? '') || 'diseno';
	return { bytes: await leerHasta(r.body), nombre };
}
