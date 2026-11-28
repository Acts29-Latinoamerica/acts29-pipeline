import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';
import { RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO } from '$app/env/private';
import { correr, emailRecordatorio, emailReporte, enviarResend, REGLAS } from '#lib/server/recordatorios.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { user } = await requireView(parent, 'reminders');
	const db = locals.supabase;
	const [ensayo, { data: log }] = await Promise.all([
		correr(db, { from: RESEND_FROM, app: url.origin, ensayo: true }).catch((e) => ({ error: /** @type {Error} */ (e).message })),
		db.from('reminders_log').select('id, kind, due_date, to_email, status, detail, created_at, person:people(id, first_name, last_name)').order('created_at', { ascending: false }).limit(40)
	]);
	return { ensayo, log: log ?? [], reglas: REGLAS, configurado: !!RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, yo: user?.email ?? '' };
}

/** @param {App.Locals} locals */
async function estado(locals) {
	const { data, error } = await locals.supabase.rpc('recordatorios_estado', { p_token: null });
	if (error) throw new Error(error.message);
	return data;
}

/** @type {import('./$types').Actions} */
export const actions = {
	ajustes: async ({ locals, request }) => {
		const f = await request.formData();
		const value = { activos: f.get('activos') === 'on', reporte: f.get('reporte') === 'on' };
		const { error } = await locals.supabase.from('app_settings').upsert({ key: 'recordatorios', value, updated_at: new Date().toISOString() });
		if (error) return fail(400, { error: error.message });
		return { ok: tr(locals.lang, value.activos ? 'Recordatorios prendidos: desde mañana a las 7:00 salen solos.' : 'Recordatorios apagados: no le sale nada a ningún plantador.') };
	},
	// Te manda a vos un ejemplo de recordatorio y el reporte de esta semana (no le llega nada a nadie más)
	prueba: async ({ locals, url }) => {
		if (!RESEND_API_KEY) return fail(400, { error: tr(locals.lang, 'Falta configurar Resend (RESEND_API_KEY en Cloudflare).') });
		const user = locals.user;
		if (!user?.email) return fail(400, { error: tr(locals.lang, 'No encuentro tu email.') });
		try {
			const est = await estado(locals);
			const hoy = new Date().toISOString().slice(0, 10);
			const ejemplo = { p: { id: 0, first_name: 'Juan (ejemplo)', next_action: 'Completar el formulario «Plantación»', due_date: hoy, email: user.email }, kind: 'antes', dias: 0 };
			const r = emailRecordatorio(ejemplo, url.origin);
			await enviarResend({ clave: RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, to: [user.email], ...r, asunto: '[Prueba] ' + r.asunto });
			const rep = emailReporte(est, hoy, url.origin);
			await enviarResend({ clave: RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, to: [user.email], ...rep, asunto: '[Prueba] ' + rep.asunto });
			await locals.supabase.rpc('recordatorio_registrar', { p_token: null, p_person: null, p_kind: 'prueba', p_due: hoy, p_to: user.email, p_status: 'enviado', p_detail: 'Ejemplo de recordatorio y reporte' });
			return { ok: tr(locals.lang, 'Te mandamos dos emails de prueba a {email}: un recordatorio de ejemplo y el reporte de esta semana.', { email: user.email }) };
		} catch (e) { return fail(400, { error: tr(locals.lang, 'No salió la prueba: {e}', { e: /** @type {Error} */ (e).message }) }); }
	},
	reporte: async ({ locals, url }) => {
		if (!RESEND_API_KEY) return fail(400, { error: tr(locals.lang, 'Falta configurar Resend (RESEND_API_KEY en Cloudflare).') });
		try {
			const est = await estado(locals);
			const hoy = new Date().toISOString().slice(0, 10);
			const to = /** @type {string[]} */ (est.admins ?? []);
			if (!to.length) return fail(400, { error: tr(locals.lang, 'No hay administradores con email.') });
			const rep = emailReporte(est, hoy, url.origin);
			const id = await enviarResend({ clave: RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, to, ...rep });
			await locals.supabase.rpc('recordatorio_registrar', { p_token: null, p_person: null, p_kind: 'reporte', p_due: hoy, p_to: to.join(', '), p_status: 'enviado', p_detail: `${rep.n} personas · ${id}` });
			return { ok: to.length === 1 ? tr(locals.lang, 'Reporte enviado a 1 administrador.') : tr(locals.lang, 'Reporte enviado a {n} administradores.', { n: to.length }) };
		} catch (e) { return fail(400, { error: tr(locals.lang, 'No salió el reporte: {e}', { e: /** @type {Error} */ (e).message }) }); }
	}
};
