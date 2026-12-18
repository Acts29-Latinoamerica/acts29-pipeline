// Motor de la sincronización automática (PRODUCT.md §11, acordado el 2 dic 2026).
//
// Cada destino (el Sheet, Notion y, más adelante, Salesforce) es una entrada de DESTINOS
// con la misma forma. Para sumar uno nuevo:
//   1. escribir su sincronización (leer, comparar con la app, escribir), como sheet/ o notion/;
//   2. agregarlo acá abajo, con su id, nombre, conectado() y sincronizar().
// La cola, los relojes, el estado en pantalla y el botón lo toman solos.
import { sincronizar } from '../sheet/sync.js';
import { sincronizarNotion } from '../notion/sync.js';
import { contexto, contextoNotion, sheetConectado, notionConectado, rpcDe } from '../sheet/conexion.js';

/**
 * @typedef {import('../sheet/sync.js').Origen} Origen
 * @typedef {import('@supabase/supabase-js').SupabaseClient} Supabase
 * @typedef {{
 *   id: string, nombre: string,
 *   conectado: () => boolean,
 *   sincronizar: (supabase: Supabase, origen: Origen, token: string | null, hoy: string) => Promise<any>,
 *   repetir?: (resumen: any) => boolean
 * }} Destino
 */

/** En orden: el Sheet primero, porque manda en etapa y datos básicos y Notion copia de la app. @type {Destino[]} */
export const DESTINOS = [
	{
		id: 'sheet', nombre: 'Pipeline Dashboard (Sheet)', conectado: sheetConectado,
		sincronizar: (s, origen, token, hoy) => sincronizar(contexto(s, token), origen, hoy)
	},
	{
		id: 'notion', nombre: 'Notion', conectado: notionConectado,
		sincronizar: (s, origen, token) => sincronizarNotion(contextoNotion(s, token), origen),
		// Notion escribe como mucho 25 páginas por corrida: si quedan, se vuelve a correr enseguida.
		// También si Notion trajo email, país, ciudad o iglesia a la app: así llegan al Sheet en segundos.
		repetir: (r) => (r?.quedan_para_notion ?? 0) > 0 || (r?.a_la_app ?? 0) > 0
	}
	// { id: 'salesforce', nombre: 'Salesforce', conectado: …, sincronizar: … }
];

export const NOMBRE_DESTINO = Object.fromEntries(DESTINOS.map((d) => [d.id, d.nombre]));

/**
 * Corre todos los destinos conectados. Si uno falla, los demás igual corren.
 * @param {Supabase} supabase @param {Origen} origen @param {string | null} [token]
 */
export async function sincronizarTodo(supabase, origen, token = null) {
	const hoy = new Date().toISOString().slice(0, 10);
	/** @type {{ sheet?: any, notion?: any, errores: string[], destinos: Record<string, { ok: boolean, error?: string, resumen?: any }>, repetir: boolean }} */
	const r = { errores: [], destinos: {}, repetir: false };
	for (const d of DESTINOS) {
		if (!d.conectado()) continue;
		try {
			const resumen = await d.sincronizar(supabase, origen, token, hoy);
			/** @type {any} */ (r)[d.id] = resumen;
			r.destinos[d.id] = { ok: true, resumen };
			if (d.repetir?.(resumen)) r.repetir = true;
		} catch (e) {
			const error = e instanceof Error ? e.message : String(e);
			r.errores.push(`${d.nombre}: ${error}`);
			r.destinos[d.id] = { ok: false, error };
		}
	}
	return r;
}

/**
 * Una corrida completa con la cola: la toma (una corrida a la vez), sincroniza y la suelta.
 * Si ya hay otra corriendo, no hace nada y lo dice (la otra ya lleva estos cambios o el reloj los levanta).
 * @param {Supabase} supabase @param {Origen} origen @param {string | null} [token]
 */
export async function ejecutarSync(supabase, origen, token = null) {
	const rpc = rpcDe(supabase);
	const t = await rpc('sync_tomar', { p_origen: origen, p_token: token });
	if (!t.ok) return { ocupado: true, desde: /** @type {string} */ (t.desde), errores: [], destinos: {}, repetir: false };
	/** @type {Awaited<ReturnType<typeof sincronizarTodo>>} */
	let r = { errores: [], destinos: {}, repetir: false };
	try {
		r = await sincronizarTodo(supabase, origen, token);
	} catch (e) {
		const error = e instanceof Error ? e.message : String(e);
		r.errores.push(error);
		// sin resultado no se borra la cola: se marca a todos como fallidos
		for (const d of DESTINOS) if (d.conectado()) r.destinos[d.id] = { ok: false, error };
	} finally {
		await rpc('sync_soltar', {
			p_ids: t.ids ?? [],
			p_resultado: { destinos: Object.fromEntries(Object.entries(r.destinos).map(([k, v]) => [k, { ok: v.ok, error: v.error ?? null, resumen: v.resumen ?? {} }])), repetir: r.repetir },
			p_token: token
		});
	}
	return { ocupado: false, ...r };
}
