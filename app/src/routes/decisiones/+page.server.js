import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';

/** Solo el administrador: la base no le da estas filas a nadie más. */
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const { user } = await requireView(parent, 'decisiones');
	const db = locals.supabase;
	const PERSONA = 'person:people(id, first_name, last_name, email, city, country, region_id, stage, next_action)';
	const [dec, hecho, tareas, mensajes, evals] = await Promise.all([
		db.from('decisiones').select(`id, titulo, que_paso, recomendacion, email_asunto, email_cuerpo, gmail_hilo, siguiente, responsable, fecha, urgente, estado, pedido, created_at, bot:bot_keys(nombre), ${PERSONA}`)
			.in('estado', ['pendiente', 'cambio']).order('urgente', { ascending: false }).order('created_at'),
		db.from('equipo_hecho').select('id, tipo, detalle, created_at, deshecho_at, bot:bot_keys(nombre), person:people(id, first_name, last_name)').order('created_at', { ascending: false }).limit(60),
		db.from('people').select('id, first_name, last_name, city, stage, assessment_step, next_action, due_date, last_contact_on').eq('action_owner', 'coordinator').eq('pipeline_status', 'active')
			.eq('is_example', false).not('stage', 'is', null).not('next_action', 'is', null),
		// lo que sube una tarea: quién escribió y espera respuesta, y quién tiene su evaluación cerca
		db.from('messages').select('person_id, created_at').eq('from_team', false).is('read_at', null),
		db.from('assessment_event_applicants').select('person_id, event:assessment_events!inner(start_date, status, is_example)')
			.gte('event.start_date', new Date().toISOString().slice(0, 10)).in('event.status', ['planned', 'draft']).eq('event.is_example', false)
	]);
	// quien escribió y no tiene una tarea a cargo del coordinador también espera respuesta
	const yaEstan = new Set((tareas.data ?? []).map((p) => p.id));
	const faltan = [...new Set((mensajes.data ?? []).map((m) => m.person_id))].filter((id) => !yaEstan.has(id));
	const { data: escribieron } = faltan.length
		? await db.from('people').select('id, first_name, last_name, city, stage, assessment_step, due_date, last_contact_on').in('id', faltan).eq('is_example', false).not('stage', 'is', null)
		: { data: [] };
	const responder = (escribieron ?? []).map((p) => ({ ...p, next_action: tr(locals.lang, 'Leer su mensaje y responderle') }));
	return { decisiones: /** @type {any[]} */ (dec.data ?? []), hecho: /** @type {any[]} */ (hecho.data ?? []), tareas: [...(tareas.data ?? []), ...responder],
		mensajes: mensajes.data ?? [], evaluaciones: (evals.data ?? []).map((/** @type {any} */ e) => ({ person_id: e.person_id, fecha: e.event.start_date })),
		 error: dec.error?.message ?? hecho.error?.message ?? tareas.error?.message ?? mensajes.error?.message ?? evals.error?.message ?? '', cuenta: user?.email ?? '' };
}
