// Prueba de vacaciones, regla de silencio y resumen de vuelta con DATOS INVENTADOS. Uso (desde app): node scripts/probar-vacaciones.mjs
import assert from 'node:assert/strict';
import { alertasDe } from '#lib/alertas.js';
import { planificar, enVacaciones, correr, emailVuelta } from '#lib/server/recordatorios.js';

const D = (/** @type {string} */ s) => new Date(s + 'T12:00:00Z');
const vac = { desde: '2027-01-01', hasta: '2027-01-31' };
const p = { id: 1, first_name: 'Ana', last_name: 'Ejemplo', email: 'ana@ejemplo.test', region_id: 'cs', stage: 'rec', pipeline_status: 'active', next_action: 'Crear la cuenta', action_owner: 'planter', due_date: '2027-01-31', last_contact_on: '2026-12-22' };
const contacto = (/** @type {string} */ hoy, /** @type {any} */ v) => alertasDe(p, D(hoy), v).some((a) => a.tipo === 'contacto');

// «sin contacto»: sin vacaciones avisa el 7/1; con vacaciones, los días de enero no cuentan
assert.equal(contacto('2027-01-07', null), true);
for (const d of ['2027-01-07', '2027-01-31', '2027-02-01', '2027-02-06']) assert.equal(contacto(d, vac), false, d);
assert.equal(contacto('2027-02-07', vac), true);
assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-31', '2027-02-01'].map((d) => enVacaciones({ vacaciones: vac }, d)), [false, true, true, false]);

// recordatorios: sin la regla, al día siguiente y a los 8; con la regla, a los 7 y 14
const kind = (/** @type {string} */ hoy, /** @type {any} */ aj) => planificar({ personas: [p], enviados: [], ajustes: aj }, hoy)[0]?.kind ?? null;
const sil = { silencio: true, silencio_desde: '2027-02-01' };
assert.deepEqual(['2027-01-28', '2027-02-01', '2027-02-08'].map((d) => kind(d, {})), ['antes', 'vencido', 'vencido2']);
assert.deepEqual(['2027-01-28', '2027-02-01', '2027-02-06', '2027-02-07', '2027-02-13', '2027-02-14'].map((d) => kind(d, sil)), ['antes', null, null, 'vencido', 'vencido', 'vencido2']);

// corrida: qué sale cada lunes
/** @param {string} hoy @param {boolean} [ya] */
async function corrida(hoy, ya = false) {
	/** @type {string[]} */ const envios = [], rpcs = [];
	const f = globalThis.fetch;
	globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ _, /** @type {any} */ o) => { envios.push(JSON.parse(o.body).subject); return new Response('{"id":"x"}'); });
	const db = { rpc: async (/** @type {string} */ n) => { rpcs.push(n); return { data: n === 'recordatorios_estado' ? { ajustes: { activos: true, reporte: true, vacaciones: vac, ...sil }, personas: [], enviados: [] } : n === 'resumen_vuelta' ? { ...vac, enviado: ya, recordatorios: 3, mensajes: [], decisiones: [], hechos: [] } : n === 'silencio_pausar' ? 0 : null, error: null }; } };
	try { await correr(/** @type {any} */ (db), { token: 't', clave: 'c', from: 'a@ejemplo.test', app: 'https://ejemplo.test', hoy }); } finally { globalThis.fetch = f; }
	return { envios: envios.map((x) => x.slice(0, 10)), pausa: rpcs.includes('silencio_pausar') };
}
assert.deepEqual(await corrida('2026-12-28'), { envios: ['Trabados y'], pausa: false });
assert.deepEqual(await corrida('2027-01-11'), { envios: [], pausa: false });
assert.deepEqual(await corrida('2027-02-01'), { envios: ['Tu vuelta:'], pausa: true });
assert.deepEqual(await corrida('2027-02-08', true), { envios: ['Trabados y'], pausa: true });

const e = emailVuelta({ ...vac, recordatorios: 3, mensajes: ['Beto'], decisiones: [{ titulo: '<b>x</b>', nombre: 'Ana', urgente: true }], hechos: [] }, { personas: [{ ...p, action_owner: 'coordinator', due_date: '2027-02-01' }] }, '2027-02-01', 'https://ejemplo.test');
assert.ok(!e.html.includes('<b>x</b>') && e.texto.includes('Ana Ejemplo: Crear la cuenta'));
console.log('Todo bien.');
