import { requireView } from '#lib/server/guard.js';

/** Quienes salieron del pipeline: no aparecen en el mapa ni en el pipeline, pero su ficha queda. */
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	await requireView(parent, 'archive');
	const { data } = await locals.supabase.from('people')
		.select('id, first_name, last_name, region_id, country, city, stage, pipeline_status, left_on, left_note, church_name, church:churches(name)')
		.neq('pipeline_status', 'active')
		.order('left_on', { ascending: false, nullsFirst: false })
		.order('last_name');
	return { people: /** @type {any[]} */ (data ?? []) };
}
