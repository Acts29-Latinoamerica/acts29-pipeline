// Reglas de las copias de seguridad (sin conexiones, para poder probarlas solas).

/** Copias que quedan siempre (las más nuevas); de las anteriores queda la primera de cada mes. */
export const QUEDAN = 30;
/** Nombre del archivo con la hora de Uruguay: pipeline-a29_2026-12-11_0330.json.gz @param {Date} d */
export function nombreCopia(d) {
	const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
		timeZone: 'America/Montevideo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
	}).formatToParts(d).map((x) => [x.type, x.value]));
	return `pipeline-a29_${p.year}-${p.month}-${p.day}_${p.hour}${p.minute}.json.gz`;
}

/**
 * Qué copias van a la papelera: quedan las QUEDAN más nuevas y, de las anteriores, la primera de cada mes.
 * @param {{ id: string, createdTime: string }[]} archivos
 * @returns {string[]} ids para la papelera
 */
export function copiasViejas(archivos) {
	const orden = [...archivos].sort((a, b) => Date.parse(b.createdTime) - Date.parse(a.createdTime));
	const viejas = orden.slice(QUEDAN);
	/** @type {Map<string, { id: string, createdTime: string }>} */ const primeraDelMes = new Map();
	for (const f of viejas) {
		const mes = f.createdTime.slice(0, 7);
		const ya = primeraDelMes.get(mes);
		if (!ya || Date.parse(f.createdTime) < Date.parse(ya.createdTime)) primeraDelMes.set(mes, f);
	}
	const guardar = new Set([...primeraDelMes.values()].map((f) => f.id));
	return viejas.filter((f) => !guardar.has(f.id)).map((f) => f.id);
}
