// Prueba de las fichas editables (mover de etapa, próxima acción, editar datos) con
// DATOS INVENTADOS, en Postgres en memoria (PGlite) con las migraciones reales.
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-fichas.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const dir = process.env.PGLITE;
if (!dir) { console.error('Falta PGLITE=<carpeta con @electric-sql/pglite instalado>'); process.exit(1); }
const { PGlite } = await import(pathToFileURL(createRequire(dir + '/package.json').resolve('@electric-sql/pglite')).href);
const MIG = new URL('../supabase/migrations/', import.meta.url);
const ADMIN = '00000000-0000-4000-8000-00000000ad01';
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('prueba.uid', true), '')::uuid $$;
  create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);`);
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj') && !x.includes('mi_cuenta')).sort()) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
await db.exec(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@ejemplo.test'); insert into public.user_roles (user_id, role) values ('${ADMIN}', 'admin');
  insert into public.people (first_name, last_name, region_id, country, city, email, stage, next_action, action_owner, due_date, is_example)
  values ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ana@ejemplo.test', 'rec', 'Llamarla (ejemplo)', 'coordinator', '2026-11-20', true);`);

const q = async (/** @type {string} */ s, /** @type {any[]} */ a = []) => /** @type {any[]} */ ((await db.query(s, a)).rows);
const ana = async () => (await q(`select * from public.people where first_name in ('Ana', 'Anabel')`))[0];
const historial = async () => (await q(`select summary from public.person_events order by id`)).map((x) => x.summary);
const como = (/** @type {boolean} */ admin) => db.exec(`set prueba.uid = '${admin ? ADMIN : ''}'`);
let ok = 0;
const prueba = async (/** @type {string} */ n, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', n); };
const id = (await ana()).id;

await prueba('sin rol admin no se puede mover de etapa, cambiar la acción ni editar', async () => {
	await como(false);
	await assert.rejects(() => q(`select public.mover_etapa($1, 'ass')`, [id]), /Solo un administrador/);
	await assert.rejects(() => q(`select public.registrar_accion($1, true, null, 'x', 'coordinator', '2026-12-01')`, [id]), /Solo un administrador/);
	await assert.rejects(() => q(`select public.editar_ficha($1, '{"city":"x"}')`, [id]), /Solo un administrador/);
	await como(true);
});
await prueba('mover de etapa: Assessment paso 1 por defecto, fecha de etapa y historial', async () => {
	await q(`select public.mover_etapa($1, 'ass', null, 'mandó la aplicación (ejemplo)')`, [id]);
	const a = await ana();
	assert.equal(a.stage, 'ass'); assert.equal(a.assessment_step, 1); assert.ok(a.stage_since);
	assert.match((await historial()).at(-1), /Reclutamiento → Assessment \(paso 1\)\. mandó la aplicación/);
});
await prueba('cambiar solo el paso de Assessment; el paso fuera de Assessment se rechaza', async () => {
	await q(`select public.mover_etapa($1, 'ass', 3)`, [id]);
	assert.equal((await ana()).assessment_step, 3);
	assert.match((await historial()).at(-1), /paso 1\) → Assessment \(paso 3\)/);
	await assert.rejects(() => q(`select public.mover_etapa($1, 'c1', 2)`, [id]), /solo existe en Assessment/);
	await q(`select public.mover_etapa($1, 'c1')`, [id]);
	assert.equal((await ana()).assessment_step, null);
});
await prueba('mover a la misma etapa no ensucia el historial', async () => {
	const n = (await historial()).length;
	await q(`select public.mover_etapa($1, 'c1')`, [id]);
	assert.equal((await historial()).length, n);
});
await prueba('marcar hecho: queda «Hecho: …» en el historial y se carga la siguiente con responsable y fecha', async () => {
	await q(`select public.registrar_accion($1, true, 'hablamos por WhatsApp (ejemplo)', 'Revisar formularios (ejemplo)', 'planter', '2026-12-02')`, [id]);
	const a = await ana();
	assert.equal(a.next_action, 'Revisar formularios (ejemplo)'); assert.equal(a.action_owner, 'planter'); assert.ok(a.last_contact_on);
	assert.match((await historial()).at(-1), /^Hecho: Llamarla \(ejemplo\)\. hablamos por WhatsApp/);
	await assert.rejects(() => q(`select public.registrar_accion($1, false, null, '  ', 'planter', '2026-12-02')`, [id]), /texto, responsable y fecha/);
});
await prueba('editar datos: cambia solo lo pedido, el email en minúsculas y el historial dice qué campos (no los valores)', async () => {
	await q(`select public.editar_ficha($1, $2::jsonb)`, [id, JSON.stringify({ first_name: 'Anabel', email: 'ANABEL@Ejemplo.test', whatsapp: '+598 0000 (ejemplo)', city: 'Montevideo' })]);
	const a = await ana();
	assert.equal(a.first_name, 'Anabel'); assert.equal(a.email, 'anabel@ejemplo.test'); assert.equal(a.whatsapp, '+598 0000 (ejemplo)'); assert.equal(a.last_name, 'Ejemplo');
	const h = (await historial()).at(-1);
	assert.match(h, /^Datos editados: /); assert.ok(!/0000|anabel/i.test(h), 'el historial no copia datos personales'); assert.ok(!/ciudad/.test(h), 'la ciudad no cambió');
});
await prueba('editar datos: país y región van juntos; campos no permitidos se rechazan; el nombre no queda vacío', async () => {
	await q(`select public.editar_ficha($1, $2::jsonb)`, [id, JSON.stringify({ country: 'Chile', region_id: 'cs', city: 'Santiago' })]);
	assert.equal((await ana()).country, 'Chile');
	await assert.rejects(() => q(`select public.editar_ficha($1, '{"country":"Perú"}')`, [id]), /van juntos/);
	await assert.rejects(() => q(`select public.editar_ficha($1, '{"stage":"c2"}')`, [id]), /no se pueden editar/);
	await assert.rejects(() => q(`select public.editar_ficha($1, '{"first_name":" "}')`, [id]), /no puede quedar vacío/);
});
await prueba('fuera del pipeline no se mueve de etapa', async () => {
	await q(`select public.registrar_salida($1, 'pausa')`, [id]);
	await assert.rejects(() => q(`select public.mover_etapa($1, 'c2')`, [id]), /fuera del pipeline/);
});

