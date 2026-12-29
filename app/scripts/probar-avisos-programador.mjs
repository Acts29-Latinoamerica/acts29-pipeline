// Prueba de los avisos del programador (qué falta, duplicados, fallas, atrasos y conexión de Instagram)
// con DATOS INVENTADOS, en Postgres en memoria (PGlite). No publica ni manda correos.
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-avisos-programador.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { STUBS } from './stubs-supabase.mjs';
import { correr } from '../src/lib/server/publicador.js';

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

const ADMIN = '00000000-0000-4000-8000-000000000001';
for (const [id, rol] of [[ADMIN, 'admin']]) await db.exec(`insert into auth.users (id, email) values ('${id}', '${rol}@ejemplo.test'); insert into public.user_roles (user_id, role) values ('${id}', '${rol}');`);
const P = 'a29_' + 'ab'.repeat(24), E = 'a29_' + 'cd'.repeat(24), L = 'a29_' + 'ef'.repeat(24);
for (const [n, l, nivel, puede] of [['Programa', P, 'gestion', true], ['Escribe', E, 'escritura', false], ['Lee', L, 'lectura', true]])
	await db.query(`insert into public.bot_keys (nombre, nivel, huella, pista, puede_programar) values ($1, $3, encode(extensions.digest($2::text, 'sha256'), 'hex'), 'x', $4)`, [n, l, nivel, puede]);
for (const [d, apta] of [['foto1', true], ['foto2', true], ['foto3', true], ['privada', false]])
	await db.query(`insert into public.activity_media (drive_file_id, name, mime_type, kind, apta_redes, coleccion) values ($1, $1, 'image/jpeg', 'img', $2, 'Ejemplo')`, [d, apta]);

/** @param {string} l @param {string} h @param {any} a */
const bot = async (l, h, a) => { await db.exec('set role anon'); try { return /** @type {any} */ ((await db.query('select public.bot_herramienta($1, $2, $3) r', [l, h, a])).rows[0]).r; } finally { await db.exec('reset role'); } };
/** @param {number} id */
const pub = async (id) => /** @type {any} */ ((await db.query('select * from public.publicaciones where id = $1', [id])).rows[0]);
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

const conectar = async () => { await db.exec(`set prueba.uid = '${ADMIN}'; set role authenticated;`); try { await db.query(`select public.redes_guardar('instagram', 'cuenta1', 'ejemplo', $1, null)`, ['llave' + Math.random()]); } finally { await db.exec(`reset role; set prueba.uid = '';`); } };
const revision = async (/** @type {number} */ id) => (await bot(L, 'ver_publicacion', { id })).revision.find((/** @type {any} */ r) => r.id === id);

/** El publicador de verdad, con Meta y el correo de mentira @param {any} meta */
const corrida = async (meta = {}) => {
	/** @type {any[]} */ const correos = [];
	const cliente = /** @type {any} */ ({ rpc: async (/** @type {string} */ n, /** @type {any} */ a) => {
		const k = Object.keys(a);
		try { return { data: /** @type {any} */ ((await db.query(`select public.${n}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) r`, k.map((x) => (a[x] && typeof a[x] === 'object' && !Array.isArray(a[x]) ? JSON.stringify(a[x]) : a[x])))).rows[0]).r, error: null }; }
		catch (e) { return { data: null, error: { message: /** @type {Error} */ (e).message } }; }
	} });
	const json = (/** @type {any} */ b, status = 200) => new Response(JSON.stringify(b), { status });
	const f = /** @type {any} */ (async (/** @type {any} */ url, /** @type {any} */ op) => {
		const u = String(url);
		if (u.includes('resend.com')) { if (meta.correoCaido) return json({ message: 'caído' }, 500); correos.push(JSON.parse(op.body)); return json({ id: 'x' }); }
		if (u.includes('debug_token')) return json({ data: { is_valid: true, expires_at: 0, data_access_expires_at: 0, ...meta.llave } });
		if (u.includes('/cuenta1?') && u.includes('fields=username')) return meta.cuenta ? json({ error: meta.cuenta }, meta.status ?? 400) : json({ username: 'ejemplo' });
		return json({ error: { message: 'Meta no aceptó la imagen', code: 9004 } }, 400);
	});
	const resumen = await correr(cliente, { token: TOKEN, base: 'https://base.test', app: 'https://app.test', resend: { clave: 'x', from: 'a@ejemplo.test', replyTo: 'b@ejemplo.test' }, meta: { appId: '1', secreto: 's' } }, f);
	return { correos, resumen };
};
const con = async () => /** @type {any} */ ((await db.query(`select * from private.redes_conexion where red = 'instagram'`)).rows[0]);
const olvidar = () => db.exec(`update private.redes_conexion set revisada_at = now() - interval '1 day'`);

