// Prueba de Decisiones, «Hecho por el equipo», vacaciones y silencio con DATOS INVENTADOS (PGlite).
// Uso (desde app):  PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-decisiones.mjs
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
const TK = 'token-de-prueba-'.repeat(3);
await db.exec(STUBS(TK) + 'create schema extensions; create extension pgcrypto schema extensions; grant usage on schema auth, extensions to authenticated;');
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj')).sort()) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));

const uid = (/** @type {number} */ n) => `00000000-0000-4000-8000-00000000000${n}`;
for (const [n, rol] of [[1, 'admin'], [2, 'direction'], [3, 'evaluator']]) await db.exec(`insert into auth.users (id, email) values ('${uid(Number(n))}', '${rol}@ejemplo.test');
  insert into public.user_roles (user_id, role) values ('${uid(Number(n))}', '${rol}');`);
const G = 'a29_' + 'ab'.repeat(24), E = 'a29_' + 'cd'.repeat(24);
for (const [n, l, nivel] of [['Gestor', G, 'gestion'], ['Escritor', E, 'escritura']]) await db.query(`insert into public.bot_keys (nombre, nivel, huella, pista) values ($1, $3, encode(extensions.digest($2::text, 'sha256'), 'hex'), 'x')`, [n, l, nivel]);
await db.exec(`insert into public.people (first_name, last_name, region_id, country, city, stage, email, next_action, action_owner, due_date)
  select n, 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ass', case when n <> 'Sinmail' then lower(n) || '@ejemplo.test' end, 'Crear la cuenta', 'planter', current_date - 22 from unnest(array['Ana', 'Beto', 'Caro', 'Dario', 'Sinmail']) with ordinality x(n, o) order by o;`);

