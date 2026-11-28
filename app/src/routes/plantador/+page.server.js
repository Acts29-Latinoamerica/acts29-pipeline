import { requireView } from '#lib/server/guard.js';

// Solo lo que el plantador puede ver de su ficha (§7). Nada de «Solo equipo».
const COLS = 'id, first_name, last_name, city, country, email, stage, assessment_step, pipeline_status, next_action, action_owner, due_date,'
	+ ' recommendation_conditions, reevaluation_date, shared_growth, planter_note, church_name, user_id,'
	+ ' church:churches(id, name, kind, address_text, address_lat)';

/** @param {App.Locals} locals @param {number} id */
async function datosDe(locals, id) {
	const db = locals.supabase;
	const [{ data: p }, { data: forms }, { data: docs }] = await Promise.all([
		db.from('people').select(COLS).eq('id', id).maybeSingle(),
		db.from('person_forms').select('form, status').eq('person_id', id),
		db.from('person_documents').select('id, title, uploaded_at').eq('person_id', id).eq('kind', 'pedido').order('created_at')
	]);
	return { p, forms: forms ?? [], docs: docs ?? [] };
}

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps, user } = await requireView(parent, 'planter');
	const db = locals.supabase;

	if (!caps.admin) {
		// el plantador: su propia ficha
		const { data: mia } = await db.from('people').select('id').eq('user_id', user?.id ?? '').maybeSingle();
		if (!mia) return { modo: /** @type {const} */ ('sin-ficha'), cuenta: user?.email ?? '' };
		return { modo: /** @type {const} */ ('propio'), ...(await datosDe(locals, mia.id)), cuenta: user?.email ?? '' };
	}

	// administrador: bandeja de mensajes y vista previa de cualquier persona del pipeline
	const [{ data: personas }, { data: mensajes }] = await Promise.all([
		db.from('people').select('id, first_name, last_name, city, stage, assessment_step, pipeline_status, user_id, email')
			.not('stage', 'is', null).in('pipeline_status', ['active', 'paused', 'not_recommended']).order('last_name'),
		db.from('messages').select('person_id, from_team, read_at, created_at, body').order('created_at', { ascending: false }).limit(1000)
	]);
	/** @type {Record<number, { ultimo: string, texto: string, deEl: boolean, noLeidos: number }>} */
	const conv = {};
	for (const m of mensajes ?? []) {
		const c = (conv[m.person_id] ??= { ultimo: m.created_at, texto: m.body.slice(0, 90), deEl: !m.from_team, noLeidos: 0 });
		if (!m.from_team && !m.read_at) c.noLeidos++;
	}
	const pedido = Number(url.searchParams.get('id'));
	const lista = personas ?? [];
	const elegido = lista.find((x) => x.id === pedido)?.id
		?? Object.entries(conv).sort((a, b) => b[1].noLeidos - a[1].noLeidos || b[1].ultimo.localeCompare(a[1].ultimo))[0]?.[0]
		?? lista.find((x) => x.stage === 'ass')?.id ?? null;
	const sel = elegido ? await datosDe(locals, Number(elegido)) : null;
	return { modo: /** @type {const} */ ('equipo'), personas: lista, conv, elegido: elegido ? Number(elegido) : null, ...(sel ?? { p: null, forms: [], docs: [] }), cuenta: user?.email ?? '' };
}
