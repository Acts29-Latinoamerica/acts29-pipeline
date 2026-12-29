// Prueba de los bots en el programador (ver, editar, programar, publicar, sacar de la cola y cancelar)
// con DATOS INVENTADOS, en Postgres en memoria (PGlite). No publica nada.
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-bots-programador.mjs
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
const TOKEN = 'token-de-prueba-de-32-caracteres-o-mas';
await db.exec(STUBS(TOKEN) + 'create schema extensions; create extension pgcrypto schema extensions; grant usage on schema auth, extensions, storage to authenticated, anon; grant insert on storage.objects to anon;');
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj')).sort()) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));

const ADMIN = '00000000-0000-4000-8000-000000000001', DIR = '00000000-0000-4000-8000-000000000002';
for (const [id, rol] of [[ADMIN, 'admin'], [DIR, 'direction']]) await db.exec(`insert into auth.users (id, email) values ('${id}', '${rol}@ejemplo.test'); insert into public.user_roles (user_id, role) values ('${id}', '${rol}');`);
const P = 'a29_' + 'ab'.repeat(24), E = 'a29_' + 'cd'.repeat(24), L = 'a29_' + 'ef'.repeat(24);
for (const [n, l, nivel, puede] of [['Programa', P, 'gestion', true], ['Escribe', E, 'escritura', false], ['Lee', L, 'lectura', true]])
	await db.query(`insert into public.bot_keys (nombre, nivel, huella, pista, puede_programar) values ($1, $3, encode(extensions.digest($2::text, 'sha256'), 'hex'), 'x', $4)`, [n, l, nivel, puede]);
for (const [d, apta] of [['foto1', true], ['foto2', true], ['foto3', true], ['privada', false]])
	await db.query(`insert into public.activity_media (drive_file_id, name, mime_type, kind, apta_redes, coleccion) values ($1, $1, 'image/jpeg', 'img', $2, 'Ejemplo')`, [d, apta]);

