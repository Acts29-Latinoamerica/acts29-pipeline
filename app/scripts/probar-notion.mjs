// Prueba de la sincronización con Notion, con DATOS INVENTADOS (todas las personas son de
// ejemplo) y sin conectarse a nada: Postgres en memoria (PGlite) con las migraciones reales
// y una base de Notion de mentira con las mismas propiedades que «Partners, Candidates & Aplicants».
//
// Uso (desde la carpeta app):
//   PGLITE=<carpeta donde está instalado @electric-sql/pglite> node scripts/probar-notion.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { sincronizarNotion, resolverConflictoNotion, accionNotion } from '../src/lib/server/notion/sync.js';
import { crearNotion } from '../src/lib/server/notion/api.js';
import { MAX_PAGINAS } from '../src/lib/server/notion/plan.js';
import { STUBS } from './stubs-supabase.mjs';

const dir = process.env.PGLITE;
if (!dir) { console.error('Falta PGLITE=<carpeta con @electric-sql/pglite instalado>'); process.exit(1); }
const { PGlite } = await import(pathToFileURL(createRequire(dir + '/package.json').resolve('@electric-sql/pglite')).href);

const MIG = new URL('../supabase/migrations/', import.meta.url);
const TOKEN = 'ejemplo-token-de-prueba-0123456789abcdef';
const ADMIN = '00000000-0000-4000-8000-00000000ad01';
const HOY = '2026-11-28';
const db = new PGlite();
await db.exec(STUBS(TOKEN));
const migraciones = readdirSync(MIG).filter((x) => x.endsWith('.sql') && !x.includes('reloj') && !x.includes('mi_cuenta')).sort();
const corte = migraciones.findIndex((x) => x.includes('notion'));
const antesDeNotion = migraciones.slice(0, corte);
for (const f of antesDeNotion) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));
await db.exec(`insert into auth.users (id, email) values ('${ADMIN}', 'admin@ejemplo.test'); insert into public.user_roles (user_id, role) values ('${ADMIN}', 'admin');`);

// ---------- personas de ejemplo en la app (como quedaron después de la importación) ----------
const PAG = (/** @type {number} */ n) => `0000000000000000000000000000${String(n).padStart(4, '0')}`;
await db.exec(`
insert into public.people (first_name, last_name, region_id, country, city, email, stage, pipeline_status, dashboard, whatsapp, mentor_name, next_action, is_example) values
  ('Ana', 'Ejemplo', 'cs', 'Uruguay', 'Montevideo', 'ana@ejemplo.test', 'rec', 'active', 'si', '+598 1111', 'Coach Uno (ejemplo)', 'Llamarla (ejemplo)', true),
  ('Beto', 'Ejemplo', 'cs', 'Chile', 'Santiago', 'beto@ejemplo.test', 'ent', 'active', 'si', null, null, null, true),
  ('Carla', 'Ejemplo', 'mex', 'México', 'Puebla', 'carla@ejemplo.test', 'ass', 'active', 'si', null, null, null, true),
  ('Federico', 'Ejemplos', 'atl', 'Colombia', 'Cali', 'fede.viejo@ejemplo.test', 'rec', 'active', 'todavia', null, null, null, true);
insert into private.import_map (clave, tabla, fila) select 'notion:${PAG(1)}', 'people', id from public.people where first_name = 'Ana';`);
for (const f of migraciones.slice(corte)) await db.exec(readFileSync(new URL(f, MIG), 'utf8'));

// ---------- Notion de mentira ----------
/** Propiedad en el formato en que la API de Notion la devuelve. @param {string} tipo @param {any} v */
const leida = (tipo, v) => {
	switch (tipo) {
		case 'title': return { type: 'title', title: v ? [{ plain_text: v }] : [] };
		case 'rich_text': return { type: 'rich_text', rich_text: v ? [{ plain_text: v }] : [] };
		case 'select': return { type: 'select', select: v ? { name: v } : null };
		case 'multi_select': return { type: 'multi_select', multi_select: (v ?? []).map((/** @type {string} */ name) => ({ name })) };
		case 'date': return { type: 'date', date: v ? { start: v } : null };
		case 'phone_number': return { type: 'phone_number', phone_number: v ?? null };
		case 'url': return { type: 'url', url: v ?? null };
	}
};
const TIPO = { Name: 'title', Email: 'rich_text', 'País': 'select', Region: 'select', Ciudad: 'rich_text', 'Nombre Iglesia': 'rich_text', Status: 'select', Whatsapp: 'rich_text',
	'Fecha nacimiento': 'date', 'Dirección personal': 'rich_text', Esposa: 'rich_text', 'Tel esposa': 'phone_number', Redes: 'url', Coach: 'rich_text', 'Próxima acción': 'rich_text',
	'Fecha próxima acción': 'date', 'Formularios aprobados': 'multi_select', 'Formularios en seguimiento': 'multi_select' };
