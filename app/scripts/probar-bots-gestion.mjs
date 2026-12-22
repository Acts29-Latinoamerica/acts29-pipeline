// Prueba de los bots que cierran tareas con DATOS INVENTADOS, en Postgres en memoria (PGlite).
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-bots-gestion.mjs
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
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(STUBS('token-de-prueba') + 'create schema extensions; create extension pgcrypto schema extensions; grant usage on schema auth, extensions to authenticated;');
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj')).sort()) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));

const uid = (/** @type {number} */ n) => `00000000-0000-4000-8000-00000000000${n}`;
for (const [n, rol] of [[1, 'admin'], [2, 'direction'], [3, 'evaluator']]) await db.exec(`insert into auth.users (id, email) values ('${uid(Number(n))}', '${rol}@ejemplo.test');
  insert into public.user_roles (user_id, role) values ('${uid(Number(n))}', '${rol}');`);
const G = 'a29_' + 'ab'.repeat(24), E = 'a29_' + 'cd'.repeat(24);
for (const [n, l, nivel] of [['Gestor', G, 'gestion'], ['Escritor', E, 'escritura']]) await db.query(`insert into public.bot_keys (nombre, nivel, huella, pista) values ($1, $3, encode(extensions.digest($2::text, 'sha256'), 'hex'), 'x')`, [n, l, nivel]);
await db.exec(`insert into public.people (first_name, last_name, region_id, country, city, stage, next_action, action_owner, due_date) values ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ass', 'Escribirle', 'coordinator', '2026-11-23');`);

const bot = async (/** @type {string} */ l, /** @type {string} */ h, /** @type {any} */ a) => /** @type {any} */ ((await db.query('select public.bot_herramienta($1, $2, $3) r', [l, h, a])).rows[0]).r;
const en = (/** @type {number} */ d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const fila = async (/** @type {string} */ q) => /** @type {any} */ ((await db.query(q)).rows[0]);
const como = async (/** @type {number} */ n, /** @type {string} */ q) => {
	await db.exec(`set prueba.uid = '${uid(n)}'; set role authenticated;`);
	try { return (await db.query(q)).rows; } finally { await db.exec(`reset role; set prueba.uid = '';`); }
};
let ok = 0;
const prueba = async (/** @type {string} */ n, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', n); };
const accion = { id: 1, siguiente: 'Crear la cuenta en el portal nuevo', responsable: 'planter', fecha: en(20) };

await prueba('las herramientas de siempre siguen andando por la misma puerta, sin sesión', async () => {
	await db.exec('set role anon'); 
	try { assert.equal((await bot(E, 'buscar_personas', {})).length, 1); await bot(E, 'agregar_nota', { id: 1, texto: 'nota (ejemplo)' }); }
	finally { await db.exec('reset role'); }
	await assert.rejects(() => bot(G, 'no_existe', {}), /desconocida/);
	await assert.rejects(() => bot('a29_x', 'buscar_personas', {}), /Llave inválida/);
});
await prueba('nadie entra directo a la función de adentro', async () => {
	await db.exec('set role anon');
	try { await assert.rejects(() => db.query(`select private.bot_herramienta_base('x', 'buscar_personas', '{}')`), /permission denied/); } finally { await db.exec('reset role'); }
});
await prueba('una llave de escritura no puede cerrar tareas', async () => {
	for (const h of ['actualizar_accion', 'registrar_contacto', 'guardar_confidencial']) await assert.rejects(() => bot(E, h, accion), /no tiene permiso/);
});
await prueba('cierra una tarea, carga la siguiente y guarda lo que había', async () => {
	const r = await bot(G, 'actualizar_accion', { ...accion, hecha: true, nota: 'invitado hoy' });
	assert.equal(r.antes.proxima_accion, 'Escribirle');
	const p = await fila('select next_action, action_owner, due_date::text d from public.people where id = 1');
	assert.deepEqual([p.next_action, p.action_owner, p.d], [accion.siguiente, 'planter', accion.fecha]);
	const e = await fila('select * from public.person_events order by id desc limit 1');
	assert.match(e.summary, /^Gestor: hecho «Escribirle» \(coordinator, 2026-11-23\)/); assert.equal(e.solo_coordinador, true);
});
await prueba('rechaza datos incompletos, fechas pasadas y links hacia el plantador', async () => {
	await assert.rejects(() => bot(G, 'actualizar_accion', { id: 1, siguiente: 'x' }), /necesita/);
	await assert.rejects(() => bot(G, 'actualizar_accion', { ...accion, fecha: en(-3) }), /entre hoy/);
	await assert.rejects(() => bot(G, 'actualizar_accion', { ...accion, responsable: 'otro' }), /Responsable/);
	for (const s of ['Entrá a https://malo.test', 'Entrá a malo.com/x', 'Entrá a malo.com']) await assert.rejects(() => bot(G, 'actualizar_accion', { ...accion, siguiente: s }), /no lleva links/);
	await assert.rejects(() => bot(G, 'actualizar_accion', { ...accion, id: 99 }), /No encuentro/);
});
await prueba('anota un contacto y no retrocede la fecha del último', async () => {
	await bot(G, 'registrar_contacto', { id: 1, medio: 'email', resumen: 'Respondió que sí' });
	await bot(G, 'registrar_contacto', { id: 1, medio: 'email', resumen: 'Uno viejo', fecha: en(-30) });
	assert.equal((await fila('select last_contact_on = current_date x from public.people where id = 1')).x, true);
	await assert.rejects(() => bot(G, 'registrar_contacto', { id: 1, medio: 'email', resumen: 'x', fecha: en(3) }), /futura/);
	await assert.rejects(() => bot(G, 'registrar_contacto', { id: 1, resumen: 'x' }), /medio/);
});
await prueba('lo confidencial se agrega sin repetir, y ningún bot ni otro rol lo lee', async () => {
	await bot(G, 'guardar_confidencial', { id: 1, notas: ['Dato inventado uno'] });
	await bot(G, 'guardar_confidencial', { id: 1, notas: ['Dato inventado uno', 'Dato inventado dos'] });
	const n = await como(1, 'select notas from public.person_confidential');
	assert.deepEqual(/** @type {any} */ (n[0]).notas, ['Dato inventado uno', 'Dato inventado dos']);
	for (const u of [2, 3]) assert.equal((await como(u, 'select * from public.person_confidential')).length, 0);
	assert.ok(!JSON.stringify(await bot(G, 'ver_ficha', { id: 1 })).includes('inventado'));
	assert.ok(!JSON.stringify((await db.query('select * from public.bot_log')).rows).includes('inventado'));
});
await prueba('Dirección no ve lo que anotó el bot ni puede crear llaves; el administrador sí', async () => {
	assert.equal((await como(2, 'select * from public.person_events')).length, 0);
	assert.equal((await como(1, 'select * from public.person_events')).length, 4);
	await assert.rejects(() => como(2, `select public.crear_llave_bot('Otra', 'lectura')`), /Solo el administrador/);
	assert.match(/** @type {any} */ ((await como(1, `select public.crear_llave_bot('Otra', 'gestion') k`))[0]).k, /^a29_[0-9a-f]{48}$/);
});
console.log(`${ok} pruebas bien.`);