/** @param {string} l @param {string} h @param {any} a */
const bot = async (l, h, a) => { await db.exec('set role anon'); try { return /** @type {any} */ ((await db.query('select public.bot_herramienta($1, $2, $3) r', [l, h, a])).rows[0]).r; } finally { await db.exec('reset role'); } };
/** @param {number} id */
const pub = async (id) => /** @type {any} */ ((await db.query('select * from public.publicaciones where id = $1', [id])).rows[0]);
/** @param {string} uid @param {string} q */
const como = async (uid, q) => { await db.exec(`set prueba.uid = '${uid}'; set role authenticated;`); try { return (await db.query(q)).rows; } finally { await db.exec(`reset role; set prueba.uid = '';`); } };
/** Lo que hace el servidor con copiarFotos() @param {number} id */
const copiar = async (id) => {
	const r = /** @type {any} */ ((await db.query('select public.publicacion_copias_reservar($1, $2) r', [TOKEN, id])).rows[0]).r;
	const rutas = r.copias.map((/** @type {any} */ c) => c.ruta);
	await db.query('select public.publicacion_copias_listas($1, $2, $3)', [TOKEN, id, rutas]);
	return r;
};
const crear = async (/** @type {string} */ l, extra = {}) => (await bot(l, 'crear_publicacion', { tipo: 'carrusel', texto: 'Ejemplo', fotos: ['foto1', 'foto2'], ...extra })).ids;
const manana = new Date(Date.now() + 864e5).toISOString();
let ok = 0;
const prueba = async (/** @type {string} */ n, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', n); };

await prueba('crear devuelve los ids y ver muestra todo', async () => {
	const ids = await crear(E, { redes: ['instagram', 'facebook'] });
	assert.equal(ids.length, 2);
	const v = await bot(L, 'ver_publicacion', { id: ids[0] });
	assert.deepEqual([v.estado, v.cargada_por, v.puesta_en_cola_por, v.redes.length], ['revisar', 'Escribe', null, 2]);
	assert.deepEqual(v.fotos.map((/** @type {any} */ f) => [f.foto, f.copiada]), [['foto1', false], ['foto2', false]]);
});
await prueba('programar: copia las fotos en orden y deja quién lo hizo, en todas las redes', async () => {
	const [id, id2] = await crear(P, { redes: ['instagram', 'facebook'], fotos: ['foto2', 'foto1'] });
	const a = { id, fecha: manana, confirmo: true };
	assert.deepEqual(await bot(P, 'programar_publicacion', a), { falta_copiar: true });
	assert.equal((await pub(id)).estado, 'revisar');
	const { copias } = await copiar(id);
	assert.equal((await bot(P, 'programar_publicacion', a)).ok, true);
	for (const i of [id, id2]) {
		const p = await pub(i);
		assert.deepEqual([p.estado, p.aprobada_bot, p.aprobada_por, new Date(p.programada_para).toISOString()], ['programada', 1, null, manana]);
		assert.deepEqual(p.medios.map((/** @type {any} */ m) => m.ruta), ['foto2', 'foto1'].map((d) => copias.find((/** @type {any} */ c) => c.drive_file_id === d).ruta));
		assert.ok(p.medios.every((/** @type {any} */ m) => m.medio_id && !m.drive_file_id));
	}
	assert.equal((await bot(L, 'ver_publicacion', { id })).puesta_en_cola_por, 'Programa');
	assert.ok((await db.query(`select 1 from public.bot_log where herramienta = 'programar_publicacion' and bot_id = 1`)).rows.length === 1);
});
await prueba('programar pide permiso, confirmación y fecha futura con zona horaria', async () => {
	const [id] = await crear(E); await copiar(id);
	const a = { id, fecha: manana, confirmo: true };
	for (const l of [E, L]) for (const h of ['programar_publicacion', 'publicar_ahora']) await assert.rejects(() => bot(l, h, a), /no puede programar|no tiene permiso/);
	for (const confirmo of [undefined, false, 'true', 'si']) await assert.rejects(() => bot(P, 'programar_publicacion', { ...a, confirmo }), /confirmo/);
	await assert.rejects(() => bot(P, 'publicar_ahora', { id }), /confirmo/);
	for (const fecha of [undefined, 'mañana', '2027-01-05', '2027-01-05T20:00:00']) await assert.rejects(() => bot(P, 'programar_publicacion', { ...a, fecha }), /zona horaria/);
	await assert.rejects(() => bot(P, 'programar_publicacion', { ...a, fecha: '2020-01-05T20:00:00-03:00' }), /ya pasó/);
	assert.equal((await pub(id)).estado, 'revisar');
});
await prueba('no programa una foto que dejó de ser apta', async () => {
	const [id] = await crear(P, { tipo: 'post', fotos: ['foto3'] }); await copiar(id);
	await db.exec(`update public.activity_media set apta_redes = false where drive_file_id = 'foto3'`);
	await assert.rejects(() => bot(P, 'programar_publicacion', { id, fecha: manana, confirmo: true }), /Apta para redes/);
	await db.exec(`update public.activity_media set apta_redes = true where drive_file_id = 'foto3'`);
});
await prueba('publicar ahora queda para el próximo paso del publicador; lo que ya salió no se toca', async () => {
	const [id] = await crear(P); await copiar(id);
	await bot(P, 'publicar_ahora', { id, confirmo: true });
	const p = await pub(id);
	assert.equal(p.estado, 'programada'); assert.ok(new Date(p.programada_para).getTime() <= Date.now() + 1000);
	for (const estado of ['publicando', 'publicada', 'cancelada']) {
		await db.query('update public.publicaciones set estado = $2 where id = $1', [id, estado]);
		for (const h of ['editar_publicacion', 'programar_publicacion', 'publicar_ahora', 'volver_a_borrador', 'cancelar_publicacion']) await assert.rejects(() => bot(P, h, { id, texto: 'x', fecha: manana, confirmo: true }), /no se puede cambiar/);
	}
});
await prueba('editar: texto por red, orden y fotos nuevas; lo que estaba en la cola vuelve a revisión', async () => {
	const [id, otra] = await crear(P, { redes: ['instagram', 'facebook'] }); await copiar(id);
	await bot(P, 'programar_publicacion', { id, fecha: manana, confirmo: true });
	await assert.rejects(() => bot(P, 'editar_publicacion', { id, fecha: manana }), /programar_publicacion/);
	const [f1, f2] = (await bot(P, 'ver_publicacion', { id })).fotos.map((/** @type {any} */ f) => f.foto);
	const r = await bot(P, 'editar_publicacion', { id, textos: { facebook: 'Para Facebook' }, fotos: [f2, 'foto3', f1] });
	assert.equal(r.estado, 'revisar');
	const [a, b] = [await pub(id), await pub(otra)].sort((x) => (x.red === 'instagram' ? -1 : 1));
	assert.deepEqual([a.texto, b.texto, a.aprobada_at, a.aprobada_bot], ['Ejemplo', 'Para Facebook', null, null]);
	assert.deepEqual(b.medios.map((/** @type {any} */ m) => m.ruta ?? m.drive_file_id), [f2, 'foto3', f1]);
	for (const fotos of [['privada', f1], ['no-existe', f1]]) await assert.rejects(() => bot(P, 'editar_publicacion', { id, fotos }), /no existe/);
	await assert.rejects(() => bot(P, 'editar_publicacion', { id, tipo: 'post' }), /una sola foto/);
	await assert.rejects(() => bot(P, 'editar_publicacion', { id, texto: 'x'.repeat(2201) }), /2200/);
	await assert.rejects(() => bot(P, 'editar_publicacion', { id }), /ningún cambio/);
	assert.equal((await bot(P, 'editar_publicacion', { id, tipo: 'post', fotos: ['foto3'] })).ok, true);
});
await prueba('editar: suma y quita redes', async () => {
	const [id] = await crear(P);
	const r = await bot(P, 'editar_publicacion', { id, redes: ['instagram', 'facebook'] });
	assert.equal(r.redes.length, 2);
	const fb = r.redes.find((/** @type {any} */ x) => x.red === 'facebook').id;
	assert.deepEqual([(await pub(fb)).texto, (await pub(fb)).medios.length], ['Ejemplo', 2]);
	await bot(P, 'editar_publicacion', { id, redes: ['facebook'] });
	assert.deepEqual([(await pub(id)).estado, (await pub(fb)).estado], ['cancelada', 'revisar']);
	await assert.rejects(() => bot(P, 'editar_publicacion', { id: fb, redes: ['youtube'] }), /YouTube/);
	await assert.rejects(() => bot(P, 'editar_publicacion', { id: fb, redes: [] }), /al menos una/);
});
await prueba('sacar de la cola y cancelar', async () => {
	const [id] = await crear(P); await copiar(id);
	await bot(P, 'programar_publicacion', { id, fecha: manana, confirmo: true });
	await bot(P, 'volver_a_borrador', { id });
	assert.deepEqual([(await pub(id)).estado, (await pub(id)).aprobada_at], ['borrador', null]);
	await bot(P, 'cancelar_publicacion', { id });
	assert.equal((await pub(id)).estado, 'cancelada');
});
await prueba('sin el permiso, una llave no toca la cola ni lo ajeno', async () => {
	const [propia] = await crear(E), [ajena] = await crear(P); await copiar(propia);
	await bot(E, 'editar_publicacion', { id: propia, texto: 'Corregido' });
	for (const h of ['editar_publicacion', 'volver_a_borrador', 'cancelar_publicacion']) await assert.rejects(() => bot(E, h, { id: ajena, texto: 'x' }), /Sin el permiso/);
	await bot(P, 'programar_publicacion', { id: propia, fecha: manana, confirmo: true });
	for (const h of ['editar_publicacion', 'volver_a_borrador', 'cancelar_publicacion']) await assert.rejects(() => bot(E, h, { id: propia, texto: 'x' }), /Sin el permiso/);
	await assert.rejects(() => bot(L, 'cancelar_publicacion', { id: propia }), /no tiene permiso/);
});
await prueba('si una persona programa, queda la persona; cambiar la fecha no la borra', async () => {
	const [id] = await crear(P); await copiar(id);
	await como(ADMIN, `update public.publicaciones set estado = 'programada', programada_para = now() + interval '2 days' where id = ${id}`);
	assert.deepEqual([(await pub(id)).aprobada_por, (await pub(id)).aprobada_bot], [ADMIN, null]);
	await bot(P, 'programar_publicacion', { id, fecha: manana, confirmo: true });
	assert.deepEqual([(await pub(id)).aprobada_por, (await pub(id)).aprobada_bot], [ADMIN, 1]);
});
await prueba('el permiso lo da solo el administrador', async () => {
	assert.equal((await como(DIR, 'update public.bot_keys set puede_programar = true where id = 2 returning id')).length, 0);
	assert.equal((await como(ADMIN, 'update public.bot_keys set puede_programar = true where id = 2 returning id')).length, 1);
});
await prueba('la carpeta pública solo acepta rutas reservadas, y las funciones del servidor piden su token', async () => {
	const [id] = await crear(P);
	const { copias } = /** @type {any} */ ((await db.query('select public.publicacion_copias_reservar($1, $2) r', [TOKEN, id])).rows[0]).r;
	const subir = async (/** @type {string} */ bucket, /** @type {string} */ n) => { await db.exec('set role anon'); try { await db.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, n]); } finally { await db.exec('reset role'); } };
	await subir('publicaciones', copias[0].ruta);
	await assert.rejects(() => subir('publicaciones', '2026/otra.jpg'), /row-level security/);
	await assert.rejects(() => subir('documentos', copias[1].ruta), /row-level security/);
	await db.exec(`update private.publicacion_copias set created_at = now() - interval '11 minutes'`);
	await assert.rejects(() => subir('publicaciones', copias[1].ruta), /row-level security/);
	await assert.rejects(() => db.query('select public.publicacion_copias_reservar($1, $2)', ['otro', id]), /Sin permiso/);
	await assert.rejects(() => db.query('select public.publicacion_copias_listas($1, $2, $3)', ['otro', id, []]), /Sin permiso/);
});
console.log(`${ok} pruebas bien.`);