/** @type {Map<string, { id: string, created_time: string, properties: Record<string, any> }>} */
const base = new Map();
const pagina = (/** @type {string} */ id, /** @type {string} */ creada, /** @type {Record<string, any>} */ v) =>
	base.set(id, { id, created_time: creada, properties: Object.fromEntries(Object.entries(TIPO).map(([k, t]) => [k, leida(t, v[k])])) });
/** Convierte lo que escribe la app (formato de escritura) al de lectura. @param {Record<string, any>} props */
const aLectura = (props) => Object.fromEntries(Object.entries(props).map(([k, v]) => {
	if ('title' in v) return [k, leida('title', v.title[0]?.text.content)];
	if ('rich_text' in v) return [k, leida('rich_text', v.rich_text[0]?.text.content)];
	if ('select' in v) return [k, leida('select', v.select?.name)];
	if ('multi_select' in v) return [k, leida('multi_select', v.multi_select.map((/** @type {any} */ o) => o.name))];
	if ('date' in v) return [k, leida('date', v.date?.start)];
	if ('phone_number' in v) return [k, leida('phone_number', v.phone_number)];
	if ('url' in v) return [k, leida('url', v.url)];
	throw new Error('propiedad desconocida ' + k);
}));
let escritas = 0, creadas = 0, siguienteId = 500;
const notion = {
	leer: async () => [...base.values()].map((p) => structuredClone(p)),
	actualizar: async (/** @type {string} */ id, /** @type {Record<string, any>} */ props) => { const p = base.get(id); if (!p) throw new Error('no existe ' + id); Object.assign(p.properties, aLectura(props)); escritas++; },
	crear: async (/** @type {Record<string, any>} */ props) => {
		const id = PAG(++siguienteId); creadas++;
		base.set(id, { id, created_time: `${HOY}T12:00:00Z`, properties: { ...Object.fromEntries(Object.entries(TIPO).map(([k, t]) => [k, leida(t, null)])), ...aLectura(props) } });
		return id;
	}
};
const prop = (/** @type {string} */ id, /** @type {string} */ k) => {
	const v = base.get(id)?.properties[k];
	return v?.title?.[0]?.plain_text ?? v?.rich_text?.[0]?.plain_text ?? v?.select?.name ?? v?.date?.start ?? v?.url ?? v?.phone_number ?? v?.multi_select?.map((/** @type {any} */ o) => o.name) ?? null;
};
const poner = (/** @type {string} */ id, /** @type {string} */ k, /** @type {any} */ v) => { /** @type {any} */ (base.get(id)).properties[k] = leida(/** @type {any} */ (TIPO)[k], v); };

pagina(PAG(1), '2025-03-01T10:00:00Z', { Name: 'Ana Ejemplo', Email: 'ana@ejemplo.test', 'País': 'Uruguay', Region: 'Cono Sur', Ciudad: 'Montevideo, Uruguay', Status: 'Aplicante',
	Whatsapp: '+598 1111 (ejemplo)', Coach: 'Coach Uno (ejemplo)', 'Próxima acción': 'Llamarla (ejemplo)', 'Formularios en seguimiento': ['Antecedentes'] });
pagina(PAG(2), '2025-04-01T10:00:00Z', { Name: 'Beto Ejemplo', Email: 'beto@ejemplo.test', 'País': 'Chile', Region: 'Cono Sur', Ciudad: 'Santiago', Status: 'Aplicante' });
pagina(PAG(3), `${HOY}T09:00:00Z`, { Name: 'Diego Muestra', Email: 'diego@ejemplo.test', 'País': 'Chile', Ciudad: 'Valparaíso', Status: 'Prospecto', Whatsapp: '+56 2222 (ejemplo)', 'Formularios aprobados': ['A29 Values'] });
pagina(PAG(4), '2024-06-01T10:00:00Z', { Name: 'Elena Vieja', Email: 'elena@ejemplo.test', 'País': 'Perú', Status: 'Archivado' });
pagina(PAG(5), `${HOY}T09:00:00Z`, { Name: 'Fede Ejemplos', Email: 'fede@ejemplo.test', 'País': 'Colombia', Ciudad: 'Cali', Status: 'Prospecto' });
pagina(PAG(6), `${HOY}T09:00:00Z`, { Name: 'Gael Ejemplo', 'País': 'Canadá', Region: 'Canadá', Status: 'Prospecto' });
pagina(PAG(7), `${HOY}T09:00:00Z`, { Name: 'Hilda Ejemplo', Status: 'Prospecto' });

