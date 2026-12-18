// Lecturas compartidas del mapa y de Personas. Todo pasa por RLS:
// cada cuenta recibe solo lo que su rol permite.

// email, mentor, iglesia que envía y nombre de la iglesia: para el buscador de Personas
const PERSON_COLS = 'id, first_name, last_name, email, region_id, country, city, church_id, church_name, church:churches(name), sending_church, mentor_name, stage, assessment_step, next_action, action_owner, due_date, dashboard, stage_since, pipeline_since, last_contact_on';

// Seguimiento del coordinador (próxima acción, responsable, fechas y lo que genera
// las alertas): solo le llega a quien tiene caps.seguimiento (PRODUCT.md §3).
const SEGUIMIENTO = ['next_action', 'action_owner', 'due_date', 'stage_since', 'pipeline_since', 'last_contact_on'];

/** @param {import('@supabase/supabase-js').SupabaseClient} sb @param {{ team: boolean, seguimiento?: boolean }} caps */
export async function loadPeople(sb, caps) {
	if (!caps.team) return [];
	const { data, error } = await sb.from('people').select(PERSON_COLS)
		.not('stage', 'is', null).eq('pipeline_status', 'active')
		.order(caps.seguimiento ? 'due_date' : 'last_name', { ascending: true, nullsFirst: false });
	if (error) throw new Error(error.message);
	if (caps.seguimiento) return data ?? [];
	return (data ?? []).map((p) => {
		const q = /** @type {Record<string, any>} */ ({ ...p });
		for (const k of SEGUIMIENTO) delete q[k];
		return /** @type {typeof p} */ (q);
	});
}

/** @param {import('@supabase/supabase-js').SupabaseClient} sb */
export async function loadChurches(sb) {
	const [{ data: churches, error }, { data: pastors }] = await Promise.all([
		sb.from('churches').select('id, name, kind, region_id, country, city, address_text, address_lat, address_lng, member_since, launch_date, autos').not('kind', 'is', null).order('name'),
		sb.rpc('church_pastors')
	]);
	if (error) throw new Error(error.message);
	/** @type {Map<number, { person_id: number | null, name: string }[]>} */
	const byChurch = new Map();
	for (const p of pastors ?? []) {
		const list = byChurch.get(p.church_id) ?? [];
		list.push({ person_id: p.person_id, name: `${p.first_name} ${p.last_name.split(' ')[0]}` });
		byChurch.set(p.church_id, list);
	}
	return (churches ?? []).map((c) => ({ ...c, pastors: byChurch.get(c.id) ?? [] }));
}

/** @param {import('@supabase/supabase-js').SupabaseClient} sb @param {{ team: boolean }} caps */
export async function loadNextEval(sb, caps) {
	if (!caps.team) return null;
	const today = new Date().toISOString().slice(0, 10);
	const { data } = await sb.from('assessment_events').select('id, city, country, start_date, end_date, status')
		.gte('end_date', today).in('status', ['planned', 'draft']).order('start_date').limit(1).maybeSingle();
	return data;
}
