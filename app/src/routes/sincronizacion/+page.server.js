import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { contexto, robot } from '#lib/server/sheet/conexion.js';
import { sincronizar, resolverConflicto, accionPendiente } from '#lib/server/sheet/sync.js';
import { CAMPO_NOMBRE, mostrar } from '#lib/server/sheet/campos.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	await requireView(parent, 'sync');
	const db = locals.supabase;
	/** @type {[{ data: any[] | null }, { data: any[] | null }, { data: any[] | null }, { count: number | null }]} */
	const [runs, conflicts, pending, links] = await Promise.all([
		db.from('sheet_sync_runs').select('id, origin, created_at, ok, summary, error').order('created_at', { ascending: false }).limit(6),
		db.from('sheet_conflicts').select('id, field, app_value, sheet_value, reason, person:people(id, first_name, last_name, region_id, city, country)').eq('status', 'open').order('id'),
		db.from('sheet_pending').select('id, kind, sheet_key, data, person:people!sheet_pending_person_id_fkey(id, first_name, last_name, region_id, stage, city, country), candidate:people!sheet_pending_candidate_id_fkey(id, first_name, last_name, city, country, pipeline_status)').order('id'),
		db.from('sheet_links').select('person_id', { count: 'exact', head: true })
	]);
	return {
		robot: robot(),
		vinculadas: links.count ?? 0,
		runs: runs.data ?? [],
		conflicts: (conflicts.data ?? []).map((k) => ({
			...k, campo: CAMPO_NOMBRE[/** @type {keyof typeof CAMPO_NOMBRE} */ (k.field)] ?? k.field,
			app: mostrar(k.field, k.app_value), sheet: mostrar(k.field, k.sheet_value)
		})),
		pending: (pending.data ?? []).map((x) => ({ ...x, etapa: x.data?.etapa ? mostrar('etapa', x.data.etapa) : null }))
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

/** @type {import('./$types').Actions} */
export const actions = {
	sincronizar: async ({ locals }) => {
		try {
			const r = await sincronizar(contexto(locals.supabase), 'boton', hoy());
			return { ok: `Listo: ${r.vinculadas} personas comparadas, ${r.actualizadas} actualizadas en la app, ${r.celdas_escritas} celdas escritas en el Sheet, ${r.conflictos} conflictos${r.sacar ? `, ${r.sacar} para sacar del Sheet` : ''}${r.quitadas ? `, ${r.quitadas} quitadas del Sheet por otra persona` : ''}.` };
		} catch (e) { return fail(400, { error: mensaje(e) }); }
	},
	resolver: async ({ locals, request }) => {
		const f = await request.formData();
		const eleccion = String(f.get('eleccion'));
		if (!['app', 'sheet', 'dismissed'].includes(eleccion)) return fail(400, { error: 'Elección inválida.' });
		try {
			await resolverConflicto(contexto(locals.supabase), Number(f.get('id')), /** @type {'app'|'sheet'|'dismissed'} */ (eleccion));
			return { ok: eleccion === 'app' ? 'Listo: se escribió en el Sheet.' : eleccion === 'sheet' ? 'Listo: la app tomó el valor del Sheet.' : 'Listo: cada lado queda como está.' };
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
	}
};
