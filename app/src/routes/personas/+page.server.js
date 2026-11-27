import { requireView } from '#lib/server/guard.js';
import { loadPeople } from '#lib/server/pipeline.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps } = await requireView(parent, 'people');
	const d = url.searchParams.get('dashboard');
	return { people: await loadPeople(locals.supabase, caps), dashboard: d && ['si', 'anciano', 'todavia'].includes(d) ? d : 'all' };
}
