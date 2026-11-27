import { requireView } from '#lib/server/guard.js';
import { loadPeople } from '#lib/server/pipeline.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const { caps } = await requireView(parent, 'people');
	return { people: await loadPeople(locals.supabase, caps) };
}