// ---------- evaluaciones presenciales: recomendación ----------
await db.exec(`insert into public.people (first_name, last_name, region_id, country, city, stage, assessment_step, is_example) values
  ('Beto', 'Ejemplo', 'cs', 'Chile', 'Talca', 'ass', 3, true), ('Ceci', 'Ejemplo', 'cs', 'Chile', 'Talca', 'ass', 3, true), ('Dani', 'Ejemplo', 'cs', 'Chile', 'Talca', 'ass', 2, true);
  insert into public.assessment_events (city, country, region_id, start_date, end_date, status, is_example) values ('Ciudad Ejemplo', 'Chile', 'cs', '2026-11-20', '2026-11-21', 'done', true);
  insert into public.assessment_event_applicants (event_id, person_id) select (select max(id) from public.assessment_events), id from public.people where first_name in ('Beto', 'Ceci');`);
const evId = (await q(`select max(id) id from public.assessment_events`))[0].id;
const per = async (/** @type {string} */ n) => (await q(`select * from public.people where first_name = '${n}'`))[0];
await prueba('evaluación nueva: trae el checklist y la logística por defecto', async () => {
	const [e] = await q(`select checklist, logistica from public.assessment_events where id = ${evId}`);
	assert.equal(e.checklist.length, 6); assert.equal(e.logistica[0].n, 'Reserva del lugar');
});
await prueba('recomendado con condiciones → Cohort 1, condiciones guardadas e historial', async () => {
	const b = await per('Beto');
	await q(`select public.registrar_recomendacion($1, $2, 'recommended_with_conditions', 'Mentoría por un año (ejemplo)', true, null)`, [evId, b.id]);
	const x = await per('Beto');
	assert.equal(x.stage, 'c1'); assert.equal(x.recommendation, 'recommended_with_conditions'); assert.match(x.recommendation_conditions, /Mentoría/);
	assert.ok((await q(`select summary from public.person_events where person_id = ${b.id}`)).some((e) => /Ciudad Ejemplo.*con condiciones/.test(e.summary)));
	assert.equal((await q(`select recommendation from public.assessment_event_applicants where person_id = ${b.id}`))[0].recommendation, 'recommended_with_conditions');
});
await prueba('no recomendado → sale del pipeline con fecha de reevaluación', async () => {
	const c = await per('Ceci');
	await q(`select public.registrar_recomendacion($1, $2, 'not_recommended', null, true, '2027-06-01')`, [evId, c.id]);
	const x = await per('Ceci');
	assert.equal(x.pipeline_status, 'not_recommended');
	assert.ok(String(x.reevaluation_date).includes('2027'));
});
await prueba('no se registra a quien no está en la lista de esa evaluación', async () => {
	const d = await per('Dani');
	await assert.rejects(() => q(`select public.registrar_recomendacion($1, $2, 'recommended')`, [evId, d.id]), /no está en la lista/);
	await como(false);
	await assert.rejects(() => q(`select public.registrar_recomendacion($1, $2, 'recommended')`, [evId, d.id]), /Solo un administrador/);
	await como(true);
});

console.log(`\n${ok} pruebas pasaron.`);
