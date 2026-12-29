// Publicador automático (§9e). Lo llama el reloj de Supabase cada 5 minutos, solo cuando hay algo
// con la hora cumplida, y una vez por día para revisar la conexión de Instagram. Es código fijo: no usa IA.
//
// Cada publicación avanza por pasos, uno o varios por corrida:
//   1. crear los contenedores (Instagram baja las fotos y videos de la carpeta pública);
//   2. esperar a que estén listos (los videos tardan unos minutos);
//   3. publicar y guardar el enlace.
// Si algo falla, queda en «Error» con el motivo y se avisa por email. También se avisa lo que no salió a su hora.
import * as ig from '#lib/server/instagram.js';
import * as fb from '#lib/server/facebook.js';
import * as yt from '#lib/server/youtube.js';
import { enviarResend } from '#lib/server/recordatorios.js';

const POR_CORRIDA = 2; // límite de pedidos por corrida en el plan gratis de Cloudflare
const ESPERA_MAX_MIN = 90; // un video que no termina de procesarse en este tiempo se da por fallido
const AVISO_DIAS = 7; // antes de que venza el permiso de Instagram

/** Dirección pública de un archivo del bucket @param {string} base @param {string} ruta */
export const urlPublica = (base, ruta) => `${base}/storage/v1/object/public/publicaciones/${ruta.split('/').map(encodeURIComponent).join('/')}`;

/**
 * Da un paso con una publicación. Devuelve el nuevo estado.
 * @param {any} p @param {{ cuenta: string, token: string, base: string }} c @param {typeof fetch} f
 * @returns {Promise<{ estado: 'publicando' | 'publicada' | 'error', contenedor: any, error?: string, media?: string, enlace?: string | null }>}
 */
export async function paso(p, c, f) {
	const archivos = /** @type {{ ruta: string, tipo: 'img' | 'video' }[]} */ (p.medios ?? []).map((m) => ({ url: urlPublica(c.base, m.ruta), tipo: m.tipo }));
	if (!archivos.length) return { estado: 'error', contenedor: null, error: 'La publicación no tiene archivos.' };
	const k = p.contenedor ?? {};
	const datos = { cuenta: c.cuenta, token: c.token };

	// 1. contenedores
	if (!k.padre && !k.hijos) {
		if (p.tipo === 'carrusel') {
			const hijos = [];
			for (const a of archivos.slice(0, 10)) hijos.push(await ig.contenedor({ ...datos, tipo: 'carrusel', archivo: a, enCarrusel: true }, f));
			return paso({ ...p, contenedor: { hijos, desde: new Date().toISOString() } }, c, f);
		}
		const padre = await ig.contenedor({ ...datos, tipo: p.tipo, archivo: archivos[0], texto: p.texto }, f);
		return paso({ ...p, contenedor: { padre, desde: new Date().toISOString() } }, c, f);
	}
	const vencido = Date.now() - new Date(k.desde ?? Date.now()).getTime() > ESPERA_MAX_MIN * 60000;

	// 2. carrusel: cuando todas las partes están listas, se arma el contenedor del carrusel
	if (!k.padre) {
		for (const h of k.hijos) {
			const s = await ig.estado(h, c.token, f);
			if (s.codigo === 'ERROR' || s.codigo === 'EXPIRED') return { estado: 'error', contenedor: k, error: `Instagram no aceptó uno de los archivos del carrusel (${s.detalle || s.codigo}).` };
			if (s.codigo !== 'FINISHED') return vencido ? { estado: 'error', contenedor: k, error: 'Instagram no terminó de procesar los archivos a tiempo.' } : { estado: 'publicando', contenedor: k };
		}
		const padre = await ig.contenedorCarrusel({ ...datos, hijos: k.hijos, texto: p.texto }, f);
		return paso({ ...p, contenedor: { ...k, padre } }, c, f);
	}

	// 3. listo → publicar
	const s = await ig.estado(k.padre, c.token, f);
	if (s.codigo === 'ERROR' || s.codigo === 'EXPIRED') return { estado: 'error', contenedor: k, error: `Instagram no aceptó el archivo (${s.detalle || s.codigo}).` };
	if (s.codigo !== 'FINISHED') return vencido ? { estado: 'error', contenedor: k, error: 'Instagram no terminó de procesar el video a tiempo.' } : { estado: 'publicando', contenedor: k };
	const r = await ig.publicar({ ...datos, id: k.padre }, f);
	return { estado: 'publicada', contenedor: k, media: r.media, enlace: r.enlace };
}

