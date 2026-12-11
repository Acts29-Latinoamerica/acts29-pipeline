import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';
import { contexto, contextoNotion, robot, notionConectado } from '#lib/server/sheet/conexion.js';
import { ejecutarSync, DESTINOS } from '#lib/server/sync/motor.js';
import { resolverConflicto, accionPendiente } from '#lib/server/sheet/sync.js';
import { resolverConflictoNotion, accionNotion } from '#lib/server/notion/sync.js';
import { CAMPO_NOMBRE, mostrar } from '#lib/server/sheet/campos.js';
import { CAMPO_NOMBRE as CAMPO_NOTION } from '#lib/server/notion/campos.js';
import { hacerRespaldo } from '#lib/server/respaldo.js';
import { carpetaRespaldos, linkCarpeta } from '#lib/server/drive.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const db = locals.supabase;
	// las consultas salen ya, junto con la revisión del permiso (la base igual filtra)
	const datos = Promise.all([
		db.from('sheet_sync_runs').select('id, origin, created_at, ok, summary, error').order('created_at', { ascending: false }).limit(8),
		db.from('sheet_conflicts').select('id, field, source, app_value, sheet_value, reason, person:people(id, first_name, last_name, region_id, city, country)').eq('status', 'open').order('id'),
		db.from('sheet_pending').select('id, kind, sheet_key, data, person:people!sheet_pending_person_id_fkey(id, first_name, last_name, region_id, stage, city, country), candidate:people!sheet_pending_candidate_id_fkey(id, first_name, last_name, city, country, pipeline_status)').order('id'),
		db.from('sheet_links').select('person_id', { count: 'exact', head: true }),
		db.from('notion_pending').select('id, kind, page_id, data, person:people!notion_pending_person_id_fkey(id, first_name, last_name, city, country), candidate:people!notion_pending_candidate_id_fkey(id, first_name, last_name, city, country)').order('id'),
		db.from('notion_links').select('person_id', { count: 'exact', head: true }),
		db.from('sync_estado').select('destino, intento_at, ok_at, error, errores_seguidos'),
		db.from('sync_control').select('corriendo_desde, llamado_at, fallos, fin_at').maybeSingle(),
		db.from('sync_cola').select('created_at').order('created_at').limit(1),
		db.from('sync_cola').select('id', { count: 'exact', head: true }),
		db.from('respaldos').select('id, created_at, origen, ok, archivo_nombre, bytes, tablas, filas, error, aviso').order('id', { ascending: false }).limit(5),
		db.from('respaldos').select('created_at').eq('ok', true).order('id', { ascending: false }).limit(1)
	]);
	await requireView(parent, 'sync');
	/** @type {[{ data: any[] | null }, { data: any[] | null }, { data: any[] | null }, { count: number | null }, { data: any[] | null }, { count: number | null }, { data: any[] | null }, { data: any }, { data: any[] | null }, { count: number | null }, { data: any[] | null }, { data: any[] | null }]} */
	const [runs, conflicts, pending, links, npending, nlinks, estado, control, primera, cola, respaldos, respaldoBien] = /** @type {any} */ (await datos);
	const carpeta = carpetaRespaldos();
	const porDestino = new Map((estado.data ?? []).map((e) => [e.destino, e]));
	return {
		auto: {
			// cada destino conectado, con su última vez bien y su último error
			destinos: DESTINOS.filter((d) => d.conectado()).map((d) => ({ id: d.id, nombre: d.nombre, ...(porDestino.get(d.id) ?? {}) })),
			enCola: cola.count ?? 0,
			esperandoDesde: primera.data?.[0]?.created_at ?? null,
			corriendo: !!control.data?.corriendo_desde && Date.now() - Date.parse(control.data.corriendo_desde) < 3 * 60_000,
			fallos: control.data?.fallos ?? 0
		},
		robot: robot(),
		notion: notionConectado(),
		// copias de seguridad de la base al Drive (PRODUCT.md §15)
		respaldo: {
			carpeta: carpeta ? linkCarpeta(carpeta) : null,
			ultimas: respaldos.data ?? [],
			ultimaBien: respaldoBien.data?.[0] ?? null
		},
		// clave de verificación del webhook de Notion (la manda Notion al crear la suscripción;
		// se pega una sola vez en Notion › Pipeline A29 › Webhooks › Verify). Solo el administrador la ve.
		claveNotion: /** @type {string | null} */ ((await locals.supabase.rpc('sync_secreto', { p_fuente: 'notion' })).data ?? null),
		vinculadas: links.count ?? 0,
		vinculadasNotion: nlinks.count ?? 0,
		runs: runs.data ?? [],
		conflicts: (conflicts.data ?? []).map((k) => k.source === 'notion'
			? { ...k, campo: CAMPO_NOTION[/** @type {keyof typeof CAMPO_NOTION} */ (k.field)] ?? k.field, app: k.app_value || tr(locals.lang, '(vacío)'), sheet: k.sheet_value || tr(locals.lang, '(vacío)') }
			: { ...k, campo: CAMPO_NOMBRE[/** @type {keyof typeof CAMPO_NOMBRE} */ (k.field)] ?? k.field, app: mostrar(k.field, k.app_value), sheet: mostrar(k.field, k.sheet_value) }),
		pending: (pending.data ?? []).map((x) => ({ ...x, etapa: x.data?.etapa ? mostrar('etapa', x.data.etapa) : null })),
		notionPending: npending.data ?? []
	};
}

