// Prueba de las alertas del pipeline (src/lib/alertas.js) con DATOS INVENTADOS.
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-alertas.mjs
// Sin PGLITE prueba solo la regla; con PGLITE además prueba la migración de pipeline_since.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { alertasDe } from '../src/lib/alertas.js';

const HOY = new Date('2026-11-28T12:00:00Z');
let ok = 0;
const prueba = async (/** @type {string} */ n, /** @type {() => any} */ f) => { await f(); ok++; console.log('  ✓', n); };
const tipos = (/** @type {any} */ p) => alertasDe(p, HOY).map((a) => a.tipo).sort();

await prueba('sin datos de fechas no inventa alertas', () => assert.deepEqual(tipos({ stage: 'ass' }), []));
await prueba('acción vencida', () => assert.deepEqual(tipos({ stage: 'ent', due_date: '2026-11-20' }), ['vencida']));
await prueba('Reclutamiento: cuenta desde que entró al pipeline (más de 30 días)', () => {
	assert.deepEqual(tipos({ stage: 'rec', pipeline_since: '2026-10-01' }), ['etapa']);
	assert.deepEqual(tipos({ stage: 'rec', pipeline_since: '2026-11-10' }), []);
});
await prueba('otras etapas: solo si se sabe desde cuándo están (stage_since)', () => {
	assert.deepEqual(tipos({ stage: 'ass', pipeline_since: '2026-10-01' }), []);
	assert.deepEqual(tipos({ stage: 'ass', stage_since: '2026-07-01', pipeline_since: '2026-07-01' }), ['etapa']);
	assert.deepEqual(tipos({ stage: 'c1', stage_since: '2026-08-01' }), []);
});
await prueba('más de 18 meses en el pipeline sin llegar a Cohort 2; en Cohort 2 no avisa', () => {
	assert.ok(tipos({ stage: 'c1', pipeline_since: '2024-11-01' }).includes('pipeline'));
	assert.deepEqual(tipos({ stage: 'c2', pipeline_since: '2020-01-01' }), []);
});
await prueba('sin contacto hace más de 15 días', () => {
	assert.deepEqual(tipos({ stage: 'ent', last_contact_on: '2026-11-01' }), ['contacto']);
	assert.deepEqual(tipos({ stage: 'ent', last_contact_on: '2026-11-20' }), []);
});
await prueba('fuera del pipeline o miembro establecido: nada', () => {
	assert.deepEqual(tipos({ stage: 'rec', pipeline_status: 'archived', due_date: '2020-01-01' }), []);
	assert.deepEqual(tipos({ stage: null, due_date: '2020-01-01' }), []);
});

const dir = process.env.PGLITE;
if (dir) {
	const { PGlite } = await import(pathToFileURL(createRequire(dir + '/package.json').resolve('@electric-sql/pglite')).href);
	const MIG = new URL('../supabase/migrations/', import.meta.url);
	const db = new PGlite();
	await db.exec(`create role anon; create role authenticated; create schema auth;
	  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
	  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
	  create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);`);
	const todas = readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj') && !x.includes('mi_cuenta')).sort();
	for (const f of todas.filter((x) => !x.includes('alertas'))) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
	await db.exec(`insert into public.people (first_name, last_name, region_id, country, city, stage, is_example) values
	  ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Salto', 'rec', true), ('Beto', 'Ejemplo', 'cs', 'Chile', 'Talca', 'ent', true);
	  insert into public.person_events (person_id, occurred_on, kind, summary)
	  select id, '2025-03-01', 'stage', 'Entró al Pipeline Dashboard (Sheet).' from public.people where first_name = 'Ana';`);
	for (const f of todas.filter((x) => x.includes('alertas'))) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
	await prueba('migración: pipeline_since sale del alta en el Sheet; si no hay, del día en que se creó la ficha', async () => {
		const r = /** @type {any[]} */ ((await db.query(`select first_name, pipeline_since::text d from public.people order by 1`)).rows);
		assert.equal(r[0].d, '2025-03-01');
		assert.equal(r[1].d, new Date().toISOString().slice(0, 10));
	});
}
console.log(`\n${ok} pruebas pasaron.`);
