// Prueba de la llave de los bots de punta a punta con LLAVES INVENTADAS: levanta la app local contra un
// Supabase simulado (Postgres en memoria). No toca producción.
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-llave-bots.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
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
await db.exec(STUBS('token-de-prueba-de-32-caracteres-o-mas') + 'create schema extensions; create extension pgcrypto schema extensions; grant usage on schema auth, extensions, storage to authenticated, anon; grant insert on storage.objects to anon;');
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj')).sort()) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));

const ACTIVA = 'a29_' + 'ab'.repeat(24), REVOCADA = 'a29_' + 'cd'.repeat(24), FALSA = 'a29_' + 'ef'.repeat(24);
for (const [n, l, activa] of [['Activa', ACTIVA, true], ['Revocada', REVOCADA, false]])
	await db.query(`insert into public.bot_keys (nombre, nivel, huella, pista, activa) values ($1, 'lectura', encode(extensions.digest($2::text, 'sha256'), 'hex'), 'x', $3)`, [n, l, activa]);

// Supabase simulado: solo las dos funciones que usan los bots, con el rol anónimo
let caida = false;
const supa = createServer(async (q, s) => {
	let cuerpo = ''; for await (const c of q) cuerpo += c;
	const a = JSON.parse(cuerpo || '{}'), f = q.url?.split('/rpc/')[1];
	const dar = (/** @type {number} */ n, /** @type {any} */ v) => { s.writeHead(n, { 'content-type': 'application/json' }); s.end(JSON.stringify(v)); };
	if (caida) return dar(500, { message: 'caída simulada' });
	try {
		const r = await db.transaction(async (t) => {
			await t.exec('set local role anon');
			if (f === 'bot_llave_estado') return t.query('select public.bot_llave_estado($1) r', [a.p_llave]);
			if (f === 'bot_herramienta') return t.query('select public.bot_herramienta($1, $2, $3) r', [a.p_llave, a.p_herramienta, a.p_args]);
			throw new Error('función inesperada: ' + f);
		});
		dar(200, /** @type {any} */ (r.rows[0]).r);
	} catch (e) { dar(400, { message: /** @type {any} */ (e).message, code: /** @type {any} */ (e).code }); }
});
await new Promise((r) => supa.listen(54399, '127.0.0.1', () => r(null)));

const APP = 'http://127.0.0.1:5199';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--host', '127.0.0.1', '--port', '5199', '--strictPort'], {
	env: { ...process.env, PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54399', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'clave-de-prueba' }, stdio: ['ignore', 'pipe', 'pipe']
});
let salida = ''; vite.stdout.on('data', (d) => (salida += d)); vite.stderr.on('data', (d) => (salida += d));
let codigo = 0, ok = 0;
try {
	for (let i = 0; ; i++) {
		if (await fetch(APP + '/api/mcp').then((r) => r.status === 405, () => false)) break;
		if (i > 80) throw new Error('La app local no arrancó');
		await new Promise((r) => setTimeout(r, 500));
	}
	/** @param {string | null} auth @param {any} cuerpo @param {string} [ruta] */
	const pedir = async (auth, cuerpo, ruta = '/api/mcp') => {
		const r = await fetch(APP + ruta, { method: 'POST', headers: { 'content-type': 'application/json', ...(auth === null ? {} : { authorization: auth }) }, body: JSON.stringify(cuerpo) });
		const texto = await r.text();
		return { estado: r.status, texto, j: texto ? JSON.parse(texto) : null };
	};
	const m = (/** @type {string} */ method, params = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
	const METODOS = [m('initialize'), m('tools/list'), m('tools/call', { name: 'listar_publicaciones', arguments: {} }), [m('tools/list')]];
	const prueba = async (/** @type {string} */ n, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', n); };

	for (const [n, auth, motivo] of /** @type {[string, string | null, RegExp][]} */ ([
		['sin llave', null, /^Falta la llave/], ['«Bearer» vacío', 'Bearer ', /^Falta la llave/],
		['mal escrita', 'Bearer a29_prueba', /mal escrita/], ['«Bearer» repetido', 'Bearer Bearer ' + ACTIVA, /mal escrita/],
		['inexistente', 'Bearer ' + FALSA, /no existe/], ['revocada', 'Bearer ' + REVOCADA, /está revocada/]
	])) await prueba(`${n}: 401 con su motivo en todos los métodos y en la API, sin mostrar la llave`, async () => {
		const rs = [...await Promise.all(METODOS.map((x) => pedir(auth, x))), await pedir(auth, {}, '/api/v1/listar_publicaciones')];
		for (const r of rs) {
			assert.equal(r.estado, 401);
			assert.match(r.j.error.message ?? r.j.error, motivo);
			assert.ok(!/[0-9a-f]{20}/.test(r.texto));
		}
	});
	await prueba('comprobar o conectar no cuenta como uso', async () => {
		assert.equal((await pedir('Bearer ' + ACTIVA, m('initialize'))).j.result.serverInfo.name, 'pipeline-a29');
		assert.ok((await pedir('Bearer ' + ACTIVA, m('tools/list'))).j.result.tools.length > 20);
		const x = /** @type {any} */ ((await db.query('select (select count(*)::int from public.bot_log) n, (select count(*)::int from public.bot_keys where usada_at is not null) u')).rows[0]);
		assert.deepEqual([x.n, x.u], [0, 0]);
	});
	await prueba('llave activa: listar_publicaciones anda por MCP y por API', async () => {
		const r = await pedir('Bearer ' + ACTIVA, METODOS[2]);
		assert.equal(r.estado, 200); assert.deepEqual(r.j.result.structuredContent, { resultados: [] });
		assert.deepEqual((await pedir('Bearer ' + ACTIVA, {}, '/api/v1/listar_publicaciones')).j, { ok: true, datos: [] });
	});
	await prueba('sin permiso para crear: lo sigue frenando la base', async () => {
		const r = await pedir('Bearer ' + ACTIVA, m('tools/call', { name: 'crear_publicacion', arguments: { tipo: 'post', texto: 'Ejemplo', fotos: ['x'] } }));
		assert.match(r.j.error.message, /permiso/);
	});
	await prueba('base caída: 503, no dice que la llave esté mal', async () => {
		caida = true;
		const r = await pedir('Bearer ' + ACTIVA, m('tools/list'));
		assert.equal(r.estado, 503); assert.match(r.j.error.message, /No se pudo comprobar/);
	});
	console.log(`\n${ok} pruebas bien`);
} catch (e) { codigo = 1; console.error(e, '\n', salida.slice(-2500)); }
finally { vite.kill(); supa.close(); await db.close(); }
process.exit(codigo);
