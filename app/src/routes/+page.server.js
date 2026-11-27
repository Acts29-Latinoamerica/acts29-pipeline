import { redirect } from '@sveltejs/kit';
import { VIEWS } from '#lib/access.js';
import { loadChurches, loadNextEval, loadPeople } from '#lib/server/pipeline.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const { views, caps, roles } = await parent();
	if (!roles.length) return { people: [], churches: [], nextEval: null };
	// El plantador (y quien no tenga el mapa) va a su primera sección
	if (!views.includes('map')) redirect(303, VIEWS[/** @type {keyof typeof VIEWS} */ (views[0])].href);
	const [people, churches, nextEval] = await Promise.all([
		loadPeople(locals.supabase, caps),
		loadChurches(locals.supabase),
		loadNextEval(locals.supabase, caps)
	]);
	return { people, churches, nextEval };
}
