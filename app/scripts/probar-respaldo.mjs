// Prueba de las copias de seguridad, con DATOS INVENTADOS y sin conectarse a nada:
// Postgres en memoria (PGlite) con las migraciones reales. Hace una copia, borra los datos,
// la vuelve a cargar con scripts/restaurar-respaldo.mjs y compara.
//
// Uso (desde la carpeta app):
//   PGLITE=<carpeta donde está instalado @electric-sql/pglite> node scripts/probar-respaldo.mjs
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { STUBS } from './stubs-supabase.mjs';
import { copiasViejas, nombreCopia, QUEDAN } from '../src/lib/server/respaldo-reglas.js';

// ---------- reglas (sin base) ----------
assert.equal(nombreCopia(new Date('2026-12-11T06:30:00Z')), 'pipeline-a29_2026-12-11_0330.json.gz');
{
	// 100 copias diarias: quedan las 30 más nuevas y la primera de cada mes anterior
	const dias = Array.from({ length: 100 }, (_, i) => ({ id: `c${i}`, createdTime: new Date(Date.UTC(2026, 8, 1 + i, 6, 30)).toISOString() }));
	const fuera = new Set(copiasViejas(dias));
	const quedan = dias.filter((d) => !fuera.has(d.id));
	assert.equal(quedan.filter((d) => d.createdTime >= dias[100 - QUEDAN].createdTime).length, QUEDAN);
	const viejasQueQuedan = quedan.filter((d) => d.createdTime < dias[100 - QUEDAN].createdTime).map((d) => d.createdTime.slice(0, 10));
	assert.deepEqual(viejasQueQuedan, ['2026-09-01', '2026-10-01', '2026-11-01']);
	assert.equal(copiasViejas(dias.slice(0, 20)).length, 0);
	console.log('✓ nombre de la copia y cuáles van a la papelera');
}

// ---------- base en memoria ----------
const dir = process.env.PGLITE;
if (!dir) { console.error('Falta PGLITE=<carpeta con @electric-sql/pglite instalado>'); process.exit(1); }
const { PGlite } = await import(pathToFileURL(createRequire(dir + '/package.json').resolve('@electric-sql/pglite')).href);

const MIG = new URL('../supabase/migrations/', import.meta.url);
const TOKEN = 'ejemplo-token-de-prueba-0123456789abcdef';
const ADMIN = '00000000-0000-4000-8000-00000000ad01';
const db = new PGlite();
await db.exec(STUBS(TOKEN));
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj') && !x.includes('mi_cuenta')).sort())
	await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