const bot = async (/** @type {string} */ l, /** @type {string} */ h, /** @type {any} */ a) => /** @type {any} */ ((await db.query('select public.bot_herramienta($1, $2, $3) r', [l, h, a])).rows[0]).r;
const fila = async (/** @type {string} */ q) => /** @type {any} */ ((await db.query(q)).rows[0]);
const como = async (/** @type {number} */ n, /** @type {string} */ q, /** @type {any[]} */ p = []) => {
	await db.exec(`set prueba.uid = '${uid(n)}'; set role authenticated;`);
	try { return /** @type {any[]} */ ((await db.query(q, p)).rows); } finally { await db.exec(`reset role; set prueba.uid = '';`); }
};
const en = (/** @type {number} */ d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const resolver = (/** @type {number} */ quien, /** @type {any[]} */ p) => como(quien, 'select public.resolver_decision($1, $2, $3, $4)', p);
let ok = 0;
const prueba = async (/** @type {string} */ n, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', n); };
const prop = { id: 1, titulo: 'Pide más tiempo', que_paso: 'Escribió hoy', recomendacion: 'Darle un mes', email_asunto: 'Re: tu paso', email_cuerpo: 'Hola, Ana. Dale.', siguiente: 'Completar el CP100', responsable: 'planter', fecha: en(30) };
let d1 = 0;

await prueba('el agente propone y no cambia nada en la ficha; repetir actualiza la misma', async () => {
	await assert.rejects(() => bot(E, 'proponer_decision', prop), /no tiene permiso/);
	await bot(G, 'proponer_decision', prop);
	d1 = (await bot(G, 'proponer_decision', { ...prop, recomendacion: 'Darle dos meses' })).decision_id;
	assert.equal((await fila('select count(*)::int n from public.decisiones')).n, 1);
	assert.equal((await fila('select next_action x from public.people where id = 1')).x, 'Crear la cuenta');
	await assert.rejects(() => bot(G, 'proponer_decision', { ...prop, id: 5 }), /no tiene email/);
	await assert.rejects(() => bot(G, 'proponer_decision', { ...prop, id: 2, decision_id: d1 }), /otra persona/);
	assert.ok(!JSON.stringify((await db.query('select detalle from public.bot_log')).rows).includes('Dale'));
});
await prueba('solo el administrador ve y resuelve; nadie escribe la tabla directo', async () => {
	assert.equal((await como(1, 'select * from public.decisiones')).length, 1);
	for (const u of [2, 3]) {
		assert.equal((await como(u, 'select * from public.decisiones')).length, 0);
		await assert.rejects(() => resolver(u, [d1, 'aprobada', {}, null]), /Solo el administrador/);
		await assert.rejects(() => como(u, 'select public.deshacer_hecho(1)'), /Solo el administrador/);
		await assert.rejects(() => como(u, 'select public.resumen_vuelta($1)', [TK]), /Sin permiso/);
		await assert.rejects(() => como(u, 'select public.silencio_pausar($1)', [TK]), /Sin permiso/);
	}
	await assert.rejects(() => como(1, `update public.decisiones set estado = 'aprobada'`), /permission denied/);
	await db.exec('set role anon');
	try { await assert.rejects(() => db.query('select * from public.decisiones'), /permission denied/); await assert.rejects(() => db.query(`select public.resumen_vuelta('x')`), /Sin permiso/); } finally { await db.exec('reset role'); }
});
await prueba('pedir un cambio vuelve al agente y él lo rehace', async () => {
	await resolver(1, [d1, 'cambio', {}, 'más corto']);
	const l = await bot(G, 'listar_decisiones', { solo_cambios: true });
	assert.equal(l.pendientes[0].pedido, 'más corto');
	d1 = (await bot(G, 'proponer_decision', { ...prop, decision_id: d1, email_cuerpo: 'Dale.' })).decision_id;
	assert.equal((await fila('select estado from public.decisiones')).estado, 'pendiente');
});
await prueba('aprobar con cambios: actualiza la ficha, el historial y guarda la corrección', async () => {
	await resolver(1, [d1, 'aprobada', { email_asunto: 'Re: tu paso', email_cuerpo: 'Dale, Ana.', siguiente: 'Completar el CP100', responsable: 'planter', fecha: en(40), email_como: 'enviado' }, null]);
	const p = await fila('select next_action, due_date::text d, last_contact_on = current_date c from public.people where id = 1');
	assert.deepEqual([p.next_action, p.d, p.c], ['Completar el CP100', en(40), true]);
	assert.equal((await bot(G, 'listar_decisiones', {})).correcciones[0].propuesto.email_cuerpo, 'Dale.');
	await assert.rejects(() => resolver(1, [d1, 'descartada', {}, null]), /ya está resuelta/);
	await assert.rejects(() => resolver(1, [d1, 'pendiente', {}, null]), /ya se aprobó/);
});
await prueba('descartar no toca la ficha y se puede volver atrás', async () => {
	const d = (await bot(G, 'proponer_decision', { titulo: 'Contestar a un interesado sin ficha' })).decision_id;
	await resolver(1, [d, 'descartada', {}, null]); await resolver(1, [d, 'pendiente', {}, null]);
	assert.equal((await fila(`select estado from public.decisiones where id = ${d}`)).estado, 'pendiente');
});
await prueba('deshacer: acción, contacto y nota vuelven a como estaban; si ya cambió, avisa', async () => {
	await bot(G, 'actualizar_accion', { id: 2, siguiente: 'Otra', fecha: en(9), hecha: true });
	await bot(G, 'registrar_contacto', { id: 2, medio: 'email', resumen: 'Contestó' });
	await bot(E, 'agregar_nota', { id: 2, texto: 'nota (ejemplo)' });
	const h = await como(1, 'select id, tipo from public.equipo_hecho order by id');
	assert.deepEqual(h.map((x) => x.tipo), ['accion', 'contacto', 'nota']);
	for (const x of h) await como(1, 'select public.deshacer_hecho($1)', [x.id]);
	const p = await fila('select next_action, action_owner, due_date::text d, last_contact_on from public.people where id = 2');
	assert.deepEqual([p.next_action, p.action_owner, p.d, p.last_contact_on], ['Crear la cuenta', 'planter', en(-22), null]);
	assert.equal((await fila('select count(*)::int n from public.person_events where person_id = 2')).n, 0);
	await assert.rejects(() => como(1, 'select public.deshacer_hecho($1)', [h[0].id]), /ya se deshizo/);
	await bot(G, 'actualizar_accion', { id: 2, siguiente: 'Otra', fecha: en(9) });
	await db.exec(`update public.people set next_action = 'A mano' where id = 2`);
	const u = (await como(1, 'select max(id) id from public.equipo_hecho'))[0].id;
	await assert.rejects(() => como(1, 'select public.deshacer_hecho($1)', [u]), /ya cambió/);
});
const pausar = async () => (await fila(`select public.silencio_pausar('${TK}') n`)).n;
const ajustar = (/** @type {any} */ v) => db.query(`update public.app_settings set value = $1 where key = 'recordatorios'`, [v]);
await prueba('silencio: pausa solo a quien tuvo dos avisos, y nunca apagado ni en vacaciones', async () => {
	await db.exec(`insert into public.reminders_log (person_id, kind, due_date, to_email, status, created_at) select id, 'vencido2', due_date, 'x', 'enviado', now() - interval '7 days' from public.people where id in (3, 4)`);
	await db.exec(`insert into public.messages (person_id, from_team, body) values (4, false, 'Hola (ejemplo)')`);
	assert.equal(await pausar(), 0);
	await ajustar({ activos: true, silencio: true, silencio_desde: en(1) }); assert.equal(await pausar(), 0);
	await ajustar({ activos: true, silencio: true, silencio_desde: en(-1), vacaciones: { desde: en(-2), hasta: en(2) } }); assert.equal(await pausar(), 0);
	await ajustar({ activos: true, silencio: true, silencio_desde: en(-1) }); assert.equal(await pausar(), 1);
	assert.equal((await fila('select pipeline_status s from public.people where id = 3')).s, 'paused');
	assert.equal(await pausar(), 0);
	const h = (await como(1, `select id from public.equipo_hecho where tipo = 'pausa'`))[0].id;
	await como(1, 'select public.deshacer_hecho($1)', [h]);
	assert.equal((await fila('select pipeline_status s from public.people where id = 3')).s, 'active');
	assert.equal(await pausar(), 0);
	await assert.rejects(() => db.query(`select public.silencio_pausar('otro')`), /Sin permiso/);
});
await prueba('resumen de vuelta: lo ve el reloj y el administrador', async () => {
	await ajustar({ vacaciones: { desde: en(-10), hasta: en(-1) } });
	const r = (await fila(`select public.resumen_vuelta('${TK}') r`)).r;
	assert.equal(r.enviado, false); assert.equal(r.decisiones.length, 1); assert.deepEqual(r.mensajes, ['Dario Ejemplo']);
	await db.query(`select public.recordatorio_registrar($1, null, 'vuelta', $2, 'x@ejemplo.test', 'enviado', '')`, [TK, en(-1)]);
	assert.equal((await como(1, 'select public.resumen_vuelta() r'))[0].r.enviado, true);
});
console.log(`${ok} pruebas bien.`);
