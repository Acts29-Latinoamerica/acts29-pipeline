// Copias de seguridad de la base al Drive de Acts 29 (PRODUCT.md §15). El plan gratis de Supabase
// no guarda copias: cada día el reloj de Supabase llama a /api/respaldo y esto pide a la base todo
// su contenido (public.respaldo_datos), lo comprime sin leerlo y lo sube a una carpeta privada.
// La base revisa el permiso (token del reloj o sesión de un administrador).
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { carpetaRespaldos, subirArchivo, listarConFecha, aPapelera } from './drive.js';
import { nombreCopia, copiasViejas } from './respaldo-reglas.js';

/** Cuántas viejas se mandan a la papelera por vez (Cloudflare limita las llamadas por pedido). */
const MAX_PAPELERA = 10;

/** @param {unknown} e */
const mensaje = (e) => (e instanceof Error ? e.message : String(e));

/**
 * Hace una copia, la sube al Drive, ordena las viejas y anota el resultado en public.respaldos.
 * @param {{ supabase: import('@supabase/supabase-js').SupabaseClient, token?: string, jwt?: string, origen: 'reloj' | 'boton', fetch?: typeof fetch }} o
 *   token: el del reloj (SHEET_SYNC_TOKEN); jwt: la sesión del administrador que tocó el botón.
 * @returns {Promise<{ ok: boolean, nombre?: string, bytes?: number, error?: string, aviso?: string }>}
 */
export async function hacerRespaldo({ supabase, token, jwt, origen, fetch: f = globalThis.fetch }) {
	/** @type {{ ok: boolean, nombre?: string, bytes?: number, error?: string, aviso?: string, archivo_id?: string }} */
	let r = { ok: false };
	try {
		const carpeta = carpetaRespaldos();
		if (!carpeta) throw new Error('Falta la carpeta de copias de seguridad: carga DRIVE_RESPALDOS_ID en Cloudflare (y la llave GOOGLE_SERVICE_ACCOUNT_KEY).');
		if (!PUBLIC_SUPABASE_URL || !PUBLIC_SUPABASE_PUBLISHABLE_KEY) throw new Error('Falta la conexión con Supabase.');

		// se pide directo a la API para comprimir la respuesta tal como llega, sin leerla
		const resp = await f(`${PUBLIC_SUPABASE_URL}/rest/v1/rpc/respaldo_datos`, {
			method: 'POST',
			headers: {
				apikey: PUBLIC_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json', Accept: 'application/json',
				...(jwt ? { Authorization: `Bearer ${jwt}` } : {})
			},
			body: JSON.stringify(token ? { p_token: token } : {})
		});
		if (!resp.ok || !resp.body) {
			const txt = await resp.text().catch(() => '');
			throw new Error(`La base no entregó los datos (${resp.status}${txt ? `: ${txt.slice(0, 200)}` : ''}).`);
		}
		const cuerpo = new Uint8Array(await new Response(resp.body.pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
		if (cuerpo.byteLength < 100) throw new Error('La copia salió vacía.');

		const nombre = nombreCopia(new Date());
		const archivo = await subirArchivo({ carpeta, nombre, tipo: 'application/gzip', cuerpo });
		r = { ok: true, nombre, bytes: cuerpo.byteLength, archivo_id: archivo.id };

		// las viejas: si el Drive no deja borrarlas, la copia igual quedó bien
		try {
			const sobran = copiasViejas((await listarConFecha(carpeta)).filter((x) => x.name.startsWith('pipeline-a29_')));
			for (const id of sobran.slice(0, MAX_PAPELERA)) await aPapelera(id);
		} catch (e) {
			r.aviso = `No se pudieron mandar las copias viejas a la papelera: ${mensaje(e)}`;
		}
	} catch (e) {
		r = { ok: false, error: mensaje(e) };
	}

	const { error } = await supabase.rpc('respaldo_registrar', {
		p_resultado: { origen, ok: r.ok, archivo_id: r.archivo_id ?? null, archivo_nombre: r.nombre ?? null, bytes: r.bytes ?? null, error: r.error ?? null, aviso: r.aviso ?? null },
		p_token: token ?? null
	});
	if (error && r.ok) r.aviso = [r.aviso, `No se pudo anotar en el historial: ${error.message}`].filter(Boolean).join(' · ');
	return { ok: r.ok, nombre: r.nombre, bytes: r.bytes, error: r.error, aviso: r.aviso };
}
