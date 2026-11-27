// Prueba de la sincronización con el Sheet, con DATOS INVENTADOS (todos marcados como
// ejemplo) y sin conectarse a nada: la base es un Postgres en memoria (PGlite) con las
// migraciones reales, y el Sheet es una tabla en memoria con la forma de la pestaña Latam.
//
// Uso (desde la carpeta app):
//   PGLITE=<carpeta donde está instalado @electric-sql/pglite> node scripts/probar-sincronizacion.mjs
// PGlite no es dependencia de la app: se instala aparte (npm i @electric-sql/pglite en otra carpeta).
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { sincronizar, resolverConflicto, accionPendiente } from '../src/lib/server/sheet/sync.js';
import { crearSheets } from '../src/lib/server/sheet/google.js';
import { planificar, MARCADOR_QUITADA } from '../src/lib/server/sheet/plan.js';
import { leerTabla } from '../src/lib/server/sheet/campos.js';

const dir = process.env.PGLITE;
if (!dir) { console.error('Falta PGLITE=<carpeta con @electric-sql/pglite instalado>'); process.exit(1); }
const { PGlite } = await import(pathToFileURL(createRequire(dir + '/package.json').resolve('@electric-sql/pglite')).href);

const MIG = new URL('../supabase/migrations/', import.meta.url);
const TOKEN = 'ejemplo-token-de-prueba-0123456789abcdef';
const ADMIN = '00000000-0000-4000-8000-00000000ad01';
const HOY = '2026-11-28';
const db = new PGlite();
// auth.uid() lee un valor de la sesión: así la prueba puede «entrar» como admin o como nadie.
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('prueba.uid', true), '')::uuid $$;
  create schema vault;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  insert into vault.decrypted_secrets values ('sheet_sync_token', '${TOKEN}');`);
// todas las migraciones salvo la del reloj (pg_cron y pg_net no existen en PGlite)
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj') && !x.includes('mi_cuenta')).sort())
	await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
await db.exec(`
  insert into auth.users (id, email) values ('${ADMIN}', 'admin@ejemplo.test');
  insert into public.user_roles (user_id, role) values ('${ADMIN}', 'admin');`);
const comoAdmin = (/** @type {boolean} */ si) => db.exec(`set prueba.uid = '${si ? ADMIN : ''}'`);

// ---------- personas de ejemplo en la app ----------
await db.exec(`
insert into public.churches (name, kind, region_id, country, city, is_example) values ('Iglesia Ejemplo Norte', 'established', 'cam', 'Guatemala', 'Ciudad de Guatemala', true);
insert into public.people (first_name, last_name, region_id, country, city, email, stage, pipeline_status, church_name, church_id, dashboard, is_example) values
  ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ana@ejemplo.test', 'rec', 'active', null, null, 'todavia', true),
  ('Beto', 'Ejemplo', 'cs', 'Chile', 'Santiago', 'beto@ejemplo.test', 'ass', 'active', 'Iglesia Ejemplo Sur', null, 'todavia', true),
  ('Carla', 'Ejemplo', 'mex', 'México', 'Monterrey', null, 'c1', 'active', null, null, 'todavia', true),
  ('Dario', 'Ejemplo', 'and', 'Perú', 'Cusco', 'dario@ejemplo.test', 'ent', 'active', null, null, 'si', true),
  ('Federico', 'Ejemplos', 'atl', 'Colombia', 'Cali', 'fede.viejo@ejemplo.test', null, 'archived', null, null, 'todavia', true),
  ('Hugo', 'Ejemplo', 'cs', 'Argentina', 'Rosario', 'hugo@ejemplo.test', 'rec', 'active', null, null, 'todavia', true),
  ('Iris', 'Ejemplo', 'cam', 'Guatemala', 'Ciudad de Guatemala', 'iris@ejemplo.test', 'ass', 'active', null, 1, 'anciano', true);`);

// ---------- Sheet de ejemplo (misma forma que la pestaña Latam) ----------
const T = ['Region', 'Subregion', 'Date added to the Pipeline', 'Name', 'Email (required by march 1st)', 'Country', 'City', 'Primary Language', 'Pipeline Stage', 'Has Planter Been Assessed Yet?', 'Date of assessment (or Planned) (month/year)', 'Launch', 'Launch Date', 'Name of new Church plant'];
const fila = (/** @type {string[]} */ ...c) => c;
/** @type {string[][]} */
const hoja = [
	fila('', '', '', '', '', 'Next CP Assessment Conferences (ejemplo)'),
	fila('', '', '', '', '', 'Ejemplo City', 'Mar-2027'),
	T,
	fila('Latam', 'Southern Cone', '1/5/2025', 'Ana Ejemplo', 'ana@ejemplo.test', 'Uruguay', 'Montevideo', 'Spanish', 'Recruit', 'No'),
	fila('Latam', 'Southern Cone', '2/5/2025', 'Beto Ejemplo', 'beto@ejemplo.test', 'Chile', 'Santiago', 'Spanish', 'Cohort 1', 'Yes', 'Mar-2026', '', '', 'Iglesia Ejemplo Sur'),
	fila('Latam', 'Mexico', '3/5/2025', 'Carla Ejemplo', '', 'Mexico', 'Monterrey, Nuevo León', 'Spanish', 'Cohort 1', 'Yes'),
	fila('Latam', 'Andine', '4/5/2025', 'Eva Muestra', 'eva@ejemplo.test', 'Peru', 'Lima', 'Spanish', 'Train', 'No'),
	fila('Latam', 'Atlantic', '5/5/2025', 'Fede Ejemplos', 'fede@ejemplo.test', 'Colombia', 'Cali', 'Spanish', 'Recruit', 'No'),
	fila('Latam', 'Atlantic', '6/5/2025', 'Gina Ejemplo', 'gina@ejemplo.test', 'Colombia', 'Bogotá', 'Spanish', 'Planting?', 'No'),
	fila('Latam', 'Central Am', '7/5/2025', 'Iris Ejemplo', 'iris@ejemplo.test', 'Guatemala', 'Guatemala City', 'Spanish', 'Assessment', 'No')
];
let escritas = 0;
const sheets = {
	leer: async () => hoja.map((r) => [...r]),
	escribir: async (/** @type {{ fila: number, columna: number, valor: string }[]} */ celdas) => {
		for (const c of celdas) { const r = (hoja[c.fila - 1] ??= []); while (r.length <= c.columna) r.push(''); r[c.columna] = c.valor; escritas++; }
	},
	borrarFila: async (/** @type {number} */ n) => { hoja.splice(n - 1, 1); escritas++; }
};
const rpc = async (/** @type {string} */ fn, /** @type {any} */ a) => {
	if (fn === 'sheet_sync_state') return /** @type {any} */ ((await db.query('select public.sheet_sync_state($1) r', [a.p_token])).rows[0]).r;
	if (fn === 'sheet_sync_apply') return /** @type {any} */ ((await db.query('select public.sheet_sync_apply($1::jsonb, $2, $3) r', [JSON.stringify(a.p_plan), a.p_origin, a.p_token])).rows[0]).r;
	if (fn === 'registrar_salida') { await db.query('select public.registrar_salida($1, $2, $3::date, $4, $5::public.stage)', [a.p_person, a.p_motivo, a.p_fecha, a.p_nota, a.p_etapa]); return null; }
	throw new Error('rpc desconocida ' + fn);
};
const ctx = { rpc, sheets, token: TOKEN, incluirEjemplo: true };
const q = async (/** @type {string} */ sql) => (await db.query(sql)).rows;
const persona = async (/** @type {string} */ n) => /** @type {any} */ ((await q(`select * from public.people where first_name = '${n}'`))[0]);
const celda = (/** @type {string} */ nombre, /** @type {number} */ col) => hoja.find((r) => r[3] === nombre)?.[col];
const abiertos = async () => q(`select k.id, p.first_name, k.field, k.app_value, k.sheet_value from public.sheet_conflicts k join public.people p on p.id = k.person_id where k.status = 'open' order by k.id`);
const pendientes = async () => /** @type {any[]} */ (await q(`select x.id, x.kind, x.sheet_key, p.first_name persona, c.first_name candidato, x.data from public.sheet_pending x left join public.people p on p.id = x.person_id left join public.people c on c.id = x.candidate_id order by x.id`));
const pend = async (/** @type {string} */ kind, /** @type {string} */ quien) => (await pendientes()).find((x) => x.kind === kind && (x.persona === quien || x.candidato === quien || x.sheet_key?.includes(quien.toLowerCase())));
let ok = 0;
const prueba = async (/** @type {string} */ nombre, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', nombre); };
const sync = (/** @type {'boton'|'semanal'} */ o = 'boton') => sincronizar(ctx, o, HOY);

// ---------- 1ª corrida: arranque ----------
console.log('1ª corrida (arranque)');
const r1 = await sync();
await prueba('une por email (Ana, Beto, Iris) y por nombre sin email (Carla)', async () => {
	const l = await q(`select p.first_name, l.linked_by from public.sheet_links l join public.people p on p.id = l.person_id order by 1`);
	assert.deepEqual(l.map((x) => `${x.first_name}:${x.linked_by}`), ['Ana:email', 'Beto:email', 'Carla:nombre', 'Iris:email']);
});
await prueba('quien estaba en «todavía no» pero aparece en el Sheet pasa a «sí» (el Sheet manda)', async () => {
	assert.equal((await persona('Ana')).dashboard, 'si'); assert.equal((await persona('Carla')).dashboard, 'si');
});
await prueba('no pisa nada al arrancar: la etapa distinta de Beto queda como conflicto', async () => {
	assert.equal((await persona('Beto')).stage, 'ass');
	assert.deepEqual((await abiertos()).map((k) => `${k.first_name}.${k.field}:${k.app_value}|${k.sheet_value}`), ['Beto.etapa:ass|c1']);
	assert.equal(escritas, 0);
});
await prueba('«Monterrey, Nuevo León» del Sheet es igual a «Monterrey» de la app', async () => {
	assert.ok(!(await abiertos()).some((k) => k.field === 'ciudad'));
});
await prueba('listas: Eva nueva, Fede dudosa, Dario falta, Hugo esperando, Iris (anciana) para sacar, aviso de etapa rara', async () => {
	const p = await pendientes();
	assert.ok(p.some((x) => x.kind === 'nueva' && x.sheet_key === 'sheet:eva@ejemplo.test'));
	assert.ok(p.some((x) => x.kind === 'dudosa' && x.candidato === 'Federico'));
	assert.ok(p.some((x) => x.kind === 'falta' && x.persona === 'Dario'));
	assert.ok(p.some((x) => x.kind === 'espera' && x.persona === 'Hugo'));
	assert.ok(p.some((x) => x.kind === 'sacar' && x.persona === 'Iris' && /anciano/.test(x.data.motivo)));
	assert.ok(p.some((x) => x.kind === 'aviso' && /Planting/.test(x.data.texto)));
	assert.ok(!(await abiertos()).some((k) => k.first_name === 'Iris'), 'a una anciana no se le comparan campos');
	assert.equal(r1.conflictos, 1);
});

// ---------- el coordinador elige ----------
console.log('Resolver el conflicto');
await resolverConflicto(ctx, (await abiertos())[0].id, 'app');
await prueba('«quedarse con la app» escribe Assessment en la fila de Beto', async () => {
	assert.equal(celda('Beto Ejemplo', 8), 'Assessment');
	assert.equal((await abiertos()).length, 0);
});

// ---------- cambios de un lado y del otro ----------
console.log('2ª corrida (cambios)');
/** @type {string[]} */ (hoja.find((r) => r[3] === 'Ana Ejemplo'))[8] = 'Train';                // solo el Sheet
await db.exec(`update public.people set city = 'Guadalupe' where first_name = 'Carla'`); // solo la app
/** @type {string[]} */ (hoja.find((r) => r[3] === 'Beto Ejemplo'))[5] = 'Argentina';           // los dos
await db.exec(`update public.people set country = 'Paraguay' where first_name = 'Beto'`);
/** @type {string[]} */ (hoja.find((r) => r[3] === 'Beto Ejemplo'))[10] = 'Apr-2026';           // evaluación: va al historial
escritas = 0;
const r2 = await sync('semanal');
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

// ---------- listas ----------
console.log('Listas para decidir');
await accionPendiente(ctx, (await pend('nueva', 'eva')).id, 'crear', HOY);
await accionPendiente(ctx, (await pend('falta', 'Dario')).id, 'agregar', HOY);
await accionPendiente(ctx, (await pend('dudosa', 'Federico')).id, 'vincular', HOY);
await accionPendiente(ctx, (await pend('nueva', 'gina')).id, 'ignorar', HOY);
await accionPendiente(ctx, (await pend('espera', 'Hugo')).id, 'anciano', HOY);
await prueba('«crear en la app» crea a Eva en Entrenamiento, región Andina, ya marcada para el Dashboard', async () => {
	const e = await persona('Eva');
	assert.equal(e.stage, 'ent'); assert.equal(e.region_id, 'and'); assert.equal(e.country, 'Perú'); assert.equal(e.dashboard, 'si');
});
await prueba('«agregar al Sheet» escribe a Dario en la primera fila libre, en inglés', async () => {
	const d = /** @type {string[]} */ (hoja.find((r) => r[3] === 'Dario Ejemplo'));
	assert.ok(d, 'falta la fila');
	assert.equal(d[5], 'Peru'); assert.equal(d[1], 'Andine'); assert.equal(d[8], 'Train'); assert.equal(d[0], 'Latam');
	assert.equal(hoja.indexOf(d), 10);
});
await prueba('«es anciano» saca a Hugo de la lista de espera para siempre', async () => {
	assert.equal((await persona('Hugo')).dashboard, 'anciano');
});
const iris = await pend('sacar', 'Iris');
await accionPendiente(ctx, iris.id, 'quitar', HOY);
await prueba('«quitar del Sheet» borra la fila de Iris (las de abajo suben) y la desvincula', async () => {
	assert.ok(!hoja.some((r) => r[3] === 'Iris Ejemplo'));
	assert.equal((await q(`select count(*)::int n from public.sheet_links l join public.people p on p.id = l.person_id where p.first_name = 'Iris'`))[0].n, 0);
	assert.ok(hoja.some((r) => r[3] === 'Dario Ejemplo'), 'no borró otra fila');
});

console.log('3ª corrida');
escritas = 0;
await sync();
await prueba('ya no quedan nuevas, faltan ni esperas; Gina ignorada no vuelve; Hugo e Iris no aparecen', async () => {
	const p = await pendientes();
	assert.ok(!p.some((x) => ['nueva', 'dudosa', 'falta', 'espera'].includes(x.kind)), JSON.stringify(p.map((x) => x.kind + ':' + (x.persona ?? x.sheet_key))));
	assert.ok(!p.some((x) => x.persona === 'Iris' || x.persona === 'Hugo'));
	assert.equal(escritas, 0);
});
await prueba('Federico (archivado) está en el Sheet: aparece para sacar, con la opción «volvió al pipeline»', async () => {
	const f = await pend('sacar', 'Federico');
	assert.equal(f.data.accion, 'volver');
});
await comoAdmin(true);
await accionPendiente(ctx, (await pend('sacar', 'Federico')).id, 'volver', HOY);
await prueba('«volvió al pipeline» lo reactiva con la etapa del Sheet y marcado para el Dashboard', async () => {
	const f = await persona('Federico');
	assert.equal(f.pipeline_status, 'active'); assert.equal(f.stage, 'rec'); assert.equal(f.dashboard, 'si');
});
await sync();
await prueba('Federico (vinculado a mano) se compara de cero: su email distinto espera al coordinador', async () => {
	assert.deepEqual((await abiertos()).filter((k) => k.first_name === 'Federico').map((k) => k.field), ['email']);
});
await prueba('«dejar así» cierra el conflicto y no vuelve a aparecer', async () => {
	const k = (await abiertos()).find((x) => x.first_name === 'Federico' && x.field === 'email');
	await resolverConflicto(ctx, k.id, 'dismissed');
	await sync();
	assert.ok(!(await abiertos()).some((x) => x.first_name === 'Federico'));
});

// ---------- salidas ----------
console.log('Salidas');
escritas = 0;
hoja.splice(hoja.findIndex((r) => r[3] === 'Carla Ejemplo'), 1); // otro administrador borra a Carla a mano
await sync();
await prueba('fila borrada a mano en el Sheet → se respeta: Carla sale del pipeline y se pide el motivo', async () => {
	const c = await persona('Carla');
	assert.equal(c.pipeline_status, 'archived'); assert.equal(c.left_note, MARCADOR_QUITADA); assert.equal(c.stage, 'c1');
	assert.ok(await pend('quitada', 'Carla'));
	assert.equal(escritas, 0);
});
await sync();
await prueba('la pregunta sigue en pie en la corrida siguiente hasta que se conteste', async () => {
	assert.ok(await pend('quitada', 'Carla'));
});
await accionPendiente(ctx, (await pend('quitada', 'Carla')).id, 'm_error', HOY);
await prueba('«fue un error» la vuelve al pipeline en Cohort 1 y la agrega de nuevo al Sheet', async () => {
	const c = await persona('Carla');
	assert.equal(c.pipeline_status, 'active'); assert.equal(c.stage, 'c1'); assert.equal(c.left_note, null);
	assert.equal(celda('Carla Ejemplo', 8), 'Cohort 1');
});
await db.query(`select public.registrar_salida((select id from public.people where first_name = 'Ana'), 'abandono', '2026-11-20', 'dejó de responder (ejemplo)')`);
await sync();
await prueba('salida registrada en la app → Ana pasa a «para sacar del Sheet» y se borra con el botón', async () => {
	const a = await pend('sacar', 'Ana');
	assert.match(a.data.motivo, /abandonó/);
	await accionPendiente(ctx, a.id, 'quitar', HOY);
	assert.ok(!hoja.some((r) => r[3] === 'Ana Ejemplo'));
	await sync();
	assert.ok(!(await pendientes()).some((x) => x.persona === 'Ana'));
	assert.equal((await persona('Ana')).pipeline_status, 'archived');
});
await prueba('«pasó a iglesia establecida» pide que tenga iglesia vinculada', async () => {
	await assert.rejects(() => db.query(`select public.registrar_salida((select id from public.people where first_name = 'Dario'), 'establecida')`), /iglesia miembro/);
});
await prueba('si desaparecen muchas filas de golpe no saca a nadie y avisa', async () => {
	const gente = Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, first_name: 'Ej' + i, last_name: 'Ejemplo', email: `e${i}@ejemplo.test`, country: 'Chile', region_id: 'cs', city: 'Santiago', stage: 'rec', assessment_step: null, pipeline_status: 'active', church_id: null, church_name: null, church: null, dashboard: /** @type {const} */ ('si'), is_example: true }));
	const { plan } = planificar({ tabla: leerTabla([T]), estado: { people: gente, links: gente.map((p) => ({ person_id: p.id, sheet_key: `sheet:${p.email}`, sheet_row: 5, base_sheet: {}, base_app: {}, linked_by: 'email' })), conflicts: [], ignored: [] }, incluirEjemplo: true, hoy: HOY });
	assert.equal(plan.updates.length, 0); assert.equal(plan.unlinks.length, 0);
	assert.ok(plan.pending.some((x) => x.kind === 'aviso' && /Desaparecieron 6 filas/.test(x.data.texto)));
});
await comoAdmin(false);

console.log('Corrida sin cambios');
escritas = 0;
const antes = await q(`select count(*)::int n from public.person_events`);
const r4 = await sync('semanal');
await prueba('sin cambios no escribe ni actualiza nada', async () => {
	assert.equal(escritas, 0); assert.equal(r4.actualizadas, 0);
	assert.deepEqual(await q(`select count(*)::int n from public.person_events`), antes);
});

console.log('Seguridad');
await prueba('sin token ni rol admin, la base no deja sincronizar ni registrar salidas', async () => {
	await assert.rejects(() => sincronizar({ ...ctx, token: 'otro-token-cualquiera-0123456789abcdefgh' }, 'boton'), /Sin permiso/);
	await assert.rejects(() => db.query(`select public.registrar_salida((select id from public.people where first_name = 'Beto'), 'pausa')`), /Solo un administrador/);
});
await prueba('si Google falla, queda registrado y no se aplica nada', async () => {
	await assert.rejects(() => sincronizar({ ...ctx, sheets: { ...sheets, leer: async () => { throw new Error('Google no responde (ejemplo)'); } } }, 'semanal'));
	const [u] = await q(`select ok, error from public.sheet_sync_runs order by id desc limit 1`);
	assert.equal(u.ok, false); assert.match(u.error, /Google no responde/);
});

console.log('Conexión con Google (llave inventada, sin red)');
await prueba('firma el pedido de acceso con la llave del robot, escribe en las celdas correctas y borra la fila pedida', async () => {
	const { generateKeyPairSync, createVerify } = await import('node:crypto');
	const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	const llave = JSON.stringify({ client_email: 'robot@ejemplo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
	/** @type {{ url: string, body: any }[]} */
	const pedidos = [];
	const fetchFalso = async (/** @type {string} */ url, /** @type {any} */ o = {}) => {
		pedidos.push({ url, body: o.body });
		if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 'ejemplo', expires_in: 3600 }));
		if (url.includes('fields=')) return new Response(JSON.stringify({ sheets: [{ properties: { sheetId: 1724, title: 'Latam' } }, { properties: { sheetId: 9, title: 'Otra' } }] }));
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
	const w = JSON.parse(pedidos.at(-1)?.body);
	assert.equal(w.data[0].range, 'Latam!AB5');
	assert.equal(w.data[0].values[0][0], "'=MALICIA()", 'un texto que empieza con = tiene que quedar como texto');
	await s.borrarFila(12);
	const b = JSON.parse(pedidos.at(-1)?.body).requests[0].deleteDimension.range;
	assert.deepEqual(b, { sheetId: 1724, dimension: 'ROWS', startIndex: 11, endIndex: 12 });
	assert.equal(pedidos.filter((p) => p.url.includes('oauth2')).length, 1, 'el acceso se pide una sola vez');
});

console.log(`\n${ok} pruebas pasaron.`);
