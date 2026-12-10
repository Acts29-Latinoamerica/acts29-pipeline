// §9b Actividades: tipos, y cómo leer y armar los nombres de las carpetas del Drive de eventos.
import { COUNTRY_REGION, RG } from './catalog.js';

/** Tipos de actividad (los mismos valores que la base). */
export const TIPOS_ACT = /** @type {const} */ ([
	['conference', 'Conferencia'], ['training', 'Entrenamiento'], ['retreat', 'Retiro'], ['cohort_meeting', 'Encuentro de cohort'],
	['acts_en_tu_ciudad', 'Acts en tu ciudad'], ['simeon_trust', 'Taller Simeon Trust'], ['rlt_meeting', 'Reunión del RLT'],
	['appointment', 'Nombramiento'], ['internship', 'Pasantía'], ['residency', 'Residencia pastoral'], ['assessment', 'Evaluación presencial'],
	['visit', 'Visita a la región'], ['other', 'Otra']
]);
export const TIPO_ACT = /** @type {Record<string, string>} */ (Object.fromEntries(TIPOS_ACT));
export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// sin tildes, sin mayúsculas y con la puntuación como espacio («Argentina, Buenos Aires»); el guion separador se respeta
const n = (/** @type {string} */ s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[,;.()_/]+/g, ' ').replace(/\s*-\s*/g, ' - ').replace(/\s+/g, ' ').trim();

/** Palabras clave del tipo (en el orden en que se buscan). */
const CLAVES_TIPO = /** @type {[RegExp, string][]} */ ([
	[/\bacts en tu ciudad\b|\baetc\b/, 'acts_en_tu_ciudad'],
	[/\bsimeon ?(trust)?\b|\bcst\b/, 'simeon_trust'],
	[/\brlt\b/, 'rlt_meeting'],
	[/\bassessment\b|\bevaluacion(es)?\b/, 'assessment'],
	[/\bnombramiento\b/, 'appointment'],
	[/\bconferencia\b|\bconference\b/, 'conference'],
	[/\bretiro\b/, 'retreat'],
	[/\bcohort\b|\bcohorte\b/, 'cohort_meeting'],
	[/\bpasantia\b/, 'internship'],
	[/\bresidencia\b/, 'residency'],
	[/\bentrenamiento\b|\btaller\b|\bcapacitacion\b/, 'training']
]);

/** Países y sus variantes (como aparecen en las carpetas). */
const VARIANTES = /** @type {[string, string][]} */ ([
	['rep dom', 'República Dominicana'], ['republica dominicana', 'República Dominicana'], ['dominicana', 'República Dominicana'], ['rd', 'República Dominicana'],
	['mexico', 'México'], ['mx', 'México'], ['peru', 'Perú'], ['panama', 'Panamá'], ['haiti', 'Haití'], ['puerto rico', 'Puerto Rico'],
	['el salvador', 'El Salvador'], ['costa rica', 'Costa Rica'], ['trinidad', 'Trinidad y Tobago'], ['guayana francesa', 'Guayana Francesa'],
	// abreviaturas que aparecen en el Archivo 2018-2023
	['guate', 'Guatemala'], ['guat', 'Guatemala'], ['gua', 'Guatemala'], ['col', 'Colombia'], ['cdmx', 'México'], ['arg', 'Argentina'], ['uru', 'Uruguay'],
	...Object.keys(COUNTRY_REGION).map((c) => /** @type {[string, string]} */ ([n(c), c]))
]).sort((a, b) => b[0].length - a[0].length);

const MES_ABR = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Ciudades que identifican el país aunque el nombre no lo diga («2023 Abril - Medellin», «CDMX»). */
const CIUDAD_PAIS = /** @type {[string, string, string][]} */ ([
	...Object.values(RG).flatMap((r) => Object.entries(/** @type {any} */ (r).cities ?? {}).flatMap(([pais, cs]) => Object.keys(/** @type {any} */ (cs)).map((c) => /** @type {[string, string, string]} */ ([n(c), c, pais])))),
	['cdmx', 'Ciudad de México', 'México'], ['barranquilla', 'Barranquilla', 'Colombia'], ['bucaramanga', 'Bucaramanga', 'Colombia'], ['cartagena', 'Cartagena', 'Colombia']
]).sort((a, b) => b[0].length - a[0].length);

/**
 * Lee el nombre de una carpeta de actividad («Oct - Retiro Uruguay», «03 Mar - Colombia Cali»,
 * «4 - Honduras Acts en tu Ciudad», «12 - Diciembre»…).
 * @param {string} nombre @param {number | null} anio
 */
