import { requireView } from '#lib/server/guard.js';

/** Solo el administrador: la base no le da estas filas a nadie más. */
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const { user } = await requireView(parent, 'decisiones');
	const db = locals.supabase;
	const PERSONA = 'person:people(id, first_name, last_name, email, city, country, region_id, stage, next_action)';
	const [dec, hecho, tareas] = await Promise.all([
		db.from('decisiones').select(`id, titulo, que_paso, recomendacion, email_asunto, email_cuerpo, gmail_hilo, siguiente, responsable, fecha, urgente, estado, pedido, created_at, bot:bot_keys(nombre), ${PERSONA}`)
			.in('estado', ['pendiente', 'cambio']).order('urgente', { ascending: false }).order('created_at'),
		db.from('equipo_hecho').select('id, tipo, detalle, created_at, deshecho_at, bot:bot_keys(nombre), person:people(id, first_name, last_name)').order('created_at', { ascending: false }).limit(60),
		db.from('people').select('id, first_name, last_name, city, stage, next_action, due_date').eq('action_owner', 'coordinator').eq('pipeline_status', 'active')
			.eq('is_example', false).not('stage', 'is', null).not('next_action', 'is', null).order('due_date', { nullsFirst: false }).order('last_name')
	]);
	return { decisiones: /** @type {any[]} */ (dec.data ?? []), hecho: /** @type {any[]} */ (hecho.data ?? []), tareas: tareas.data ?? [], error: dec.error?.message ?? hecho.error?.message ?? tareas.error?.message ?? '', cuenta: user?.email ?? '' };
}