/** @param {unknown} e */
const mensaje = (e) => (e instanceof Error ? e.message : String(e));
const hoy = () => new Date().toISOString().slice(0, 10);
const SALIO = 'Listo: motivo guardado. Queda en el Archivo.';
const LISTO = {
	crear: 'Listo: persona creada en la app.',
	vincular: 'Listo: quedaron unidas. La próxima sincronización compara sus datos.',
	agregar: 'Listo: persona agregada al final del Sheet.',
	ignorar: 'Listo: no se vuelve a mostrar.',
	todavia: 'Listo: queda esperando para el Sheet.',
	anciano: 'Listo: marcado como anciano de su iglesia; no va al Dashboard.',
	si: 'Listo: va al Dashboard.',
	quitar: 'Listo: fila borrada del Sheet. La ficha sigue en la app.',
	volver: 'Listo: volvió al pipeline y sigue en el Dashboard.',
	m_abandono: SALIO, m_transicion: SALIO, m_pausa: SALIO, m_no_recomendado: SALIO,
	m_establecida: 'Listo: pasó a miembro de iglesia establecida.',
	m_error: 'Listo: volvió al pipeline y se agregó de nuevo al Sheet.'
};
const LISTO_NOTION = {
	crear: 'Listo: ficha creada en la app («todavía no» para el Dashboard).',
	vincular: 'Listo: quedaron unidas.',
	ignorar: 'Listo: esa ficha de Notion no se vuelve a mostrar.',
	s_transicion: SALIO, s_abandono: SALIO, s_pausa: SALIO, s_no_recomendado: SALIO,
	anciano: 'Listo: marcado como anciano de su iglesia.',
	mantener: 'Listo: queda como en la app; la próxima sincronización corrige el Status en Notion.'
};

/** @param {any} r @param {import('#lib/i18n/core.js').Lang} lang */
function resumen(r, lang) {
	const partes = [];
	if (r.sheet) partes.push(tr(lang, 'Sheet: {a} personas comparadas, {b} cambios en la app, {c} celdas escritas, {d} conflictos', { a: r.sheet.vinculadas, b: r.sheet.actualizadas, c: r.sheet.celdas_escritas, d: r.sheet.conflictos })
		+ (r.sheet.agregadas ? tr(lang, ', {n} agregadas al Sheet', { n: r.sheet.agregadas }) : '') + (r.sheet.sacadas ? tr(lang, ', {n} quitadas del Sheet', { n: r.sheet.sacadas }) : '')
		+ (r.sheet.sacar ? tr(lang, ', {n} para sacar', { n: r.sheet.sacar }) : '') + (r.sheet.quitadas ? tr(lang, ', {n} quitadas por otra persona', { n: r.sheet.quitadas }) : '') + '.');
	if (r.notion) partes.push(tr(lang, 'Notion: {a} fichas comparadas, {b} cambios en la app, {c} páginas actualizadas, {d} creadas allá, {e} fichas nuevas en la app, {f} conflictos', { a: r.notion.vinculadas, b: r.notion.actualizadas, c: r.notion.paginas_escritas, d: r.notion.paginas_creadas, e: r.notion.fichas_creadas, f: r.notion.conflictos })
		+ (r.notion.quedan_para_notion ? tr(lang, '. Quedan {n} cambios para Notion: vuelve a presionar el botón', { n: r.notion.quedan_para_notion }) : '')
		+ (r.notion.iglesias_fecha_miembro ? tr(lang, '. Fecha de membresía traída para {n} iglesias', { n: r.notion.iglesias_fecha_miembro }) : '')
		+ (r.notion.fechas_miembro_a_notion ? tr(lang, '. {n} fechas de membresía escritas en Notion', { n: r.notion.fechas_miembro_a_notion }) : '')
		+ (r.notion.fecha_miembro_sin_iglesia?.length ? tr(lang, '. Con «Fecha miembro A29» pero sin iglesia en la app: {lista}', { lista: r.notion.fecha_miembro_sin_iglesia.join(', ') }) : '') + '.');
	return partes.join(' ');
}