const rpc = async (/** @type {string} */ fn, /** @type {any} */ a) => {
	if (fn === 'notion_sync_state') return /** @type {any} */ ((await db.query('select public.notion_sync_state($1) r', [a.p_token])).rows[0]).r;
	if (fn === 'notion_sync_apply') return /** @type {any} */ ((await db.query('select public.notion_sync_apply($1::jsonb, $2, $3) r', [JSON.stringify(a.p_plan), a.p_origin, a.p_token])).rows[0]).r;
	if (fn === 'notion_fechas_miembro') return /** @type {any} */ ((await db.query('select public.notion_fechas_miembro($1::jsonb, $2) r', [JSON.stringify(a.p_items), a.p_token])).rows[0]).r;
	if (fn === 'registrar_salida') { await db.query('select public.registrar_salida($1, $2, $3::date, $4, $5::public.stage)', [a.p_person, a.p_motivo, a.p_fecha, a.p_nota, a.p_etapa]); return null; }
	throw new Error('rpc desconocida ' + fn);
};
const ctx = { rpc, notion, token: TOKEN, incluirEjemplo: true };
const q = async (/** @type {string} */ sql) => /** @type {any[]} */ ((await db.query(sql)).rows);
const persona = async (/** @type {string} */ n) => (await q(`select * from public.people where first_name = '${n}'`))[0];
const pendientes = async () => q(`select x.id, x.kind, x.page_id, p.first_name persona, c.first_name candidato, x.data from public.notion_pending x left join public.people p on p.id = x.person_id left join public.people c on c.id = x.candidate_id order by x.id`);
const abiertos = async () => q(`select k.id, p.first_name, k.field, k.app_value, k.sheet_value from public.sheet_conflicts k join public.people p on p.id = k.person_id where k.status = 'open' and k.source = 'notion' order by k.id`);
let ok = 0;
const prueba = async (/** @type {string} */ nombre, /** @type {() => Promise<void>} */ f) => { await f(); ok++; console.log('  ✓', nombre); };
const sync = () => sincronizarNotion(ctx, 'boton');

