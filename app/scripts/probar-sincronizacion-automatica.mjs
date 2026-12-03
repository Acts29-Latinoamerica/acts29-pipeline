// Prueba de la sincronización automática, con DATOS INVENTADOS y sin conectarse a nada:
// Postgres en memoria (PGlite) con las migraciones reales, un pg_net de mentira que solo
// anota los llamados, y un Sheet en memoria con la forma de la pestaña Latam.
//
// Uso (desde la carpeta app):
//   PGLITE=<carpeta donde está instalado @electric-sql/pglite> node scripts/probar-sincronizacion-automatica.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { sincronizar, MAX_AGREGAR } from '../src/lib/server/sheet/sync.js';
import { STUBS } from './stubs-supabase.mjs';

const dir = process.env.PGLITE;
if (!dir) { console.error('Falta PGLITE=<carpeta con @electric-sql/pglite instalado>'); process.exit(1); }
const { PGlite } = await import(pathToFileURL(createRequire(dir + '/package.json').resolve('@electric-sql/pglite')).href);

const MIG = new URL('../supabase/migrations/', import.meta.url);
const TOKEN = 'ejemplo-token-de-prueba-0123456789abcdef';
const ADMIN = '00000000-0000-4000-8000-00000000ad01';
const HOY = '2026-12-02';
const db = new PGlite();
await db.exec(STUBS(TOKEN));
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj') && !x.includes('mi_cuenta')).sort())
	await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