/** @type {import('./$types').Actions} */
export const actions = {
	sincronizar: async ({ locals }) => {
		const r = await ejecutarSync(locals.supabase, 'boton');
		if (r.ocupado) return fail(409, { error: tr(locals.lang, 'Ya hay una sincronización en curso (empezó sola por un cambio). Espera unos segundos y recarga la página.') });
		if (r.errores.length) return fail(400, { error: r.errores.join(' · '), ok: resumen(r, locals.lang) || undefined });
		return { ok: tr(locals.lang, 'Listo. {resumen}', { resumen: resumen(r, locals.lang) }) };
	},
	respaldar: async ({ locals }) => {
		// la base revisa que sea administrador (con su sesión)
		const jwt = (await locals.supabase.auth.getSession()).data.session?.access_token;
		if (!jwt) return fail(401, { error: tr(locals.lang, 'Tu sesión venció. Vuelve a entrar.') });
		const r = await hacerRespaldo({ supabase: locals.supabase, jwt, origen: 'boton' });
		if (!r.ok) return fail(400, { error: tr(locals.lang, 'No salió la copia de seguridad: {e}', { e: r.error ?? '' }) });
		return { ok: tr(locals.lang, 'Listo: copia guardada en el Drive ({nombre}).', { nombre: r.nombre ?? '' }) + (r.aviso ? ` ${r.aviso}` : '') };
	},
	resolver: async ({ locals, request }) => {
		const f = await request.formData();
		const eleccion = String(f.get('eleccion'));
		if (!['app', 'sheet', 'dismissed'].includes(eleccion)) return fail(400, { error: tr(locals.lang, 'Elección inválida.') });
		const deNotion = f.get('source') === 'notion';
		try {
			if (deNotion) await resolverConflictoNotion(contextoNotion(locals.supabase), Number(f.get('id')), /** @type {any} */ (eleccion));
			else await resolverConflicto(contexto(locals.supabase), Number(f.get('id')), /** @type {any} */ (eleccion));
			return { ok: tr(locals.lang, eleccion === 'app' ? (deNotion ? 'Listo: se escribió en Notion.' : 'Listo: se escribió en el Sheet.') : eleccion === 'sheet' ? (deNotion ? 'Listo: la app tomó el valor de Notion.' : 'Listo: la app tomó el valor de el Sheet.') : 'Listo: cada lado queda como está.') };
		} catch (e) { return fail(400, { error: mensaje(e) }); }
	},
	pendiente: async ({ locals, request }) => {
		const f = await request.formData();
		const accion = String(f.get('accion'));
		if (!(accion in LISTO)) return fail(400, { error: tr(locals.lang, 'Acción inválida.') });
		try {
			await accionPendiente(contexto(locals.supabase), Number(f.get('id')), accion, hoy());
			return { ok: tr(locals.lang, LISTO[/** @type {keyof typeof LISTO} */ (accion)]) };
		} catch (e) { return fail(400, { error: mensaje(e) }); }
	},
	notion: async ({ locals, request }) => {
		const f = await request.formData();
		const accion = String(f.get('accion'));
		if (!(accion in LISTO_NOTION)) return fail(400, { error: tr(locals.lang, 'Acción inválida.') });
		try {
			await accionNotion(contextoNotion(locals.supabase), Number(f.get('id')), accion, hoy());
			return { ok: tr(locals.lang, LISTO_NOTION[/** @type {keyof typeof LISTO_NOTION} */ (accion)]) };
		} catch (e) { return fail(400, { error: mensaje(e) }); }
	}
};
