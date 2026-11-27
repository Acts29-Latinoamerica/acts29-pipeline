// Cómo se lee la pestaña Latam del Pipeline Dashboard y cómo se compara cada campo
// con la app. Las columnas se buscan por su título, no por su letra: si alguien
// agrega o mueve una columna en el Sheet, la sincronización sigue funcionando.
import { clean, norm, emailsDe, nombreLimpio, paisDe, paisEnIngles, ciudadDe, SUBREGION_SHEET } from './texto.js';

/** Títulos de columna que la sincronización usa (en minúsculas, sin tildes). */
const COLUMNAS = {
	region: /^region$/,
	subregion: /^subregion/,
	alta: /^date added/,
	nombre: /^name$/,
	email: /^email/,
	pais: /^country/,
	ciudad: /^city/,
	etapa: /^pipeline stage/,
	evaluado: /^has planter been assessed/,
	fechaEval: /^date of assessment/,
	iglesia: /^name of new church/
};
const OBLIGATORIAS = ['nombre', 'email', 'pais', 'ciudad', 'etapa', 'iglesia'];

/** Campos que van y vuelven entre la app y el Sheet. */
export const CAMPOS = /** @type {const} */ (['etapa', 'pais', 'ciudad', 'email', 'iglesia']);
/** @typedef {typeof CAMPOS[number]} Campo */
export const CAMPO_NOMBRE = { etapa: 'Etapa', pais: 'País', ciudad: 'Ciudad', email: 'Email', iglesia: 'Iglesia' };

const ETAPA_SHEET = { recruit: 'rec', train: 'ent', assessment: 'ass', 'cohort 1': 'c1', 'cohort 2': 'c2' };
const ETAPA_A_SHEET = { rec: 'Recruit', ent: 'Train', ass: 'Assessment', c1: 'Cohort 1', c2: 'Cohort 2' };
const ETAPA_APP = { rec: 'Reclutamiento', ent: 'Entrenamiento', ass: 'Assessment', c1: 'Cohort 1', c2: 'Cohort 2', miembro: 'Miembro activo (iglesia establecida)' };
const ESTADO_APP = { paused: 'en pausa', not_recommended: 'no recomendado', former_member: 'ex miembro', archived: 'archivado' };

/** Valor legible para la pantalla. @param {string} campo @param {string | null | undefined} v */
export function mostrar(campo, v) {
	if (!v) return '(vacío)';
	if (campo !== 'etapa') return v;
	if (v.startsWith('fuera:')) return `Fuera del pipeline (${ESTADO_APP[/** @type {keyof typeof ESTADO_APP} */ (v.slice(6))] ?? v.slice(6)})`;
	return ETAPA_APP[/** @type {keyof typeof ETAPA_APP} */ (v)] ?? v;
}

/** Número de columna (0 = A) → letras. @param {number} i */
export const letra = (i) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

/**
 * @typedef {{ fila: number, clave: string, nombre: string, emails: string[], celdas: Record<string, string>,
 *   canon: Record<Campo | 'evaluacion', string>, region_id: string | null, avisos: string[] }} FilaSheet
 * @typedef {{ encabezado: number, col: Record<string, number>, filas: FilaSheet[], ultimaFila: number, valores: string[][] }} Tabla
 */

/** Clave de una fila: el primer email o el nombre (igual que en la importación). @param {string[]} emails @param {string} nombre */
export const claveFila = (emails, nombre) => 'sheet:' + (emails[0] ?? norm(nombre).replace(/ /g, '-'));

/**
 * Lee los valores de la pestaña (como los devuelve la API de Google) y arma las filas de personas.
 * @param {string[][]} valores
 * @returns {Tabla}
 */
