// Prueba de la sincronización con el Sheet, con DATOS INVENTADOS (todos marcados como
// ejemplo) y sin conectarse a nada: la base es un Postgres en memoria (PGlite) con las
// migraciones reales, y el Sheet es una tabla en memoria con la forma de la pestaña Latam.
//
// Uso (desde la carpeta app):
//   PGLITE=<carpeta donde está instalado @electric-sql/pglite> node scripts/probar-sincronizacion.mjs
// PGlite no es dependencia de la app: se instala aparte (npm i @electric-sql/pglite en otra carpeta).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { sincronizar, resolverConflicto, accionPendiente } from '../src/lib/server/sheet/sync.js';
import { crearSheets } from '../src/lib/server/sheet/google.js';

const dir = process.env.PGLITE;
if (!dir) { console.error('Falta PGLITE=<carpeta con @electric-sql/pglite instalado>'); process.exit(1); }
const { PGlite } = await import(pathToFileURL(createRequire(dir + '/package.json').resolve('@electric-sql/pglite')).href);

const MIG = new URL('../supabase/migrations/', import.meta.url);
const TOKEN = 'ejemplo-token-de-prueba-0123456789abcdef';
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
  create schema vault;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  insert into vault.decrypted_secrets values ('sheet_sync_token', '${TOKEN}');`);
for (const f of ['20261126120000_base_pipeline.sql', '20261127120000_importacion.sql', '20261127180000_sincronizacion_sheet.sql'])
	await db.exec(readFileSync(new URL(f, MIG), 'utf8'));

// ---------- personas de ejemplo en la app ----------
await db.exec(`
insert into public.people (first_name, last_name, region_id, country, city, email, stage, pipeline_status, church_name, is_example) values
  ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ana@ejemplo.test', 'rec', 'active', null, true),
  ('Beto', 'Ejemplo', 'cs', 'Chile', 'Santiago', 'beto@ejemplo.test', 'ass', 'active', 'Iglesia Ejemplo Sur', true),
  ('Carla', 'Ejemplo', 'mex', 'México', 'Monterrey', null, 'c1', 'active', null, true),
  ('Dario', 'Ejemplo', 'and', 'Perú', 'Cusco', 'dario@ejemplo.test', 'ent', 'active', null, true),
  ('Federico', 'Ejemplos', 'atl', 'Colombia', 'Cali', 'fede.viejo@ejemplo.test', null, 'archived', null, true);`);

// ---------- Sheet de ejemplo (misma forma que la pestaña Latam) ----------
const T = ['Region', 'Subregion', 'Date added to the Pipeline', 'Name', 'Email (required by march 1st)', 'Country', 'City', 'Primary Language', 'Pipeline Stage', 'Has Planter Been Assessed Yet?', 'Date of assessment (or Planned) (month/year)', 'Launch', 'Launch Date', 'Name of new Church plant'];
const fila = (/** @type {string[]} */ ...c) => c;
/** @type {string[][]} */
let hoja = [
	fila('', '', '', '', '', 'Next CP Assessment Conferences (ejemplo)'),
	fila('', '', '', '', '', 'Ejemplo City', 'Mar-2027'),
	T,
	fila('Latam', 'Southern Cone', '1/5/2025', 'Ana Ejemplo', 'ana@ejemplo.test', 'Uruguay', 'Montevideo', 'Spanish', 'Recruit', 'No'),
	fila('Latam', 'Southern Cone', '2/5/2025', 'Beto Ejemplo', 'beto@ejemplo.test', 'Chile', 'Santiago', 'Spanish', 'Cohort 1', 'Yes', 'Mar-2026', '', '', 'Iglesia Ejemplo Sur'),
	fila('Latam', 'Mexico', '3/5/2025', 'Carla Ejemplo', '', 'Mexico', 'Monterrey, Nuevo León', 'Spanish', 'Cohort 1', 'Yes'),
	fila('Latam', 'Andine', '4/5/2025', 'Eva Muestra', 'eva@ejemplo.test', 'Peru', 'Lima', 'Spanish', 'Train', 'No'),
	fila('Latam', 'Atlantic', '5/5/2025', 'Fede Ejemplos', 'fede@ejemplo.test', 'Colombia', 'Cali', 'Spanish', 'Recruit', 'No'),
	fila('Latam', 'Atlantic', '6/5/2025', 'Gina Ejemplo', 'gina@ejemplo.test', 'Colombia', 'Bogotá', 'Spanish', 'Planting?', 'No')
];
let escritas = 0;
const sheets = {
	leer: async () => hoja.map((r) => [...r]),
	escribir: async (/** @type {{ fila: number, columna: number, valor: string }[]} */ celdas) => {
		for (const c of celdas) { const r = (hoja[c.fila - 1] ??= []); while (r.length <= c.columna) r.push(''); r[c.columna] = c.valor; escritas++; }
	}
};
const rpc = async (/** @type {string} */ fn, /** @type {any} */ a) => {
	const r = fn === 'sheet_sync_state'
		? await db.query('select public.sheet_sync_state($1) r', [a.p_token])
		: await db.query('select public.sheet_sync_apply($1::jsonb, $2, $3) r', [JSON.stringify(a.p_plan), a.p_origin, a.p_token]);
	return /** @type {any} */ (r.rows[0]).r;
};
const ctx = { rpc, sheets, token: TOKEN, incluirEjemplo: true };
const q = async (/** @type {string} */ sql) => (await db.query(sql)).rows;
const persona = async (/** @type {string} */ n) => /** @type {any} */ ((await q(`select * from public.people where first_name = '${n}'`))[0]);
const celda = (/** @type {string} */ nombre, /** @type {number} */ col) => hoja.find((r) => r[3] === nombre)?.[col];
const abiertos = async () => q(`select k.id, p.first_name, k.field, k.app_value, k.sheet_value from public.sheet_conflicts k join public.people p on p.id = k.person_id where k.status = 'open' order by k.id`);
const pendientes = async () => q(`select x.id, x.kind, x.sheet_key, p.first_name persona, c.first_name candidato, x.data->>'texto' texto from public.sheet_pending x left join public.people p on p.id = x.person_id left join public.people c on c.id = x.candidate_id order by x.id`);
let ok = 0;
const prueba = async (/** @type {string} */ nombre, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', nombre); };

// ---------- 1ª corrida: arranque ----------
console.log('1ª corrida (arranque)');
const r1 = await sincronizar(ctx, 'boton');
await prueba('une por email (Ana, Beto) y por nombre sin email (Carla)', async () => {
	const l = await q(`select p.first_name, l.linked_by from public.sheet_links l join public.people p on p.id = l.person_id order by 1`);
	assert.deepEqual(l, [{ first_name: 'Ana', linked_by: 'email' }, { first_name: 'Beto', linked_by: 'email' }, { first_name: 'Carla', linked_by: 'nombre' }]);
});
await prueba('no pisa nada al arrancar: la etapa distinta de Beto queda como conflicto', async () => {
	assert.equal((await persona('Beto')).stage, 'ass');
	assert.deepEqual((await abiertos()).map((k) => `${k.first_name}.${k.field}:${k.app_value}|${k.sheet_value}`), ['Beto.etapa:ass|c1']);
	assert.equal(escritas, 0);
});
await prueba('«Monterrey, Nuevo León» del Sheet es igual a «Monterrey» de la app', async () => {
	assert.ok(!(await abiertos()).some((k) => k.field === 'ciudad'));
});
await prueba('pendientes: Eva nueva, Fede dudosa (parece Federico), Dario falta en el Sheet, aviso de etapa rara', async () => {
	const p = await pendientes();
	assert.ok(p.some((x) => x.kind === 'nueva' && x.sheet_key === 'sheet:eva@ejemplo.test'));
	assert.ok(p.some((x) => x.kind === 'dudosa' && x.candidato === 'Federico'));
	assert.ok(p.some((x) => x.kind === 'falta' && x.persona === 'Dario'));
	assert.ok(p.some((x) => x.kind === 'aviso' && /Planting/.test(x.texto)));
	assert.ok(p.some((x) => x.kind === 'nueva' && x.sheet_key === 'sheet:gina@ejemplo.test'));
	assert.equal(r1.conflictos, 1);
});

// ---------- el coordinador elige ----------
console.log('Resolver el conflicto');
const kBeto = (await abiertos())[0];
await resolverConflicto(ctx, kBeto.id, 'app');
await prueba('«quedarse con la app» escribe Assessment en la fila de Beto', async () => {
	assert.equal(celda('Beto Ejemplo', 8), 'Assessment');
	assert.equal((await abiertos()).length, 0);
});

// ---------- cambios de un lado y del otro ----------
console.log('2ª corrida (cambios)');
hoja.find((r) => r[3] === 'Ana Ejemplo')[8] = 'Train';                // solo el Sheet
await db.exec(`update public.people set city = 'Guadalupe' where first_name = 'Carla'`); // solo la app
hoja.find((r) => r[3] === 'Beto Ejemplo')[5] = 'Argentina';           // los dos
await db.exec(`update public.people set country = 'Paraguay' where first_name = 'Beto'`);
hoja.find((r) => r[3] === 'Beto Ejemplo')[10] = 'Apr-2026';           // evaluación: va al historial
escritas = 0;
const r2 = await sincronizar(ctx, 'semanal');
await prueba('cambió solo el Sheet → la app se actualiza sola y queda en el historial', async () => {
	const a = await persona('Ana');
	assert.equal(a.stage, 'ent');
	assert.ok((await q(`select summary from public.person_events where person_id = ${a.id}`)).some((e) => /Reclutamiento → Entrenamiento/.test(e.summary)));
});
await prueba('cambió solo la app → se escribe en el Sheet', async () => {
	assert.equal(celda('Carla Ejemplo', 6), 'Guadalupe');
	assert.equal(escritas, 1);
});
await prueba('cambiaron los dos → conflicto, sin tocar ninguno', async () => {
	assert.equal((await persona('Beto')).country, 'Paraguay');
	assert.equal(celda('Beto Ejemplo', 5), 'Argentina');
	assert.deepEqual((await abiertos()).map((k) => `${k.first_name}.${k.field}`), ['Beto.pais']);
});
await prueba('la fecha nueva de evaluación queda como nota', async () => {
	const b = await persona('Beto');
	assert.ok((await q(`select summary from public.person_events where person_id = ${b.id}`)).some((e) => /Apr-2026/.test(e.summary)));
	assert.equal(r2.actualizadas, 1);
});

// ---------- pendientes ----------
console.log('Pendientes');
const P = await pendientes();
await accionPendiente(ctx, P.find((x) => x.sheet_key === 'sheet:eva@ejemplo.test').id, 'crear', '2026-11-27');
await accionPendiente(ctx, P.find((x) => x.kind === 'falta').id, 'agregar', '2026-11-27');
await accionPendiente(ctx, P.find((x) => x.kind === 'dudosa').id, 'vincular', '2026-11-27');
await accionPendiente(ctx, P.find((x) => x.sheet_key === 'sheet:gina@ejemplo.test').id, 'ignorar', '2026-11-27');
await prueba('«crear en la app» crea a Eva en Entrenamiento, en la región Andina', async () => {
	const e = await persona('Eva');
	assert.equal(e.stage, 'ent'); assert.equal(e.region_id, 'and'); assert.equal(e.country, 'Perú');
});
await prueba('«agregar al Sheet» escribe a Dario en la primera fila libre, en inglés', async () => {
	const d = hoja.find((r) => r[3] === 'Dario Ejemplo');
	assert.ok(d, 'falta la fila');
	assert.equal(d[5], 'Peru'); assert.equal(d[1], 'Andine'); assert.equal(d[8], 'Train'); assert.equal(d[0], 'Latam');
	assert.equal(hoja.indexOf(d), 9);
});

console.log('3ª corrida (después de los pendientes)');
escritas = 0;
await sincronizar(ctx, 'boton');
await prueba('Eva, Dario y Fede quedan unidos; Gina ignorada no vuelve', async () => {
	const p = await pendientes();
	assert.ok(!p.some((x) => x.kind === 'nueva' || x.kind === 'dudosa' || x.kind === 'falta'), JSON.stringify(p));
	assert.equal(escritas, 0);
});
await prueba('Fede (vinculado a mano) se compara de cero: su etapa y email distintos esperan al coordinador', async () => {
	assert.deepEqual((await abiertos()).filter((k) => k.first_name === 'Federico').map((k) => k.field).sort(), ['email', 'etapa']);
});
await prueba('«usar el del Sheet» en un archivado lo vuelve al pipeline con la etapa del Sheet', async () => {
	const k = (await abiertos()).find((x) => x.first_name === 'Federico' && x.field === 'etapa');
	await resolverConflicto(ctx, k.id, 'sheet');
	const f = await persona('Federico');
	assert.equal(f.pipeline_status, 'active'); assert.equal(f.stage, 'rec');
});
await prueba('«dejar así» cierra el conflicto y no vuelve a aparecer', async () => {
	const k = (await abiertos()).find((x) => x.first_name === 'Federico' && x.field === 'email');
	await resolverConflicto(ctx, k.id, 'dismissed');
	await sincronizar(ctx, 'boton');
	assert.ok(!(await abiertos()).some((x) => x.first_name === 'Federico'));
});

console.log('4ª corrida (sin cambios)');
escritas = 0;
const antes = await q(`select count(*)::int n from public.person_events`);
const r4 = await sincronizar(ctx, 'semanal');
await prueba('sin cambios no escribe ni actualiza nada', async () => {
	assert.equal(escritas, 0); assert.equal(r4.actualizadas, 0);
	assert.deepEqual(await q(`select count(*)::int n from public.person_events`), antes);
});

console.log('Seguridad');
await prueba('sin token ni rol admin, la base no deja sincronizar', async () => {
	await assert.rejects(() => sincronizar({ ...ctx, token: 'otro-token-cualquiera-0123456789abcdefgh' }, 'boton'), /Sin permiso/);
});
await prueba('si Google falla, queda registrado y no se aplica nada', async () => {
	await assert.rejects(() => sincronizar({ ...ctx, sheets: { ...sheets, leer: async () => { throw new Error('Google no responde (ejemplo)'); } } }, 'semanal'));
	const [u] = await q(`select ok, error from public.sheet_sync_runs order by id desc limit 1`);
	assert.equal(u.ok, false); assert.match(u.error, /Google no responde/);
});

console.log('Conexión con Google (llave inventada, sin red)');
await prueba('firma el pedido de acceso con la llave del robot y escribe en las celdas correctas', async () => {
	const { generateKeyPairSync, createVerify } = await import('node:crypto');
	const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	const llave = JSON.stringify({ client_email: 'robot@ejemplo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
	/** @type {{ url: string, body: any }[]} */
	const pedidos = [];
	const fetchFalso = async (/** @type {string} */ url, /** @type {any} */ o = {}) => {
		pedidos.push({ url, body: o.body });
		if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 'ejemplo', expires_in: 3600 }));
		if (o.method === 'POST') return new Response('{}');
		return new Response(JSON.stringify({ values: hoja }));
	};
	const s = crearSheets({ llave, sheetId: 'ID-DE-EJEMPLO', fetch: /** @type {any} */ (fetchFalso) });
	assert.equal((await s.leer()).length, hoja.length);
	await s.escribir([{ fila: 5, columna: 27, valor: '=MALICIA()' }]);
	const jwt = new URLSearchParams(pedidos[0].body).get('assertion') ?? '';
	const [h, c, f] = jwt.split('.');
	const v = createVerify('RSA-SHA256'); v.update(`${h}.${c}`);
	assert.ok(v.verify(publicKey, Buffer.from(f, 'base64url')), 'la firma no verifica');
	const w = JSON.parse(pedidos.at(-1).body);
	assert.equal(w.data[0].range, 'Latam!AB5');
	assert.equal(w.data[0].values[0][0], "'=MALICIA()", 'un texto que empieza con = tiene que quedar como texto');
	assert.equal(pedidos.filter((p) => p.url.includes('oauth2')).length, 1, 'el acceso se pide una sola vez');
});

console.log(`\n${ok} pruebas pasaron.`);