export function leerCarpeta(nombre, anio) {
	// en el Archivo los nombres empiezan con el año («2019 - Enero - Rep Dom»): se usa como año y se saca
	const conAnio = n(nombre).match(/^((?:19|20)\d{2})\b\s*-?\s*/);
	if (conAnio) anio = +conAnio[1];
	const t = conAnio ? n(nombre).slice(conAnio[0].length).replace(/^-\s*/, '') : n(nombre);
	// mes: número al principio (1–12) o nombre / abreviatura del mes
	let mes = null;
	const num = t.match(/^(\d{1,2})\b/);
	if (num && +num[1] >= 1 && +num[1] <= 12) mes = +num[1];
	if (!mes) {
		const i = MES_ABR.findIndex((m) => new RegExp(`\\b${m}[a-z]*\\b`).test(t.split(' - ')[0] ?? t));
		if (i >= 0) mes = i + 1;
	}
	if (!mes) { const i = MES_ABR.findIndex((m) => new RegExp(`\\b${m}[a-z]*\\b`).test(t)); if (i >= 0 && /^(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)/.test(t)) mes = i + 1; }
	// resto del nombre (después del guion)
	const resto = (t.includes(' - ') ? t.split(' - ').slice(1).join(' - ') : t.replace(/^\d{1,2}\s*/, '')).trim();
	const soloMes = !!mes && MESES.some((m) => n(m) === resto);

	// país
	let pais = null, palabraPais = '';
	for (const [v, c] of VARIANTES) if (new RegExp(`(^|\\s)${v.replace(/\s/g, '\\s')}(\\s|$)`).test(resto)) { pais = c; palabraPais = v; break; }
	// tipos
	const tipos = [...new Set(CLAVES_TIPO.filter(([r]) => r.test(resto)).map(([, k]) => k))];
	// ciudad: lo que queda después del país, sin palabras de tipo ni de mes
	let ciudad = null;
	if (pais) {
		const despues = resto.split(palabraPais)[1] ?? '';
		const limpio = CLAVES_TIPO.reduce((s, [r]) => s.replace(new RegExp(r.source, 'g'), ' '), despues).replace(/\by\b/g, ' ').replace(/\s+/g, ' ').trim();
		if (limpio && limpio.split(' ').length <= 3 && !/^\d/.test(limpio)) ciudad = limpio.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
		// ciudades del catálogo aunque estén antes del país
		const cat = /** @type {any} */ (RG[COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (pais)]])?.cities?.[pais] ?? {};
		for (const c of Object.keys(cat)) if (resto.includes(n(c))) ciudad = c;
	}
	// sin país pero con una ciudad conocida: la ciudad dice el país
	if (!pais || (palabraPais === 'cdmx')) for (const [v, c, p] of CIUDAD_PAIS) if (new RegExp(`(^|\\s)${v}(\\s|$)`).test(resto)) { pais = p; ciudad = c; break; }
	const region = pais ? COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (pais)] : null;
	/** @type {string[]} */
	const faltan = [];
	if (soloMes) faltan.push('Es una carpeta de mes: se revisan sus subcarpetas');
	else {
		if (!mes) faltan.push('mes');
		if (!pais) faltan.push('país');
		// solo mes y país («Ago - Colombia»): es un viaje del equipo a la región (decisión del 28 nov 2026)
		if (!tipos.length && !pais) faltan.push('tipo');
		if (tipos.length > 1) faltan.push('tiene dos tipos: elegir uno o separarla');
	}
	const tipo = tipos.length ? tipos[0] : pais ? 'visit' : 'other';
	return {
		mes, pais, region, ciudad, tipos, tipo, soloMes, faltan,
		fecha: anio && mes ? `${anio}-${String(mes).padStart(2, '0')}-01` : null,
		titulo: tituloDe(tipo, ciudad ?? pais ?? '', pais),
		estado: /** @type {'listo'|'revisar'} */ (!soloMes && mes && pais && tipos.length <= 1 ? 'listo' : 'revisar')
	};
}

/** Título sugerido: «Retiro · Montevideo», «Acts en tu ciudad · Honduras». @param {string} tipo @param {string} lugar @param {string | null} [pais] */
export function tituloDe(tipo, lugar, pais) {
	const t = TIPO_ACT[tipo] ?? 'Actividad';
	return lugar ? `${t} · ${lugar}${pais && lugar !== pais ? `, ${pais}` : ''}` : t;
}

/** Nombre de carpeta nueva, con el mismo formato del Drive: «MM - País Ciudad Tipo». @param {{ start_date: string, country: string, city: string, type: string }} a */
export function nombreCarpeta(a) {
	const mm = a.start_date.slice(5, 7);
	const ciudad = a.city && n(a.city) !== n(a.country) ? a.city.trim() : '';
	return `${mm} - ${a.country} ${ciudad} ${TIPO_ACT[a.type] ?? ''}`.replace(/\s+/g, ' ').trim();
}

/**
 * Elige una carpeta existente del año (o del mes) que corresponda al evento para no duplicar en Drive.
 * @param {{ id: string, name: string, mes?: number | null }[]} carpetas
 * @param {{ anio: number, mes: number, pais: string, tipo: string, nombre: string, usadas?: Set<string> }} o
 * @returns {string | null}
 */
export function elegirCarpetaExistente(carpetas, { anio, mes, pais, tipo, nombre, usadas = new Set() }) {
	const buscado = nombre.trim().toLowerCase();
	const exacta = carpetas.find((c) => c.name.trim().toLowerCase() === buscado);
	if (exacta) return exacta.id;
	const candidatas = carpetas
		.map((c) => {
			const p = leerCarpeta(c.name, anio);
			return { id: c.id, mes: p.mes ?? c.mes ?? null, pais: p.pais, tipos: p.tipos, soloMes: p.soloMes };
		})
		.filter((c) => !c.soloMes && c.mes === mes && c.pais === pais);
	const libreMismoTipo = candidatas.find((c) => !usadas.has(c.id) && c.tipos.includes(tipo));
	if (libreMismoTipo) return libreMismoTipo.id;
	const libre = candidatas.find((c) => !usadas.has(c.id));
	if (libre) return libre.id;
	const mismoTipo = candidatas.find((c) => c.tipos.includes(tipo));
	return mismoTipo ? mismoTipo.id : null;
}