export function leerTabla(valores) {
	const h = valores.findIndex((row) => norm(row?.[0]) === 'region' && (row ?? []).some((c) => norm(c) === 'name'));
	if (h < 0) throw new Error('No encontré la fila de títulos de la tabla (Region … Name …) en la pestaña Latam.');
	const titulos = valores[h].map((c) => norm(c));
	/** @type {Record<string, number>} */
	const col = {};
	for (const [k, re] of Object.entries(COLUMNAS)) { const i = titulos.findIndex((t) => re.test(t)); if (i >= 0) col[k] = i; }
	const faltan = OBLIGATORIAS.filter((k) => !(k in col));
	if (faltan.length) throw new Error(`Al Sheet le faltan columnas que la sincronización necesita: ${faltan.join(', ')}. ¿Cambiaron los títulos?`);

	/** @type {FilaSheet[]} */
	const filas = [];
	let ultimaFila = h + 1;
	for (let i = h + 1; i < valores.length; i++) {
		const row = valores[i] ?? [];
		const celda = (/** @type {string} */ k) => (k in col ? clean(row[col[k]]) : '');
		const nombre = nombreLimpio(celda('nombre'));
		if (!nombre) continue;
		ultimaFila = i + 1;
		const emails = emailsDe(celda('email'));
		const avisos = [];
		const p = paisDe(celda('pais'));
		if (p && 'fuera' in p) avisos.push(`país fuera de la app (${p.fuera})`);
		else if (celda('pais') && !p) avisos.push(`país que no reconozco («${celda('pais')}»)`);
		const pais = p && 'pais' in p ? p.pais : '';
		const etapaTxt = norm(celda('etapa'));
		const etapa = ETAPA_SHEET[/** @type {keyof typeof ETAPA_SHEET} */ (etapaTxt)] ?? '';
		if (etapaTxt && !etapa) avisos.push(`etapa que no reconozco («${celda('etapa')}»)`);
		filas.push({
			fila: i + 1, clave: claveFila(emails, nombre), nombre, emails, avisos,
			celdas: Object.fromEntries(Object.keys(col).map((k) => [k, celda(k)])),
			region_id: p && 'region' in p ? p.region : null,
			canon: {
				etapa, pais, ciudad: ciudadDe(celda('ciudad'), pais), email: emails[0] ?? '', iglesia: celda('iglesia'),
				evaluacion: norm(celda('evaluado')) === 'yes' ? clean(celda('fechaEval')) || 'sí' : ''
			}
		});
	}
	return { encabezado: h + 1, col, filas, ultimaFila, valores };
}

/**
 * @typedef {{ id: number, first_name: string, last_name: string, email: string | null, country: string, region_id: string,
 *   city: string, stage: string | null, assessment_step: number | null, pipeline_status: string, church_id: number | null,
 *   church_name: string | null, church: string | null, is_example?: boolean,
 *   dashboard?: 'si' | 'todavia' | 'anciano', left_on?: string | null, left_note?: string | null }} PersonaApp
 */

/** Lo que dice la app, en el mismo formato que el Sheet. @param {PersonaApp} p @returns {Record<Campo, string>} */
export function canonApp(p) {
	return {
		etapa: p.pipeline_status !== 'active' ? `fuera:${p.pipeline_status}` : p.stage ?? 'miembro',
		pais: p.country ?? '',
		ciudad: p.city ?? '',
		email: (p.email ?? '').toLowerCase().trim(),
		iglesia: clean(p.church ?? p.church_name ?? '')
	};
}

/** ¿Dicen lo mismo? Ciudad e iglesia sin tildes ni mayúsculas. @param {string} campo @param {string | undefined} a @param {string | undefined} b */
export const igual = (campo, a, b) => (campo === 'ciudad' || campo === 'iglesia' ? norm(a) === norm(b) : (a ?? '') === (b ?? ''));

/**
 * Cambio para la ficha de la app cuando el Sheet trae un valor nuevo.
 * Devuelve null (con el motivo) cuando no conviene aplicarlo solo.
 * @param {Campo} campo @param {string} v @param {PersonaApp} p
 * @returns {{ patch: Record<string, unknown>, evento?: string } | { motivo: string }}
 */
