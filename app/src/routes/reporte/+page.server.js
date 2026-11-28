import { requireView } from '#lib/server/guard.js';

// §9d: el reporte anual se calcula solo con lo que hay en la app.
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	await requireView(parent, 'report');
	const db = locals.supabase;
	const hoy = new Date().getFullYear();
	const anio = Number(url.searchParams.get('anio')) || hoy;
	const desde = `${anio}-01-01`, hasta = `${anio}-12-31`;
	const [personas, evs, iglesias, acts, budgets, gastos] = await Promise.all([
		db.from('people').select('stage, region_id, pipeline_status, pipeline_since').not('stage', 'is', null),
		db.from('assessment_events').select('id, city, country, start_date, end_date, applicants:assessment_event_applicants(recommendation)').eq('status', 'done').gte('start_date', desde).lte('start_date', hasta).order('start_date'),
		db.from('churches').select('id, name, kind, city, country, region_id, member_since').eq('member_since', anio).not('kind', 'is', null),
		db.from('activities').select('id, type, region_id, start_date, media:activity_media!activity_media_activity_id_fkey(count)').gte('start_date', desde).lte('start_date', hasta),
		db.from('budgets').select('region_id, amount_usd').eq('year', anio),
		db.from('expenses').select('region_id, amount_usd').gte('spent_on', desde).lte('spent_on', hasta)
	]);
	const igl = iglesias.data ?? [];
	const { data: pastores } = igl.length ? await db.from('people').select('church_id, first_name, last_name').in('church_id', igl.map((c) => c.id)) : { data: [] };
	const ps = personas.data ?? [];
	return {
		anio, hoy,
		anios: Array.from({ length: hoy - 2018 + 1 }, (_, i) => hoy - i),
		contactos: ps.filter((p) => String(p.pipeline_since ?? '').startsWith(String(anio))).length,
		activos: ps.filter((p) => p.pipeline_status === 'active').map((p) => ({ stage: p.stage, region_id: p.region_id })),
		evaluaciones: (evs.data ?? []).map((e) => ({ ...e, n: e.applicants.length, rec: e.applicants.filter((a) => a.recommendation && a.recommendation !== 'not_recommended').length })),
		iglesias: igl.map((c) => ({ ...c, pastores: (pastores ?? []).filter((p) => p.church_id === c.id).map((p) => `${p.first_name} ${p.last_name}`) })),
		actividades: (acts.data ?? []).map((a) => ({ type: a.type, region_id: a.region_id, start_date: a.start_date, fotos: /** @type {any} */ (a.media)?.[0]?.count ?? 0 })),
		presupuesto: Object.fromEntries((budgets.data ?? []).map((b) => [b.region_id, Number(b.amount_usd)])),
		gastos: (gastos.data ?? []).map((g) => ({ region_id: g.region_id, amount_usd: Number(g.amount_usd) }))
	};
}
