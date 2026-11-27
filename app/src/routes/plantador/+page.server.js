import { requireView } from '#lib/server/guard.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ parent }) {
	await requireView(parent, 'planter');
	return {};
}
