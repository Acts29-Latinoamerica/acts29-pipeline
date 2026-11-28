// §9b: recorre la carpeta de eventos del Drive y propone una actividad por carpeta.
// Estructura real: una carpeta por año (2024, 2025, 2026), «Archivo 2018-2023» (con años o
// actividades adentro) y carpetas de mes («12 - Diciembre») con actividades adentro.
// «Documentos de viaje» y «Template» no se importan.
import { listar, listarVarios, esCarpeta, esMedio } from './drive.js';
import { leerCarpeta } from '#lib/actividades.js';

const SALTEAR = /documentos de viaje|template|plantilla/i;
// Subcarpetas que NO van a la galería (la ven los miembros de la red): gastos y, sobre todo, material
// confidencial de las evaluaciones (formularios, reportes, archivos para evaluadores).
export const NO_GALERIA = /recibo|factura|comprobante|gasto|presupuesto|boleto|pasaje|document|confidencial|formulario|reporte|informe|evaluador|privad|interno|horario/i;
const anioDe = (/** @type {string} */ s) => { const m = s.match(/\b(20\d{2})\b/); return m ? +m[1] : null; };

/**
 * @param {string} raiz id de la carpeta de eventos
 * `files_count` -1: tiene subcarpetas, las fotos se cuentan al importar.
 * @returns {Promise<{ drive_folder_id: string, path: string, name: string, year: number | null, parsed: any, files_count: number, status: string }[]>}
 */
export async function escanear(raiz) {
	const nivel1 = (await listar(raiz)).filter(esCarpeta).filter((c) => !SALTEAR.test(c.name));
	// carpetas de año (o el archivo) → sus hijos
	const hijos1 = await listarVarios(nivel1.map((c) => c.id));
	/** @type {{ id: string, name: string, path: string, year: number | null, mes?: number | null }[]} */
	let candidatas = [];
	/** @type {{ id: string, path: string, year: number | null }[]} */
	const contenedores = [];
	for (const padre of nivel1) {
		const year = anioDe(padre.name);
		for (const h of hijos1.filter((x) => x.parents?.includes(padre.id) && esCarpeta(x) && !SALTEAR.test(x.name))) {
			const y = anioDe(h.name);
			// dentro del archivo puede haber carpetas de año: se abren
			if (/^\d{4}$/.test(h.name.trim())) contenedores.push({ id: h.id, path: `${padre.name} / ${h.name}`, year: y });
			else candidatas.push({ id: h.id, name: h.name, path: `${padre.name} / ${h.name}`, year: y ?? (/^\d{4}$/.test(padre.name.trim()) ? year : null) });
		}
	}
	if (contenedores.length) {
		const hijos2 = await listarVarios(contenedores.map((c) => c.id));
		for (const c of contenedores)
			for (const h of hijos2.filter((x) => x.parents?.includes(c.id) && esCarpeta(x) && !SALTEAR.test(x.name)))
				candidatas.push({ id: h.id, name: h.name, path: `${c.path} / ${h.name}`, year: c.year });
	}
	// contenido de cada candidata: archivos (para contar) y subcarpetas (carpetas de mes o galerías)
	const contenido = await listarVarios(candidatas.map((c) => c.id));
	/** @type {Awaited<ReturnType<typeof escanear>>} */
	const out = [];
	for (const c of candidatas) {
		const dentro = contenido.filter((x) => x.parents?.includes(c.id));
		const leido = leerCarpeta(c.name, c.year);
		const subs = dentro.filter(esCarpeta);
		if (leido.soloMes && subs.length) {
			// carpeta de mes: cada subcarpeta es una actividad de ese mes
			for (const s of subs) {
				const p = leerCarpeta(s.name, c.year);
				if (!p.mes) { p.mes = leido.mes; p.fecha = c.year && leido.mes ? `${c.year}-${String(leido.mes).padStart(2, '0')}-01` : null; p.faltan = p.faltan.filter((f) => f !== 'mes'); }
				p.estado = !p.faltan.length ? 'listo' : 'revisar';
				out.push({ drive_folder_id: s.id, path: `${c.path} / ${s.name}`, name: s.name, year: c.year, parsed: p, files_count: -1, status: p.estado });
			}
			continue;
		}
		const n = dentro.filter(esMedio).length;
		out.push({ drive_folder_id: c.id, path: c.path, name: c.name, year: c.year, parsed: leido, files_count: subs.length ? -1 : n, status: leido.estado });
	}
	return out;
}

/**
 * Fotos y videos de varias carpetas y de sus subcarpetas (hasta 3 niveles), agrupados por carpeta.
 * Las subcarpetas de recibos y gastos no entran: no son fotos de la actividad.
 * @param {string[]} carpetas @param {number} [niveles]
 */
export async function mediosDe(carpetas, niveles = 3) {
	/** @type {Record<string, any[]>} */
	const por = Object.fromEntries(carpetas.map((c) => [c, []]));
	/** de qué carpeta raíz viene cada carpeta que se recorre */
	/** @type {Map<string, string>} */
	const raiz = new Map(carpetas.map((c) => [c, c]));
	let frente = carpetas;
	for (let n = 0; n < niveles && frente.length; n++) {
		const hijos = await listarVarios(frente);
		/** @type {string[]} */ const siguientes = [];
		for (const f of hijos) {
			const padre = (f.parents ?? []).find((p) => raiz.has(p));
			if (!padre) continue;
			const r = /** @type {string} */ (raiz.get(padre));
			if (esMedio(f)) por[r].push(f);
			else if (esCarpeta(f) && !NO_GALERIA.test(f.name)) { raiz.set(f.id, r); siguientes.push(f.id); }
		}
		frente = siguientes;
	}
	return por;
}