await db.exec(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@ejemplo.test'); insert into public.user_roles (user_id, role) values ('${ADMIN}', 'admin');`);

const q = async (/** @type {string} */ sql, /** @type {any[]} */ p = []) => /** @type {any[]} */ ((await db.query(sql, p)).rows);
const uno = async (/** @type {string} */ sql, /** @type {any[]} */ p = []) => (await q(sql, p))[0];
const cola = async () => Number((await uno('select count(*) n from public.sync_cola')).n);
const llamados = async () => q('select body from net.llamadas order by id');
const limpiar = () => db.exec(`delete from public.sync_cola; delete from net.llamadas; update public.sync_control set llamado_at = null, fallos = 0, corriendo_desde = null;`);
let ok = 0;
const prueba = async (/** @type {string} */ nombre, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', nombre); };

// Personas inventadas. Para probar los triggers hacen falta fichas «reales» (is_example = false):
// viven solo en esta base en memoria.
await db.exec(`
insert into public.people (first_name, last_name, region_id, country, city, email, stage, pipeline_status, dashboard, is_example) values
  ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ana@ejemplo.test', 'rec', 'active', 'si', false),
  ('Beto', 'Ejemplo', 'cs', 'Chile', 'Santiago', 'beto@ejemplo.test', 'ass', 'active', 'si', false),
  ('Ceci', 'Ejemplo', 'mex', 'México', 'Monterrey', 'ceci@ejemplo.test', 'c1', 'active', 'si', true);`);
await limpiar();

console.log('Cola y triggers');
await prueba('cambiar un dato que viaja (ciudad) anota el cambio y le avisa a la app enseguida', async () => {
	await db.exec(`update public.people set city = 'Paysandú' where first_name = 'Ana'`);
	assert.equal(await cola(), 1);
	const l = await llamados();
	assert.equal(l.length, 1);
	assert.equal(l[0].body.motivo, 'cambio');
});
await prueba('otro cambio enseguida se anota pero no vuelve a llamar (espera 10 s)', async () => {
	await db.exec(`update public.people set whatsapp = '+598 99 000 000' where first_name = 'Ana'`);
	assert.equal(await cola(), 2);
	assert.equal((await llamados()).length, 1);
});
await prueba('un dato que no viaja (nota de salida) no se anota', async () => {
	await db.exec(`update public.people set left_note = 'nota de ejemplo' where first_name = 'Beto'`);
	assert.equal(await cola(), 2);
});
await prueba('las fichas de ejemplo no se anotan', async () => {
	await db.exec(`update public.people set city = 'Saltillo' where first_name = 'Ceci'`);
	assert.equal(await cola(), 2);
});
await prueba('formularios: aprobar uno se anota', async () => {
	const ana = await uno(`select id from public.people where first_name = 'Ana'`);
	await db.query(`insert into public.person_forms (person_id, form, status) values ($1, 'inicial', 'approved')`, [ana.id]);
	assert.equal(await cola(), 3);
});
await prueba('lo que guarda la propia sincronización no vuelve a la cola', async () => {
	const beto = await uno(`select id from public.people where first_name = 'Beto'`);
	await db.exec(`set prueba.uid = '${ADMIN}'`);
	await db.query(`select public.sheet_sync_apply($1::jsonb, 'auto', null)`, [JSON.stringify({ updates: [{ person_id: beto.id, patch: { city: 'Valparaíso' } }], summary: {} })]);
	await db.query(`select public.notion_sync_apply($1::jsonb, 'hora', null)`, [JSON.stringify({ updates: [{ person_id: beto.id, patch: { whatsapp: '+56 9 0000 0000' } }], summary: {} })]);
	await db.exec(`set prueba.uid = ''`);
	assert.equal((await uno(`select city from public.people where id = ${beto.id}`)).city, 'Valparaíso');
	assert.equal(await cola(), 3);
});
await prueba('el registro de corridas acepta los orígenes nuevos', async () => {
	const o = await q(`select origin from public.sheet_sync_runs order by id desc limit 2`);
	assert.deepEqual(o.map((x) => x.origin).sort(), ['auto', 'hora']);
});

console.log('Tomar y soltar');
await prueba('sin permiso no se puede tomar la cola', async () => {
	await assert.rejects(db.query(`select public.sync_tomar('auto', 'token-equivocado-0000000000000000000000')`), /Sin permiso/);
});
/** @type {number[]} */ let ids = [];
await prueba('tomar devuelve los cambios exactos y bloquea una segunda corrida', async () => {
	const t = (await uno(`select public.sync_tomar('auto', $1) r`, [TOKEN])).r;
	assert.equal(t.ok, true);
	ids = t.ids;
	assert.equal(ids.length, 3);
	const t2 = (await uno(`select public.sync_tomar('boton', $1) r`, [TOKEN])).r;
	assert.equal(t2.ok, false);
});
await prueba('mientras corre, un cambio nuevo no llama (ya hay una corrida)', async () => {
	await db.exec(`update public.sync_control set llamado_at = now() - interval '1 hour'`);
	await db.exec(`update public.people set city = 'Salto' where first_name = 'Ana'`);
	assert.equal(await cola(), 4);
	assert.equal((await llamados()).length, 1);
});
await prueba('si un destino falla, no se borra nada y queda contado como fallo', async () => {
	const r = (await uno(`select public.sync_soltar($1::jsonb, $2::jsonb, $3) r`, [JSON.stringify(ids), JSON.stringify({ destinos: { sheet: { ok: true, resumen: { celdas_escritas: 2 } }, notion: { ok: false, error: 'Error de Notion al leer la base (502).' } } }), TOKEN])).r;
	assert.equal(r.ok, false);
	assert.equal(await cola(), 4);
	const e = await q(`select destino, ok_at is not null bien, error, errores_seguidos from public.sync_estado order by destino`);
	assert.deepEqual(e.map((x) => `${x.destino}:${x.bien}:${x.errores_seguidos}`), ['notion:false:1', 'sheet:true:0']);
	assert.match(e[0].error, /502/);
	assert.ok((await uno(`select fallos from public.sync_control`)).fallos >= 1);
});
await prueba('tras un fallo, un cambio no llama al instante: el reloj reintenta esperando cada vez más', async () => {
	await db.exec(`delete from net.llamadas; update public.sync_control set fallos = 2, llamado_at = now() - interval '3 minutes'`);
	await db.exec(`update public.people set city = 'Rivera' where first_name = 'Ana'`);
	assert.equal((await llamados()).length, 0, 'con fallos, el cambio no llama');
	assert.equal((await uno(`select private.sync_disparar('reloj') r`)).r, false, 'con 2 fallos espera 4 minutos');
	await db.exec(`update public.sync_control set llamado_at = now() - interval '5 minutes'`);
	assert.equal((await uno(`select private.sync_disparar('reloj') r`)).r, true);
	assert.equal((await llamados()).at(-1).body.motivo, 'reloj');
	assert.equal((await uno(`select fallos from public.sync_control`)).fallos, 3);
});
await prueba('cuando todo sale bien se borra solo lo tomado; lo nuevo queda para la próxima', async () => {
	await db.exec(`update public.sync_control set corriendo_desde = null`);
	const t = (await uno(`select public.sync_tomar('auto', $1) r`, [TOKEN])).r;
	await db.exec(`update public.sync_control set llamado_at = now()`); // que el cambio de abajo no vuelva a llamar
	await db.exec(`update public.people set city = 'Durazno' where first_name = 'Ana'`); // llega mientras corre
	const r = (await uno(`select public.sync_soltar($1::jsonb, $2::jsonb, $3) r`, [JSON.stringify(t.ids), JSON.stringify({ destinos: { sheet: { ok: true }, notion: { ok: true } } }), TOKEN])).r;
	assert.equal(r.ok, true);
	assert.equal(await cola(), 1);
	const c = await uno(`select fallos, corriendo_desde from public.sync_control`);
	assert.equal(c.fallos, 0); assert.equal(c.corriendo_desde, null);
	assert.equal((await uno(`select errores_seguidos, error from public.sync_estado where destino = 'notion'`)).error, null);
});
await prueba('el reloj de cada minuto levanta lo que quedó; con la cola vacía no llama', async () => {
	await db.exec(`delete from net.llamadas; update public.sync_control set llamado_at = now() - interval '2 minutes'`);
	assert.equal((await uno(`select private.sync_disparar('reloj') r`)).r, true);
	await limpiar();
	assert.equal((await uno(`select private.sync_disparar('reloj') r`)).r, false);
	assert.equal((await llamados()).length, 0);
});
await prueba('el reloj de cada hora llama aunque no haya cambios (para traer lo editado a mano)', async () => {
	assert.equal((await uno(`select private.sync_disparar('hora') r`)).r, true);
	assert.equal((await llamados()).at(-1).body.motivo, 'hora');
});
await prueba('si Notion dejó páginas para después, se vuelve a encolar', async () => {
	await limpiar();
	const t = (await uno(`select public.sync_tomar('hora', $1) r`, [TOKEN])).r;
	await db.query(`select public.sync_soltar($1::jsonb, $2::jsonb, $3)`, [JSON.stringify(t.ids), JSON.stringify({ destinos: { notion: { ok: true } }, repetir: true }), TOKEN]);
	assert.equal((await uno(`select motivo from public.sync_cola`)).motivo, 'quedan');
});
await prueba('una corrida colgada más de 3 minutos no bloquea para siempre', async () => {
	await db.exec(`update public.sync_control set corriendo_desde = now() - interval '4 minutes'`);
	assert.equal((await uno(`select public.sync_tomar('auto', $1) r`, [TOKEN])).r.ok, true);
});

// ---------- Filas del Sheet que se agregan y se quitan solas ----------
console.log('Filas del Sheet automáticas');
await db.exec(`delete from public.people; delete from public.sheet_links; delete from public.sheet_pending;`);
await db.exec(`
insert into public.people (first_name, last_name, region_id, country, city, email, stage, pipeline_status, dashboard, is_example) values
  ('Dario', 'Ejemplo', 'and', 'Perú', 'Cusco', 'dario@ejemplo.test', 'ent', 'active', 'si', true),
  ('Elsa', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'elsa@ejemplo.test', 'rec', 'active', 'si', true),
  ('Iris', 'Ejemplo', 'cam', 'Guatemala', 'Ciudad de Guatemala', 'iris@ejemplo.test', 'ass', 'active', 'anciano', true),
  ('Juan', 'Ejemplo', 'cs', 'Chile', 'Santiago', 'juan@ejemplo.test', 'rec', 'archived', 'si', true);`);
const T = ['Region', 'Subregion', 'Date added to the Pipeline', 'Name', 'Email (required by march 1st)', 'Country', 'City', 'Primary Language', 'Pipeline Stage', 'Has Planter Been Assessed Yet?', 'Date of assessment (or Planned) (month/year)', 'Launch', 'Launch Date', 'Name of new Church plant'];
/** @type {string[][]} */
const hoja = [
	['', '', '', '', '', 'Next CP Assessment Conferences (ejemplo)'], T,
	['Latam', 'Southern Cone', '1/5/2025', 'Elsa Ejemplo', 'elsa@ejemplo.test', 'Uruguay', 'Montevideo', 'Spanish', 'Recruit', 'No'],
	['Latam', 'Central Am', '7/5/2025', 'Iris Ejemplo', 'iris@ejemplo.test', 'Guatemala', 'Guatemala City', 'Spanish', 'Assessment', 'No'],
	['Latam', 'Southern Cone', '8/5/2025', 'Juan Ejemplo', 'juan@ejemplo.test', 'Chile', 'Santiago', 'Spanish', 'Recruit', 'No']
];
/** @type {number[][]} */ const borrados = [];
const sheets = {
	leer: async () => hoja.map((r) => [...r]),
	escribir: async (/** @type {{ fila: number, columna: number, valor: string }[]} */ celdas) => {
		for (const c of celdas) { const r = (hoja[c.fila - 1] ??= []); while (r.length <= c.columna) r.push(''); r[c.columna] = c.valor; }
	},
	borrarFilas: async (/** @type {number[]} */ filas) => { borrados.push(filas); for (const n of [...filas].sort((a, b) => b - a)) hoja.splice(n - 1, 1); }
};
const rpc = async (/** @type {string} */ fn, /** @type {any} */ a) => {
	if (fn === 'sheet_sync_state') return (await uno('select public.sheet_sync_state($1) r', [a.p_token])).r;
	if (fn === 'sheet_sync_apply') return (await uno('select public.sheet_sync_apply($1::jsonb, $2, $3) r', [JSON.stringify(a.p_plan), a.p_origin, a.p_token])).r;
	throw new Error('rpc desconocida ' + fn);
};
const ctx = { rpc, sheets, token: TOKEN, incluirEjemplo: true, filasSolas: true };
const nombres = () => hoja.slice(2).map((r) => r[3]).filter(Boolean);

const r1 = await sincronizar(ctx, 'auto', HOY);
await prueba('quien va al Dashboard y no estaba (Dario) se agrega solo al final del Sheet', async () => {
	assert.ok(nombres().includes('Dario Ejemplo'));
	const fila = hoja.find((r) => r[3] === 'Dario Ejemplo') ?? [];
	assert.equal(fila[4], 'dario@ejemplo.test'); assert.equal(fila[8], 'Train');
	const l = await uno(`select l.linked_by from public.sheet_links l join public.people p on p.id = l.person_id where p.first_name = 'Dario'`);
	assert.equal(l?.linked_by, 'agregada_sheet');
	assert.ok((await q(`select e.summary from public.person_events e join public.people p on p.id = e.person_id where p.first_name = 'Dario'`)).some((e) => /Se agregó solo/.test(e.summary)));
	assert.equal(/** @type {any} */ (r1).agregadas, 1);
});
await prueba('anciana (Iris) y quien salió del pipeline (Juan) se quitan solos del Sheet, en un solo pedido', async () => {
	assert.ok(!nombres().includes('Iris Ejemplo')); assert.ok(!nombres().includes('Juan Ejemplo'));
	assert.equal(borrados.length, 1); assert.deepEqual([...borrados[0]].sort(), [4, 5]);
	assert.equal((await q(`select 1 from public.sheet_links l join public.people p on p.id = l.person_id where p.first_name in ('Iris', 'Juan')`)).length, 0);
	assert.equal((await q(`select 1 from public.sheet_pending where kind in ('sacar', 'falta')`)).length, 0);
	assert.ok((await q(`select e.summary from public.person_events e join public.people p on p.id = e.person_id where p.first_name = 'Iris'`)).some((e) => /Se quitó solo.*anciano/.test(e.summary)));
	assert.equal(/** @type {any} */ (r1).sacadas, 2);
});
await prueba('la ficha sigue en la app y Elsa queda unida a su fila', async () => {
	assert.equal((await q(`select 1 from public.people where first_name in ('Iris', 'Juan')`)).length, 2);
	assert.deepEqual(nombres(), ['Elsa Ejemplo', 'Dario Ejemplo']);
});
await prueba('la corrida siguiente no cambia nada (no duplica filas ni borra de más)', async () => {
	const r2 = await sincronizar(ctx, 'auto', HOY);
	assert.deepEqual(nombres(), ['Elsa Ejemplo', 'Dario Ejemplo']);
	assert.equal(r2.celdas_escritas, 0); assert.equal(borrados.length, 1);
});
await prueba(`si son más de 5 para sacar de golpe, no borra ninguna y avisa`, async () => {
	const muchos = ['Kai', 'Lia', 'Max', 'Noa', 'Oti', 'Pia'];
	for (const n of muchos) {
		await db.query(`insert into public.people (first_name, last_name, region_id, country, city, email, stage, pipeline_status, dashboard, is_example) values ($1, 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', $2, 'rec', 'active', 'si', true)`, [n, `${n.toLowerCase()}@ejemplo.test`]);
		hoja.push(['Latam', 'Southern Cone', '9/5/2025', `${n} Ejemplo`, `${n.toLowerCase()}@ejemplo.test`, 'Uruguay', 'Montevideo', 'Spanish', 'Recruit', 'No']);
	}
	await sincronizar(ctx, 'auto', HOY);
	await db.exec(`update public.people set dashboard = 'anciano' where first_name in (${muchos.map((n) => `'${n}'`).join(', ')})`);
	await sincronizar(ctx, 'auto', HOY);
	assert.equal(nombres().length, 8);
	assert.equal((await q(`select 1 from public.sheet_pending where kind = 'sacar'`)).length, 6);
	assert.ok((await q(`select data from public.sheet_pending where kind = 'aviso'`)).some((x) => /no borré ninguna/.test(x.data.texto)));
});
await prueba(`agrega como mucho ${MAX_AGREGAR} por corrida; el resto en la siguiente`, async () => {
	for (let i = 0; i < MAX_AGREGAR + 2; i++)
		await db.query(`insert into public.people (first_name, last_name, region_id, country, city, email, stage, pipeline_status, dashboard, is_example) values ($1, 'Muestra', 'cs', 'Uruguay', 'Montevideo', $2, 'rec', 'active', 'si', true)`, [`Persona${i}`, `p${i}@ejemplo.test`]);
	const antes = nombres().length;
	await sincronizar(ctx, 'auto', HOY);
	assert.equal(nombres().length, antes + MAX_AGREGAR);
	await sincronizar(ctx, 'auto', HOY);
	assert.equal(nombres().length, antes + MAX_AGREGAR + 2);
});
await prueba('si el Sheet no deja borrar, se guarda lo demás y las filas quedan en la lista', async () => {
	await db.exec(`update public.people set dashboard = 'si' where first_name in ('Kai', 'Lia', 'Max', 'Noa', 'Oti', 'Pia')`);
	await sincronizar(ctx, 'auto', HOY); // vuelven a ir al Dashboard: nadie para sacar
	assert.equal((await q(`select 1 from public.sheet_pending where kind = 'sacar'`)).length, 0);
	const roto = { ...ctx, sheets: { ...sheets, borrarFilas: async () => { throw new Error('Error de Google al escribir en el Sheet (503).'); } } };
	await db.exec(`update public.people set dashboard = 'anciano' where first_name = 'Kai'`);
	await db.exec(`update public.people set city = 'Salto' where first_name = 'Elsa'`);
	await assert.rejects(sincronizar(roto, 'auto', HOY), /Se guardó lo demás.*503/);
	assert.equal(hoja.find((r) => r[3] === 'Elsa Ejemplo')?.[6], 'Salto', 'el resto de la corrida igual se escribió');
	assert.equal((await q(`select 1 from public.sheet_pending x join public.people p on p.id = x.person_id where x.kind = 'sacar' and p.first_name = 'Kai'`)).length, 1);
	assert.ok(nombres().includes('Kai Ejemplo'));
});

console.log(`\n${ok} pruebas pasaron.`);