console.log('1ª corrida (arranque)');
const r1 = await sync();
await prueba('Ana se une por la importación y Beto por email', async () => {
	const l = await q(`select p.first_name, l.linked_by from public.notion_links l join public.people p on p.id = l.person_id where p.first_name in ('Ana', 'Beto') order by 1`);
	assert.deepEqual(l.map((x) => `${x.first_name}:${x.linked_by}`), ['Ana:importacion', 'Beto:email']);
});
await prueba('las diferencias de arranque en datos extra se aceptan: no pisa ni pregunta', async () => {
	assert.equal((await persona('Ana')).whatsapp, '+598 1111');
	assert.equal(prop(PAG(1), 'Whatsapp'), '+598 1111 (ejemplo)');
	assert.equal((await abiertos()).length, 0);
});
await prueba('lo que manda la app se escribe en Notion: Status de Ana pasa a Prospecto; «Montevideo, Uruguay» no se toca', async () => {
	assert.equal(prop(PAG(1), 'Status'), 'Prospecto');
	assert.equal(prop(PAG(1), 'Ciudad'), 'Montevideo, Uruguay');
	assert.equal(prop(PAG(2), 'Status'), 'Aplicante', 'Beto está en Entrenamiento → Aplicante');
});
await prueba('ficha nueva en Notion → ficha nueva en la app, «todavía no», con sus datos extra y formularios', async () => {
	const d = await persona('Diego');
	assert.equal(d.dashboard, 'todavia'); assert.equal(d.region_id, 'cs'); assert.equal(d.city, 'Valparaíso'); assert.equal(d.whatsapp, '+56 2222 (ejemplo)');
	assert.deepEqual(await q(`select form, status from public.person_forms where person_id = ${d.id}`), [{ form: 'A29 Values', status: 'approved' }]);
	assert.equal(r1.fichas_creadas, 1);
});
await prueba('ficha de la app sin página (Carla) → página nueva en Notion con su Status y región', async () => {
	const id = (await q(`select l.page_id from public.notion_links l join public.people p on p.id = l.person_id where p.first_name = 'Carla'`))[0]?.page_id;
	assert.ok(id);
	assert.equal(prop(id, 'Name'), 'Carla Ejemplo'); assert.equal(prop(id, 'Status'), 'Aplicante'); assert.equal(prop(id, 'Region'), 'Mexico'); assert.equal(prop(id, 'País'), 'México');
});
await prueba('se pregunta: Fede (parecido a Federico) y Elena (vieja, anterior a la importación); Canadá se ignora; Hilda sin país avisa', async () => {
	const p = await pendientes();
	assert.ok(p.some((x) => x.kind === 'dudosa' && x.candidato === 'Federico'));
	assert.ok(p.some((x) => x.kind === 'vieja' && x.data.nombre === 'Elena Vieja'));
	assert.ok(p.some((x) => x.kind === 'aviso' && /Hilda/.test(x.data.texto)));
	assert.ok(!(await persona('Gael')) && !(await persona('Elena')));
	assert.ok(!p.some((x) => x.data?.nombre === 'Gael Ejemplo'));
	assert.equal((await q(`select count(*)::int n from public.notion_links l join public.people p on p.id = l.person_id where p.first_name = 'Federico'`))[0].n, 0, 'no le crea página a Federico mientras se pregunta');
});

console.log('2ª corrida (cambios)');
poner(PAG(1), 'Whatsapp', '+598 9999 (ejemplo)');                             // solo Notion
await db.exec(`update public.people set mentor_name = 'Coach Dos (ejemplo)' where first_name = 'Beto'`); // solo la app
poner(PAG(1), 'Próxima acción', 'Mandarle el formulario (ejemplo)');         // los dos
await db.exec(`update public.people set next_action = 'Visitarla (ejemplo)' where first_name = 'Ana'`);
poner(PAG(1), 'Formularios aprobados', ['Antecedentes']);                     // formularios: solo Notion
poner(PAG(1), 'Formularios en seguimiento', []);
poner(PAG(2), 'Status', 'Transición');                                        // alguien marca una salida en Notion
poner(PAG(2), 'Ciudad', 'Viña del Mar');                                      // campo del Sheet cambiado en Notion: llega a la app
escritas = 0;
await sync();
await prueba('cambió solo Notion → la app se actualiza (WhatsApp y formularios)', async () => {
	const a = await persona('Ana');
	assert.equal(a.whatsapp, '+598 9999 (ejemplo)');
	assert.deepEqual(await q(`select form, status from public.person_forms where person_id = ${a.id}`), [{ form: 'Antecedentes', status: 'approved' }]);
});
await prueba('cambió solo la app → se escribe en Notion (coach de Beto)', async () => {
	assert.equal(prop(PAG(2), 'Coach'), 'Coach Dos (ejemplo)');
});
await prueba('cambiaron los dos → conflicto «Notion», sin tocar ninguno', async () => {
	assert.deepEqual((await abiertos()).map((k) => `${k.first_name}.${k.field}`), ['Ana.proxima']);
	assert.equal((await persona('Ana')).next_action, 'Visitarla (ejemplo)');
	assert.equal(prop(PAG(1), 'Próxima acción'), 'Mandarle el formulario (ejemplo)');
});
await prueba('Status «Transición» puesto a mano en Notion → se pregunta y no se pisa', async () => {
	const p = await pendientes();
	assert.ok(p.some((x) => x.kind === 'status' && x.persona === 'Beto' && x.data.status === 'Transición'));
	assert.equal(prop(PAG(2), 'Status'), 'Transición');
});
await prueba('un campo del Sheet cambiado en Notion llega a la app y no se revierte (17 dic 2026)', async () => {
	assert.equal(prop(PAG(2), 'Ciudad'), 'Viña del Mar');
	assert.equal((await persona('Beto')).city, 'Viña del Mar');
	assert.ok((await q(`select summary from public.person_events where summary like 'Ciudad según Notion%'`)).length === 1);
});

