import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { contexto, contextoNotion, robot, notionConectado, sincronizarTodo } from '#lib/server/sheet/conexion.js';
import { resolverConflicto, accionPendiente } from '#lib/server/sheet/sync.js';
import { resolverConflictoNotion, accionNotion } from '#lib/server/notion/sync.js';
import { CAMPO_NOMBRE, mostrar } from '#lib/server/sheet/campos.js';
import { CAMPO_NOMBRE as CAMPO_NOTION } from '#lib/server/notion/campos.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	await requireView(parent, 'sync');
	const db = locals.supabase;
	/** @type {[{ data: any[] | null }, { data: any[] | null }, { data: any[] | null }, { count: number | null }, { data: any[] | null }, { count: number | null }]} */
	const [runs, conflicts, pending, links, npending, nlinks] = await Promise.all([
		db.from('sheet_sync_runs').select('id, origin, created_at, ok, summary, error').order('created_at', { ascending: false }).limit(8),
		db.from('sheet_conflicts').select('id, field, source, app_value, sheet_value, reason, person:people(id, first_name, last_name, region_id, city, country)').eq('status', 'open').order('id'),
		db.from('sheet_pending').select('id, kind, sheet_key, data, person:people!sheet_pending_person_id_fkey(id, first_name, last_name, region_id, stage, city, country), candidate:people!sheet_pending_candidate_id_fkey(id, first_name, last_name, city, country, pipeline_status)').order('id'),
		db.from('sheet_links').select('person_id', { count: 'exact', head: true }),
		db.from('notion_pending').select('id, kind, page_id, data, person:people!notion_pending_person_id_fkey(id, first_name, last_name, city, country), candidate:people!notion_pending_candidate_id_fkey(id, first_name, last_name, city, country)').order('id'),
		db.from('notion_links').select('person_id', { count: 'exact', head: true })
	]);
	return {
		robot: robot(),
		notion: notionConectado(),
		vinculadas: links.count ?? 0,
		vinculadasNotion: nlinks.count ?? 0,
		runs: runs.data ?? [],
		conflicts: (conflicts.data ?? []).map((k) => k.source === 'notion'
			? { ...k, campo: CAMPO_NOTION[/** @type {keyof typeof CAMPO_NOTION} */ (k.field)] ?? k.field, app: k.app_value || '(vacío)', sheet: k.sheet_value || '(vacío)' }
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

/** @param {any} r */
function resumen(r) {
	const partes = [];
	if (r.sheet) partes.push(`Sheet: ${r.sheet.vinculadas} personas comparadas, ${r.sheet.actualizadas} cambios en la app, ${r.sheet.celdas_escritas} celdas escritas, ${r.sheet.conflictos} conflictos${r.sheet.sacar ? `, ${r.sheet.sacar} para sacar` : ''}${r.sheet.quitadas ? `, ${r.sheet.quitadas} quitadas por otra persona` : ''}.`);
	if (r.notion) partes.push(`Notion: ${r.notion.vinculadas} fichas comparadas, ${r.notion.actualizadas} cambios en la app, ${r.notion.paginas_escritas} páginas actualizadas, ${r.notion.paginas_creadas} creadas allá, ${r.notion.fichas_creadas} fichas nuevas en la app, ${r.notion.conflictos} conflictos${r.notion.quedan_para_notion ? `. Quedan ${r.notion.quedan_para_notion} cambios para Notion: vuelve a presionar el botón` : ''}.`);
	return partes.join(' ');
}

/** @type {import('./$types').Actions} */
export const actions = {
	sincronizar: async ({ locals }) => {
		const r = await sincronizarTodo(locals.supabase, 'boton');
		if (r.errores.length) return fail(400, { error: r.errores.join(' · '), ok: resumen(r) || undefined });
		return { ok: `Listo. ${resumen(r)}` };
	},
	resolver: async ({ locals, request }) => {
		const f = await request.formData();
		const eleccion = String(f.get('eleccion'));
		if (!['app', 'sheet', 'dismissed'].includes(eleccion)) return fail(400, { error: 'Elección inválida.' });
		const deNotion = f.get('source') === 'notion';
		try {
			if (deNotion) await resolverConflictoNotion(contextoNotion(locals.supabase), Number(f.get('id')), /** @type {any} */ (eleccion));
			else await resolverConflicto(contexto(locals.supabase), Number(f.get('id')), /** @type {any} */ (eleccion));
			const otro = deNotion ? 'Notion' : 'el Sheet';
			return { ok: eleccion === 'app' ? `Listo: se escribió en ${otro}.` : eleccion === 'sheet' ? `Listo: la app tomó el valor de ${otro}.` : 'Listo: cada lado queda como está.' };
		} catch (e) { return fail(400, { error: mensaje(e) }); }
	},
	pendiente: async ({ locals, request }) => {
		const f = await request.formData();
		const accion = String(f.get('accion'));
		if (!(accion in LISTO)) return fail(400, { error: 'Acción inválida.' });
		try {
			await accionPendiente(contexto(locals.supabase), Number(f.get('id')), accion, hoy());
			return { ok: LISTO[/** @type {keyof typeof LISTO} */ (accion)] };
		} catch (e) { return fail(400, { error: mensaje(e) }); }
	},
	notion: async ({ locals, request }) => {
		const f = await request.formData();
		const accion = String(f.get('accion'));
		if (!(accion in LISTO_NOTION)) return fail(400, { error: 'Acción inválida.' });
		try {
			await accionNotion(contextoNotion(locals.supabase), Number(f.get('id')), accion, hoy());
			return { ok: LISTO_NOTION[/** @type {keyof typeof LISTO_NOTION} */ (accion)] };
		} catch (e) { return fail(400, { error: mensaje(e) }); }
	}
};
