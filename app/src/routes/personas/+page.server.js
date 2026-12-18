import { requireView } from '#lib/server/guard.js';
import { loadPeople, loadChurches } from '#lib/server/pipeline.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps } = await requireView(parent, 'people');
	const d = url.searchParams.get('dashboard');
	const a = url.searchParams.get('alerta');
	return {
		people: await loadPeople(locals.supabase, caps),
		// iglesias de la red: el buscador también las encuentra (y abre su ficha)
		churches: caps.team ? await loadChurches(locals.supabase) : [],
		dashboard: d && ['si', 'anciano', 'todavia'].includes(d) ? d : 'all',
		alerta: a && ['alguna', 'vencida', 'trabado', 'contacto'].includes(a) ? a : 'todas'
	};
}