await db.exec(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@ejemplo.test'); insert into public.user_roles (user_id, role) values ('${ADMIN}', 'admin');`);

const q = async (/** @type {string} */ sql, /** @type {any[]} */ p = []) => /** @type {any[]} */ ((await db.query(sql, p)).rows);
const uno = async (/** @type {string} */ sql, /** @type {any[]} */ p = []) => (await q(sql, p))[0];

// personas de ejemplo (inventadas)
await db.exec(`
  insert into public.people (first_name, last_name, region_id, email, country, city, stage, is_example)
  values ('Ejemplo', 'Uno', 'cs', 'uno@ejemplo.test', 'Uruguay', 'Montevideo', 'rec', true),
         ('Ejemplo', 'Dos «con $copia$ adentro»', 'cs', 'dos@ejemplo.test', 'Chile', 'Santiago', 'rec', true);
`);
const antes = Number((await uno('select count(*) n from public.people')).n);
assert.ok(antes >= 2);

// sin token ni sesión de admin: no
await assert.rejects(db.query('select public.respaldo_datos(null)'), /Sin permiso/);
await assert.rejects(db.query(`select public.respaldo_datos('token-equivocado-0123456789abcdefghij')`), /Sin permiso/);

// con el token del reloj
const copia = (await uno('select public.respaldo_datos($1) c', [TOKEN])).c;
assert.equal(copia.formato, 1);
assert.ok(copia.tablas['public.people'].filas.length === antes);
assert.ok(copia.tablas['public.people'].columnas.includes('first_name'));
assert.ok(copia.tablas['private.import_map'], 'lleva el mapa de la importación');
assert.ok(!Object.keys(copia.tablas).some((n) => /redes_conexion|sync_secretos|bot_subidas/.test(n)), 'no lleva claves');
assert.deepEqual(copia.usuarios.map((/** @type {any} */ u) => u.email), ['admin@ejemplo.test']);
console.log(`✓ copia: ${Object.keys(copia.tablas).length} tablas, sin las claves del esquema private`);

// con la sesión de un administrador
await db.exec(`set prueba.uid = '${ADMIN}'`);
assert.equal((await uno('select public.respaldo_datos() c')).c.formato, 1);
await db.exec(`set prueba.uid = ''`);

// el historial
await db.query('select public.respaldo_registrar($1, $2)', [{ origen: 'reloj', ok: true, archivo_id: 'x', archivo_nombre: 'pipeline-a29_ejemplo.json.gz', bytes: 1234 }, TOKEN]);
await db.query('select public.respaldo_registrar($1, $2)', [{ origen: 'boton', ok: false, error: 'Ejemplo de error' }, TOKEN]);
const h = await q('select origen, ok, tablas, filas, error from public.respaldos order by id');
assert.equal(h.length, 2);
assert.ok(h[0].ok && h[0].tablas > 10 && Number(h[0].filas) >= antes);
assert.ok(!h[1].ok && h[1].tablas === null && h[1].error === 'Ejemplo de error');
await assert.rejects(db.query('select public.respaldo_registrar($1, null)', [{ ok: true }]), /Sin permiso/);
console.log('✓ historial de copias');

// ---------- restaurar ----------
const tmp = mkdtempSync(join(tmpdir(), 'respaldo-'));
const archivo = join(tmp, 'copia.json.gz');
writeFileSync(archivo, gzipSync(JSON.stringify(copia)));
const script = fileURLToPath(new URL('./restaurar-respaldo.mjs', import.meta.url));
const filasPeople = async () => JSON.stringify(await q('select * from public.people order by id'));
const original = await filasPeople();

// 1) borrado por error: vuelve todo
await db.exec('delete from public.people');
assert.equal(Number((await uno('select count(*) n from public.people')).n), 0);
await db.exec(execFileSync('node', [script, archivo], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
assert.equal(await filasPeople(), original);
console.log('✓ restaurar: vuelven las personas borradas, iguales');

// 2) cargar otra vez sin --reemplazar no duplica ni pisa
await db.exec(`update public.people set city = 'Cambiada' where email = 'uno@ejemplo.test'`);
await db.exec(execFileSync('node', [script, archivo, '--tablas', 'people'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
assert.equal(Number((await uno('select count(*) n from public.people')).n), antes);
assert.equal((await uno(`select city from public.people where email = 'uno@ejemplo.test'`)).city, 'Cambiada');

// 3) --reemplazar deja la tabla como en la copia
await db.exec(execFileSync('node', [script, archivo, '--tablas', 'people', '--reemplazar'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
assert.equal(await filasPeople(), original);

// 4) los ids nuevos siguen después de los cargados
const nuevo = await uno(`insert into public.people (first_name, last_name, region_id, country, city, stage, is_example) values ('Ejemplo', 'Tres', 'and', 'Perú', 'Lima', 'rec', true) returning id`);
assert.ok(nuevo.id > Math.max(...copia.tablas['public.people'].filas.map((/** @type {any} */ p) => p.id)));
console.log('✓ restaurar: sin duplicar, con --reemplazar y con los contadores al día');

// 5) toda la base: se vacían todas las tablas y vuelve exactamente lo de la copia
const otra = join(tmp, 'otra.json.gz');
const antesTodo = (await uno('select public.respaldo_datos($1) c', [TOKEN])).c;
writeFileSync(otra, gzipSync(JSON.stringify(antesTodo)));
for (const n of Object.keys(antesTodo.tablas)) await db.exec(`delete from ${n.split('.').map((x) => `"${x}"`).join('.')}`);
await db.exec(execFileSync('node', [script, otra], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const despues = (await uno('select public.respaldo_datos($1) c', [TOKEN])).c;
assert.deepEqual(despues.tablas, antesTodo.tablas);
console.log('✓ restaurar: toda la base vacía vuelve igual a la copia');

console.log('Todo bien.');
