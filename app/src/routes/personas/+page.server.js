import { requireView } from '#lib/server/guard.js';
import { loadPeople } from '#lib/server/pipeline.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps } = await requireView(parent, 'people');
	const d = url.searchParams.get('dashboard');
	const a = url.searchParams.get('alerta');
	return {
		people: await loadPeople(locals.supabase, caps),
		dashboard: d && ['si', 'anciano', 'todavia'].includes(d) ? d : 'all',
		alerta: a && ['alguna', 'vencida', 'trabado', 'contacto'].includes(a) ? a : 'todas'
	};
}