console.log('Elecciones');
await db.exec(`set prueba.uid = '${ADMIN}'`);
await accionNotion(ctx, (await pendientes()).find((x) => x.kind === 'status').id, 's_transicion', HOY);
await prueba('«registrar salida: transición» → Beto sale del pipeline y Notion ya coincide', async () => {
	assert.equal((await persona('Beto')).pipeline_status, 'former_member');
	await sync();
	assert.ok(!(await pendientes()).some((x) => x.kind === 'status'));
	assert.equal(prop(PAG(2), 'Status'), 'Transición');
});
await resolverConflictoNotion(ctx, (await abiertos())[0].id, 'app');
await prueba('conflicto: «quedarme con la app» escribe la próxima acción en Notion', async () => {
	assert.equal(prop(PAG(1), 'Próxima acción'), 'Visitarla (ejemplo)');
	assert.equal((await abiertos()).length, 0);
});
const P = await pendientes();
await accionNotion(ctx, P.find((x) => x.kind === 'dudosa').id, 'vincular', HOY);
await accionNotion(ctx, P.find((x) => x.kind === 'vieja').id, 'ignorar', HOY);
await sync();
await prueba('Fede queda unido a Federico; Elena no vuelve; no hay duplicados', async () => {
	assert.equal((await q(`select count(*)::int n from public.notion_links l join public.people p on p.id = l.person_id where p.first_name = 'Federico'`))[0].n, 1);
	assert.ok(!(await pendientes()).some((x) => x.kind === 'vieja' || x.kind === 'dudosa'));
	assert.equal((await q(`select count(*)::int n from public.people where first_name in ('Fede', 'Elena')`))[0].n, 0);
});
await prueba('«todavía no» se refleja en Notion: Federico (vinculado) queda como Prospecto', async () => {
	assert.equal(prop(PAG(5), 'Status'), 'Prospecto');
});

console.log('Iglesia renombrada y el más reciente gana (17 dic 2026)');
await db.exec(`insert into public.churches (name, kind, region_id, country, city, is_example) values ('Iglesia Vieja (ejemplo)', 'established', 'cs', 'Uruguay', 'Montevideo', true);
  update public.people set church_id = (select id from public.churches where name = 'Iglesia Vieja (ejemplo)') where first_name in ('Ana', 'Carla');`);
await sync(); // las páginas de Ana y Carla toman el nombre de la iglesia
const paginaCarla = (await q(`select l.page_id from public.notion_links l join public.people p on p.id = l.person_id where p.first_name = 'Carla'`))[0].page_id;
await prueba('la iglesia de la app llega a las páginas de sus pastores', async () => {
	assert.equal(prop(PAG(1), 'Nombre Iglesia'), 'Iglesia Vieja (ejemplo)');
	assert.equal(prop(paginaCarla, 'Nombre Iglesia'), 'Iglesia Vieja (ejemplo)');
});
poner(PAG(1), 'Nombre Iglesia', 'Iglesia Nueva (ejemplo)');                   // se renombra en la página de Ana
const rIglesia = await sync();
await prueba('renombrada en Notion → se renombra la iglesia en la app, no se revierte, y pasa a la página de Carla', async () => {
	assert.equal((await q(`select name from public.churches where is_example and city = 'Montevideo'`))[0].name, 'Iglesia Nueva (ejemplo)');
	assert.equal(prop(PAG(1), 'Nombre Iglesia'), 'Iglesia Nueva (ejemplo)');
	assert.equal(prop(paginaCarla, 'Nombre Iglesia'), 'Iglesia Nueva (ejemplo)');
	assert.equal(rIglesia.iglesias_renombradas, 1);
	assert.ok(rIglesia.a_la_app > 0, 'pide otra corrida para que llegue al Sheet');
	const r = await sync();
	assert.equal(r.paginas_escritas, 0, 'la corrida siguiente ya no escribe nada');
	assert.equal((await abiertos()).length, 0);
});
poner(PAG(2), 'Email', 'beto.notion@ejemplo.test');
/** @type {any} */ (base.get(PAG(2))).last_edited_time = '2099-01-01T00:00:00Z'; // Notion editado después
await db.exec(`update public.people set email = 'beto.app@ejemplo.test' where first_name = 'Beto'`);
await sync();
await prueba('cambiaron los dos → gana el más reciente (Notion) y queda en el historial', async () => {
	assert.equal((await persona('Beto')).email, 'beto.notion@ejemplo.test');
	assert.equal(prop(PAG(2), 'Email'), 'beto.notion@ejemplo.test');
	assert.equal((await abiertos()).length, 0);
});
/** @type {any} */ (base.get(PAG(2))).last_edited_time = '2000-01-01T00:00:00Z';
poner(PAG(2), 'Coach', 'Coach Notion (ejemplo)');
await db.exec(`update public.people set mentor_name = 'Coach App (ejemplo)' where first_name = 'Beto'`);
await sync();
await prueba('cambiaron los dos y la app es más reciente → gana la app y se escribe en Notion', async () => {
	assert.equal((await persona('Beto')).mentor_name, 'Coach App (ejemplo)');
	assert.equal(prop(PAG(2), 'Coach'), 'Coach App (ejemplo)');
});