await prueba('dice qué falta y cuándo está lista', async () => {
	const r0 = await bot(E, 'crear_publicacion', { tipo: 'post', texto: 'Ejemplo', fotos: ['foto3'] });
	assert.equal(r0.revision[0].lista_para_programar, false);
	assert.match(r0.revision[0].falta.join(), /Instagram no está conectado/);
	await conectar();
	const id = r0.ids[0];
	assert.deepEqual([(await revision(id)).lista_para_programar, (await revision(id)).falta], [true, []]);
	await db.exec(`update public.activity_media set apta_redes = false where drive_file_id = 'foto3'`);
	assert.match((await revision(id)).falta.join(), /Apta para redes/);
	await db.exec(`update public.activity_media set apta_redes = true where drive_file_id = 'foto3'`);
	const enLista = (await bot(L, 'listar_publicaciones', {})).find((/** @type {any} */ x) => x.id === id);
	assert.deepEqual([enLista.lista_para_programar, enLista.falta, enLista.texto], [true, [], 'Ejemplo']);
	await bot(P, 'cancelar_publicacion', { id });
});
await prueba('mismas imágenes: avisa aunque cambie el orden o ya estén copiadas; no avisa entre redes del mismo grupo ni si solo comparten una', async () => {
	const [a, a2] = await crear(P, { redes: ['instagram', 'facebook'] });
	assert.deepEqual((await revision(a)).alertas, []);
	await copiar(a);
	const r = await bot(P, 'crear_publicacion', { tipo: 'carrusel', texto: 'Otra', fotos: ['foto2', 'foto1'] });
	assert.equal(r.revision[0].alertas.length, 2);
	assert.match(r.revision[0].alertas[0], new RegExp(`mismas imágenes que la publicación ${a} `));
	assert.equal(r.revision[0].alertas.filter((/** @type {string} */ x) => x.includes(`publicación ${r.ids[0]} `)).length, 0);
	const [c] = await crear(P, { fotos: ['foto1', 'foto3'] });
	assert.deepEqual((await revision(c)).alertas, []);
	for (const id of [a, a2, r.ids[0], c]) { if ((await pub(id)).estado !== 'cancelada') await bot(P, 'cancelar_publicacion', { id }); }
	const [d] = await crear(P);
	assert.deepEqual((await revision(d)).alertas, []);
	await bot(P, 'cancelar_publicacion', { id: d });
});
await prueba('reconoce el mismo archivo subido dos veces por su contenido', async () => {
	const nueva = async (/** @type {string} */ ruta, /** @type {string} */ etag) => {
		await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('publicaciones', $1, jsonb_build_object('eTag', $2::text))`, [ruta, etag]);
		return /** @type {any} */ ((await db.query(`insert into public.publicaciones (red, tipo, texto, medios, estado) values ('instagram', 'post', 'x', jsonb_build_array(jsonb_build_object('ruta', $1::text, 'tipo', 'img')), 'borrador') returning id`, [ruta])).rows[0]).id;
	};
	const [a, b, c] = [await nueva('2026/a.jpg', 'igual'), await nueva('2026/b.jpg', 'igual'), await nueva('2026/c.jpg', 'distinta')];
	assert.deepEqual([(await revision(a)).alertas.length, (await revision(b)).alertas.length, (await revision(c)).alertas.length], [1, 1, 0]);
	await db.query(`update public.publicaciones set estado = 'cancelada' where id = any ($1)`, [[a, b, c]]);
});
await prueba('mismo día y hora en la misma red: avisa y programa igual', async () => {
	const [a] = await crear(P); await copiar(a);
	const [b] = await crear(P, { tipo: 'post', fotos: ['foto3'] }); await copiar(b);
	await bot(P, 'programar_publicacion', { id: a, fecha: manana, confirmo: true });
	const r = await bot(P, 'programar_publicacion', { id: b, fecha: manana, confirmo: true });
	assert.equal(r.ok, true);
	assert.match(r.revision[0].alertas.join(), new RegExp(`misma hora que la publicación ${a} `));
	assert.ok(!('lista_para_programar' in r.revision[0]));
	assert.deepEqual((await bot(L, 'avisos_programador', {})).en_cola_con_problemas.map((/** @type {any} */ x) => x.id), [a, b]);
	for (const id of [a, b]) await bot(P, 'cancelar_publicacion', { id });
});
await prueba('si falla: un email con el motivo y queda en los avisos', async () => {
	const [id] = await crear(P); await copiar(id);
	await bot(P, 'publicar_ahora', { id, confirmo: true });
	await db.query(`update public.publicaciones set programada_para = now() - interval '1 minute' where id = $1`, [id]);
	const { correos } = await corrida();
	assert.equal(correos.length, 1);
	assert.match(correos[0].text, /Meta no aceptó la imagen/);
	const a = await bot(L, 'avisos_programador', {});
	assert.deepEqual([a.con_error[0].id, /Meta no aceptó/.test(a.con_error[0].motivo)], [id, true]);
	assert.equal((await corrida()).correos.length, 0);
	await bot(P, 'cancelar_publicacion', { id });
});
await prueba('atrasada: avisa una sola vez, y reintenta el aviso si el correo falló', async () => {
	await db.exec(`insert into public.publicaciones (red, tipo, texto, medios, estado, aprobada_at, aprobada_bot, programada_para) select 'instagram', 'post', 'x', '[{"ruta":"2026/z.jpg","tipo":"img"}]', 'programada', now(), 1, now() - interval '2 hours' + n * interval '1 minute' from generate_series(1, 5) n`);
	assert.equal((await bot(L, 'avisos_programador', {})).atrasadas.length, 5);
	assert.equal((await corrida({ correoCaido: true })).correos.length, 0);
	const r = await corrida(); // 5 - 2 - 2 fallidas: queda una esperando turno
	assert.deepEqual(r.correos.map((x) => x.subject), ['Una publicación programada no salió', 'Una publicación programada no salió a su hora']);
	assert.match(r.correos[1].text, /espera su turno/);
	await db.exec(`update public.publicaciones set estado = 'cancelada' where estado = 'error'`);
	assert.equal((await db.query(`select 1 from public.publicaciones where atraso_avisado_para = programada_para`)).rows.length, 1);
	const s = await corrida();
	assert.ok(!s.correos.some((x) => /a su hora/.test(x.subject)));
	await db.exec(`update public.publicaciones set estado = 'cancelada' where estado = 'error'`);
});
await prueba('Instagram: sin vencimiento no avisa; por vencer y cortada avisan una vez; una caída de Meta no es un corte', async () => {
	await conectar();
	assert.equal((await corrida()).correos.length, 0);
	assert.deepEqual([(await con()).problema, (await con()).revisada_at !== null], [null, true]);
	await olvidar();
	assert.equal((await corrida({ cuenta: { message: 'x', code: 2 }, status: 500 })).correos.length, 0);
	assert.equal((await con()).cortada, false);
	const llave = { data_access_expires_at: Math.floor(Date.now() / 1000) + 3 * 86400 };
	assert.match((await corrida({ llave })).correos[0].text, /vence el/);
	await olvidar(); assert.equal((await corrida({ llave })).correos.length, 0);
	await olvidar(); assert.match((await corrida({ cuenta: { message: 'x', code: 190 } })).correos[0].subject, /Se cortó/);
	await olvidar(); assert.equal((await corrida({ llave: { is_valid: false } })).correos.length, 0);
	const a = await bot(L, 'avisos_programador', {});
	const i = a.conexiones.find((/** @type {any} */ x) => x.red === 'instagram');
	assert.deepEqual([i.conectada, /se cortó/.test(i.problema), 'token' in i], [false, true, false]);
	const [id] = await crear(P);
	assert.match((await revision(id)).falta.join(), /se cortó/);
	await conectar();
	assert.deepEqual([(await con()).cortada, (await con()).problema], [false, null]);
	assert.equal((await revision(id)).lista_para_programar, true);
});
await prueba('una llave inválida o un token ajeno no entran', async () => {
	await assert.rejects(() => bot('mala', 'avisos_programador', {}), /inválida/);
	await assert.rejects(() => db.query(`select public.publicador_atraso_avisado('otro', '{1}')`), /Sin permiso/);
	await assert.rejects(() => db.query(`select public.publicador_conexion('otro', 'instagram', 'x', null, true, null, null)`), /Sin permiso/);
});
console.log(`${ok} pruebas bien.`);