/** @param {string} red */
const nombreRed = (red) => (red === 'facebook' ? 'Facebook' : red === 'youtube' ? 'YouTube' : 'Instagram');

/**
 * Una corrida completa.
 * @param {import('@supabase/supabase-js').SupabaseClient} db
 * @param {{ token: string, base: string, app: string, resend?: { clave?: string, from?: string, replyTo?: string }, youtube?: { clientId?: string, secreto?: string }, meta?: { appId?: string, secreto?: string } }} o
 * @param {typeof fetch} [f]
 */
export async function correr(db, o, f = fetch) {
	const resumen = { publicadas: 0, esperando: 0, errores: 0, atrasadas: 0, sinConexion: false };
	const { data: est, error: e0 } = await db.rpc('publicador_estado', { p_token: o.token });
	if (e0) throw new Error(e0.message);
	/** @type {Record<string, any>} */
	const conexiones = /** @type {any} */ (est).conexiones ?? ((/** @type {any} */ (est).conexion) ? { instagram: /** @type {any} */ (est).conexion } : {});
	const pendientes = /** @type {any[]} */ (/** @type {any} */ (est).pendientes ?? []);
	// los avisos van solo a quien coordina (la casilla de respuestas), no a todos los administradores
	const admins = o.resend?.replyTo ? [o.resend.replyTo] : /** @type {string[]} */ (/** @type {any} */ (est).admins ?? []);

	/** Email a quien coordina. Devuelve si salió. @param {string} asunto @param {string} texto */
	const avisar = async (asunto, texto) => {
		if (!o.resend?.clave || !admins.length) return false;
		try {
			await enviarResend({ clave: o.resend.clave, from: /** @type {string} */ (o.resend.from), replyTo: o.resend.replyTo, to: admins, asunto, texto, html: `<p>${texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>` }, f);
			return true;
		} catch (e) { console.error('publicador: no salió el aviso', /** @type {Error} */ (e).message); return false; }
	};

	/** @type {{ id: number, red: string, error: string }[]} */
	const fallidas = [];
	for (const p of pendientes.slice(0, POR_CORRIDA)) {
		const red = p.red ?? 'instagram';
		const c = conexiones[red];
		/** @type {{ estado: 'publicando' | 'publicada' | 'error', contenedor?: any, error?: string, media?: string, enlace?: string | null }} */
		let r;
		if (!c) {
			resumen.sinConexion = true;
			r = { estado: 'error', contenedor: p.contenedor, error: `${nombreRed(red)} no está conectado. Conéctalo en Medios › Programador y vuelve a programarla.` };
		} else {
			try {
				if (red === 'youtube') {
					const v = /** @type {any[]} */ (p.medios ?? []).find((m) => m.tipo === 'video');
					if (!v?.ruta) throw new Error('YouTube: la publicación necesita un video.');
					if (!o.youtube?.clientId || !o.youtube?.secreto) throw new Error('YouTube: faltan los datos del cliente de Google en Cloudflare.');
					const x = await yt.publicar({ clientId: o.youtube.clientId, secreto: o.youtube.secreto, refresh: c.token, texto: p.texto ?? '', video: urlPublica(o.base, v.ruta) }, f);
					r = { estado: 'publicada', contenedor: p.contenedor, media: x.media, enlace: x.enlace };
				} else if (red === 'facebook') {
					const archivos = /** @type {{ ruta: string, tipo: 'img' | 'video' }[]} */ (p.medios ?? []).map((m) => ({ url: urlPublica(o.base, m.ruta), tipo: m.tipo }));
					if (!archivos.length) throw new Error('La publicación no tiene archivos.');
					const x = await fb.publicar({ pagina: c.cuenta_id, token: c.token, tipo: p.tipo, texto: p.texto ?? '', archivos }, f);
					r = { estado: 'publicada', contenedor: p.contenedor, media: x.media, enlace: x.enlace };
				} else {
					r = await paso(p, { cuenta: c.cuenta_id, token: c.token, base: o.base }, f);
				}
			} catch (e) { r = { estado: 'error', contenedor: p.contenedor, error: /** @type {Error} */ (e).message }; }
		}
		await db.rpc('publicador_marcar', { p_token: o.token, p_id: p.id, p_estado: r.estado, p_contenedor: r.contenedor ?? null, p_error: r.error ?? null, p_media: r.media ?? null, p_permalink: r.enlace ?? null });
		if (r.estado === 'publicada') resumen.publicadas++;
		else if (r.estado === 'error') { resumen.errores++; fallidas.push({ id: p.id, red, error: r.error ?? '' }); }
		else resumen.esperando++;
		p.resultado = r.estado;
	}

	// aviso a quien coordina si algo falló
	if (fallidas.length) await avisar('Una publicación programada no salió', `No se pudo publicar:\n\n${fallidas.map((x) => `· Publicación ${x.id} (${nombreRed(x.red)}): ${x.error}`).join('\n')}\n\nRevísalo en ${o.app}/medios/programador`);

	// lo que no salió a su hora (más de 30 minutos): un aviso por publicación y fecha
	const tarde = pendientes.filter((p) => p.avisar_atraso && p.resultado !== 'error');
	resumen.atrasadas = tarde.length;
	if (tarde.length) {
		const motivo = (/** @type {any} */ p) => (p.resultado === 'publicada' ? 'salió recién ahora; el publicador no pudo tomarla a su hora.'
			: p.resultado === 'publicando' ? `${nombreRed(p.red)} todavía está procesando los archivos. Se sigue intentando.` : 'espera su turno detrás de otras publicaciones. Se sigue intentando.');
		const hora = (/** @type {string} */ d) => new Date(d).toLocaleString('es-UY', { timeZone: 'America/Montevideo', dateStyle: 'short', timeStyle: 'short' });
		if (await avisar('Una publicación programada no salió a su hora', `No salió a su hora:\n\n${tarde.map((p) => `· Publicación ${p.id} (${nombreRed(p.red)}), programada para el ${hora(p.programada_para)} de Uruguay: ${motivo(p)}`).join('\n')}\n\nRevísalo en ${o.app}/medios/programador`))
			await db.rpc('publicador_atraso_avisado', { p_token: o.token, p_ids: tarde.map((p) => p.id) });
	}

	// una vez por día: ¿la conexión de Instagram sigue sirviendo?
	const insta = conexiones.instagram;
	if (insta?.revisar) {
		try {
			const c = await ig.revisarLlave({ cuenta: insta.cuenta_id, token: insta.token, ...o.meta }, f);
			const dia = c.vence && new Date(c.vence).toLocaleDateString('es-UY', { timeZone: 'America/Montevideo' });
			const problema = c.cortada ? 'La conexión de Instagram se cortó: hay que volver a conectarla en Medios › Programador.'
				: c.vence && new Date(c.vence).getTime() - Date.now() < AVISO_DIAS * 864e5 ? `El permiso de Instagram vence el ${dia}: hay que volver a conectarlo antes en Medios › Programador.` : null;
			let avisado = problema && insta.problema_avisado === problema ? problema : null;
			if (problema && !avisado && await avisar(c.cortada ? 'Se cortó la conexión de Instagram' : 'El permiso de Instagram está por vencer', `${problema}\n\nMientras no se reconecte, lo programado para Instagram puede no salir.\n\n${o.app}/medios/programador`)) avisado = problema;
			const { error: e } = await db.rpc('publicador_conexion', { p_token: o.token, p_red: 'instagram', p_llave: insta.token, p_vence: c.vence, p_cortada: c.cortada, p_problema: problema, p_avisado: avisado });
			if (e) throw new Error(e.message);
		} catch (e) { console.error('instagram: no se pudo revisar la conexión', /** @type {Error} */ (e).message); }
	}
	return resumen;
}
