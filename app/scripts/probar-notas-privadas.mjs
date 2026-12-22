// Prueba de las notas de bots privadas con DATOS INVENTADOS, en Postgres en memoria (PGlite).
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-notas-privadas.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { STUBS } from './stubs-supabase.mjs';

const dir = process.env.PGLITE;
if (!dir) { console.error('Falta PGLITE=<carpeta con @electric-sql/pglite instalado>'); process.exit(1); }
const req = createRequire(dir + '/package.json');
const { PGlite } = await import(pathToFileURL(req.resolve('@electric-sql/pglite')).href);
const { pgcrypto } = await import(pathToFileURL(req.resolve('@electric-sql/pglite/contrib/pgcrypto')).href);
const MIG = new URL('../supabase/migrations/', import.meta.url);
const NUEVA = '20261222180000_notas_de_bots_privadas.sql';
const U = { admin: 1, direction: 2, region_leader: 3, evaluator: 4, member: 5 };
const uid = (/** @type {number} */ n) => `00000000-0000-4000-8000-00000000000${n}`;
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(STUBS('token-de-prueba') + 'create schema extensions; create extension pgcrypto schema extensions; grant usage on schema auth, extensions to authenticated;');
const archivos = readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj')).sort();
for (const f of archivos.filter((x) => x < NUEVA)) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));

for (const [rol, n] of Object.entries(U)) await db.exec(`insert into auth.users (id, email) values ('${uid(n)}', '${rol}@ejemplo.test');
  insert into public.user_roles (user_id, role, region_id) values ('${uid(n)}', '${rol}', ${rol === 'region_leader' ? "'cs'" : 'null'});`);
const LLAVE = 'a29_' + 'ab'.repeat(24);
await db.exec(`insert into public.people (first_name, last_name, region_id, country, city, stage) values ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ass');
  insert into public.bot_keys (nombre, nivel, huella, pista) values ('Bot_1%', 'escritura', encode(extensions.digest('${LLAVE}', 'sha256'), 'hex'), 'abab');
  insert into public.person_events (person_id, kind, summary) values (1, 'stage', 'Etapa: Reclutamiento → Assessment (paso 1).'), (1, 'note', 'Nota de una persona (ejemplo)'), (1, 'note', 'BotX1Z: no es un bot (ejemplo)');`);
const bot = (/** @type {string} */ h, /** @type {any} */ a) => db.query('select public.bot_herramienta($1, $2, $3)', [LLAVE, h, a]);
await bot('agregar_nota', { id: 1, texto: 'nota vieja del bot (ejemplo)' });

/** Lo que lee cada rol, pasando por RLS @param {keyof typeof U} rol @returns {Promise<string[]>} */
async function lee(rol) {
	await db.exec(`set prueba.uid = '${uid(U[rol])}'; set role authenticated;`);
	try { return (await db.query('select summary from public.person_events order by id')).rows.map((/** @type {any} */ x) => x.summary); }
	finally { await db.exec(`reset role; set prueba.uid = '';`); }
}
let ok = 0;
const prueba = async (/** @type {string} */ n, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', n); };

await prueba('antes del cambio, el equipo leía la nota del bot', async () => {
	for (const r of /** @type {const} */ (['direction', 'region_leader', 'evaluator'])) assert.ok((await lee(r)).some((x) => x.includes('nota vieja')), r);
});
await db.exec(readFileSync(new URL(NUEVA, MIG), 'utf8'));
await bot('agregar_nota', { id: 1, texto: 'nota nueva del bot (ejemplo)' });
await bot('guardar_resumen', { id: 1, resumen_biografico: 'Resumen inventado' });
await prueba('el administrador lee todo: 3 comunes y 3 del bot', async () => assert.equal((await lee('admin')).length, 6));
await prueba('Dirección, líderes y evaluadores leen solo las 3 comunes', async () => {
	for (const r of /** @type {const} */ (['direction', 'region_leader', 'evaluator'])) {
		const l = await lee(r);
		assert.equal(l.length, 3, r); assert.ok(!l.some((x) => /del bot|con IA/.test(x)), r);
	}
});
await prueba('Dirección no puede cambiar, borrar ni destapar una nota privada', async () => {
	await db.exec(`set prueba.uid = '${uid(U.direction)}'; set role authenticated;`);
	const u = await db.query(`update public.person_events set solo_coordinador = false where summary like '%del bot%'`);
	const d = await db.query(`delete from public.person_events where summary like '%del bot%'`);
	await db.exec(`reset role; set prueba.uid = '';`);
	assert.equal(u.affectedRows, 0); assert.equal(d.affectedRows, 0);
});
await prueba('Dirección sigue anotando en el historial', async () => {
	await db.exec(`set prueba.uid = '${uid(U.direction)}'; set role authenticated;`);
	try { await db.query(`insert into public.person_events (person_id, kind, summary, created_by) values (1, 'note', 'De Dirección (ejemplo)', '${uid(U.direction)}')`); }
	finally { await db.exec(`reset role; set prueba.uid = '';`); }
	assert.equal((await lee('evaluator')).length, 4);
});
await db.exec(readFileSync(new URL('20261222200000_confidencial_solo_coordinador.sql', MIG), 'utf8'));
await db.exec(`insert into public.person_confidential (person_id, notas) values (1, array['Dato confidencial inventado'])`);
await prueba('lo confidencial, las llaves y el registro de los bots los lee solo el administrador', async () => {
	for (const r of /** @type {const} */ (['admin', 'direction', 'region_leader', 'evaluator', 'member'])) {
		await db.exec(`set prueba.uid = '${uid(U[r])}'; set role authenticated;`);
		const n = [];
		try { for (const t of ['person_confidential', 'bot_keys', 'bot_log']) n.push((await db.query(`select * from public.${t}`)).rows.length); }
		finally { await db.exec(`reset role; set prueba.uid = '';`); }
		assert.ok(r === 'admin' ? n.every((x) => x > 0) : n.every((x) => x === 0), `${r}: ${n}`);
	}
});
await prueba('Dirección no puede escribir en lo confidencial', async () => {
	await db.exec(`set prueba.uid = '${uid(U.direction)}'; set role authenticated;`);
	try { await assert.rejects(() => db.query(`insert into public.person_confidential (person_id) values (1)`), /row-level security/); }
	finally { await db.exec(`reset role; set prueba.uid = '';`); }
});
await prueba('los bots siguen funcionando', async () => { await bot('buscar_personas', {}); await bot('agregar_nota', { id: 1, texto: 'otra (ejemplo)' }); });
console.log(`${ok} pruebas bien.`);