export function haciaApp(campo, v, p) {
	const actual = canonApp(p)[campo];
	switch (campo) {
		case 'etapa':
			if (actual.startsWith('fuera:')) return { motivo: 'En la app está fuera del pipeline; el Sheet lo tiene activo.' };
			if (!v) return { motivo: 'El Sheet no tiene etapa.' };
			return { patch: { stage: v, assessment_step: v === 'ass' ? (p.stage === 'ass' ? p.assessment_step ?? 1 : 1) : null },
				evento: `Etapa según el Pipeline Dashboard (Sheet): ${mostrar('etapa', actual)} → ${mostrar('etapa', v)}.` };
		case 'pais': {
			const x = paisDe(v);
			if (!x || !('pais' in x)) return { motivo: 'País que la app no reconoce.' };
			return { patch: { country: x.pais, region_id: x.region } };
		}
		case 'ciudad': return { patch: { city: v } };
		case 'email': return { patch: { email: v } };
		case 'iglesia':
			if (p.church_id) return { motivo: 'Es una iglesia miembro: cambiar el nombre afecta a todos sus pastores. Cambialo en la ficha de la iglesia.' };
			return { patch: { church_name: v } };
	}
}

/**
 * Celdas a escribir en el Sheet para llevar el valor de la app.
 * @param {Campo} campo @param {string} v @param {FilaSheet} fila @param {Tabla} tabla @param {PersonaApp} p
 * @returns {{ celdas: { columna: number, valor: string }[] } | { motivo: string }}
 */
export function haciaSheet(campo, v, fila, tabla, p) {
	const c = tabla.col;
	if (!v) return { motivo: 'En la app está vacío; no borro datos del Sheet.' };
	switch (campo) {
		case 'etapa': {
			const t = ETAPA_A_SHEET[/** @type {keyof typeof ETAPA_A_SHEET} */ (v)];
			if (!t) return { motivo: 'El Sheet no tiene una etapa equivalente (miembro establecido o fuera del pipeline).' };
			return { celdas: [{ columna: c.etapa, valor: t }] };
		}
		case 'pais': {
			const celdas = [{ columna: c.pais, valor: paisEnIngles(v) }];
			if ('subregion' in c && SUBREGION_SHEET[/** @type {keyof typeof SUBREGION_SHEET} */ (p.region_id)])
				celdas.push({ columna: c.subregion, valor: SUBREGION_SHEET[/** @type {keyof typeof SUBREGION_SHEET} */ (p.region_id)] });
			return { celdas };
		}
		case 'ciudad': return { celdas: [{ columna: c.ciudad, valor: v }] };
		case 'email': {
			const otros = fila.emails.filter((e) => e !== fila.canon.email && e !== v);
			return { celdas: [{ columna: c.email, valor: [v, ...otros].join(' / ') }] };
		}
		case 'iglesia': return { celdas: [{ columna: c.iglesia, valor: v }] };
	}
}

/**
 * Fila nueva para agregar una persona de la app al Sheet.
 * @param {PersonaApp} p @param {Tabla} tabla @param {string} hoy AAAA-MM-DD
 */
export function filaNueva(p, tabla, hoy) {
	const a = canonApp(p);
	const c = tabla.col;
	/** @type {{ columna: number, valor: string }[]} */
	const celdas = [
		{ columna: c.nombre, valor: `${p.first_name} ${p.last_name}`.trim() },
		{ columna: c.email, valor: a.email },
		{ columna: c.pais, valor: paisEnIngles(a.pais) },
		{ columna: c.ciudad, valor: a.ciudad },
		{ columna: c.etapa, valor: ETAPA_A_SHEET[/** @type {keyof typeof ETAPA_A_SHEET} */ (a.etapa)] ?? '' },
		{ columna: c.iglesia, valor: a.iglesia }
	];
	if ('region' in c) celdas.push({ columna: c.region, valor: 'Latam' });
	if ('subregion' in c) celdas.push({ columna: c.subregion, valor: SUBREGION_SHEET[/** @type {keyof typeof SUBREGION_SHEET} */ (p.region_id)] ?? '' });
	if ('alta' in c) celdas.push({ columna: c.alta, valor: hoy });
	return celdas.filter((x) => x.valor);
}