console.log('Muchos cambios');
await db.exec(`insert into public.people (first_name, last_name, region_id, country, city, stage, is_example)
  select 'Muestra' || i, 'Ejemplo', 'cs', 'Uruguay', 'Salto', 'rec', true from generate_series(1, 30) i`);
escritas = 0; creadas = 0;
const r3 = await sync();
await prueba(`Notion cambia de a una página: se crean ${MAX_PAGINAS} y el resto queda para la próxima`, async () => {
	assert.equal(creadas, MAX_PAGINAS); assert.equal(r3.quedan_para_notion, 30 - MAX_PAGINAS);
	const r4 = await sync();
	assert.equal(creadas, 30, 'en la corrida siguiente se crean las que faltaban'); assert.equal(r4.quedan_para_notion, 0);
});
escritas = 0; creadas = 0;
const antes = await q(`select count(*)::int n from public.person_events`);
const r5 = await sync();
await prueba('sin cambios no escribe ni actualiza nada', async () => {
	assert.equal(escritas + creadas, 0); assert.equal(r5.actualizadas, 0);
	assert.deepEqual(await q(`select count(*)::int n from public.person_events`), antes);
});

console.log('Seguridad');
await db.exec(`set prueba.uid = ''`);
await prueba('sin token ni rol admin, la base no deja sincronizar', async () => {
	await assert.rejects(() => sincronizarNotion({ ...ctx, token: 'otro-token-cualquiera-0123456789abcdefgh' }, 'boton'), /Sin permiso/);
});
await prueba('si Notion falla al escribir, lo hecho se guarda y lo demás se reintenta', async () => {
	await db.exec(`update public.people set mentor_name = 'Coach Tres (ejemplo)' where first_name in ('Ana', 'Carla')`);
	let n = 0;
	const fallona = { ...notion, actualizar: async (/** @type {string} */ id, /** @type {any} */ p) => { if (++n === 2) throw new Error('Notion no responde (ejemplo)'); return notion.actualizar(id, p); } };
	await assert.rejects(() => sincronizarNotion({ ...ctx, notion: fallona }, 'boton'), /Se guardó lo demás/);
	const r = await sync();
	assert.equal(r.paginas_escritas, 1, 'la que falló se escribe en la corrida siguiente');
	assert.equal(prop(PAG(1), 'Coach'), 'Coach Tres (ejemplo)');
});
await prueba('la API: pide de a 100, pasa la versión y crea en la fuente de datos', async () => {
	/** @type {any[]} */ const pedidos = [];
	const f = async (/** @type {string} */ url, /** @type {any} */ o) => {
		pedidos.push({ url, o });
		if (url.endsWith('/query')) { const b = JSON.parse(o.body); return new Response(JSON.stringify(b.start_cursor ? { results: [{ id: 'b' }], has_more: false } : { results: [{ id: 'a' }], has_more: true, next_cursor: 'c1' })); }
		return new Response(JSON.stringify({ id: '1234-abcd' }));
	};
	const api = crearNotion({ token: 'secreto-de-ejemplo', dataSourceId: 'DS-EJEMPLO', fetch: /** @type {any} */ (f), pausa: 0 });
	assert.deepEqual((await api.leer()).map((x) => x.id), ['a', 'b']);
	assert.equal(await api.crear({}), '1234abcd');
	assert.equal(JSON.parse(pedidos.at(-1).o.body).parent.data_source_id, 'DS-EJEMPLO');
	assert.equal(pedidos[0].o.headers['Notion-Version'], '2025-09-03');
});

console.log(`\n${ok} pruebas pasaron.`);
