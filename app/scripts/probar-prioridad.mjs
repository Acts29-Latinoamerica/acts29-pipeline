// Prueba del orden de «Tus tareas» con DATOS INVENTADOS. Uso (desde app): node scripts/probar-prioridad.mjs
import assert from 'node:assert/strict';
import { ordenarTareas } from '#lib/prioridad.js';
const P = (/** @type {number} */ id, /** @type {string} */ stage, /** @type {string | null} */ due_date, next_action = 'Tarea ' + id, assessment_step = null) => /** @type {any} */ ({ id, first_name: 'P' + id, last_name: 'Ejemplo', city: 'X', stage, assessment_step, next_action, due_date });
const r = ordenarTareas([
	P(1, 'rec', '2026-12-01'), P(2, 'c1', '2026-12-20'), P(3, 'ass', '2026-12-20', 'x', 3), P(4, 'rec', null), P(5, 'ass', '2027-01-20', 'y', 2),
	P(6, 'rec', '2027-02-01', 'Ver si respondió'), P(7, 'ass', '2027-02-01', 'Ver si respondió', 1), P(8, 'rec', '2026-12-27'), P(9, 'rec', '2026-12-26'),
	P(10, 'ent', null, 'Pasantía en curso (formulario 1/1)'), P(11, 'ent', null, 'Pasantía en curso (formulario 2/1)'), P(12, 'rec', '2026-12-23')
], { mensajes: [{ person_id: 4, created_at: '2026-12-20T10:00:00Z' }], evaluaciones: [{ person_id: 5, fecha: '2027-01-15' }, { person_id: 1, fecha: '2026-11-01' }] }, '2026-12-22');
const ver = Object.fromEntries(r.map((s) => [s.id, s.grupos.map((g) => g.items.map((i) => i.id))]));
assert.deepEqual(ver, { ahora: [[4], [5], [2], [3], [1], [12]], semana: [[9], [8]], luego: [[7, 6]], seguimiento: [[10, 11]] });
assert.deepEqual(r[0].grupos[0].items[0].motivo, { es: 'Te escribió hace {n} d y espera respuesta', vars: { n: 2 }, urge: true });
assert.deepEqual(ordenarTareas([], { mensajes: [], evaluaciones: [] }, '2026-12-22'), []);
console.log('Todo bien.');
