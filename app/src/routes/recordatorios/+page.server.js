import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';
import { RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO } from '$app/env/private';
import { correr, emailRecordatorio, emailReporte, enviarResend, REGLAS, REGLAS_SILENCIO, haySilencio, destinatariosReporte, idiomaReporte, REPORTE_PARA_DEFECTO } from '#lib/server/recordatorios.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { user } = await requireView(parent, 'reminders');
	const db = locals.supabase;
	const [ensayo, { data: log }] = await Promise.all([
		correr(db, { from: RESEND_FROM, app: url.origin, ensayo: true }).catch((e) => ({ error: /** @type {Error} */ (e).message })),
		db.from('reminders_log').select('id, kind, due_date, to_email, status, detail, created_at, person:people(id, first_name, last_name)').order('created_at', { ascending: false }).limit(40)
	]);
	const { data: ajuste } = await db.from('app_settings').select('value').eq('key', 'recordatorios').maybeSingle();
	const aj = /** @type {any} */ (ajuste)?.value ?? {};
	const reportePara = destinatariosReporte({ ajustes: aj });
	const silencio = { activo: !!aj.silencio, desde: /** @type {string} */ (aj.silencio_desde ?? '') };
	return { ensayo, log: log ?? [], silencio, ajusteVacaciones: { desde: /** @type {string} */ (aj.vacaciones?.desde ?? ''), hasta: /** @type {string} */ (aj.vacaciones?.hasta ?? '') },
		reglas: haySilencio(aj, new Date().toISOString().slice(0, 10)) ? REGLAS_SILENCIO : REGLAS, configurado: !!RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, yo: user?.email ?? '', reportePara, reporteIdioma: idiomaReporte({ ajustes: aj }) };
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
		const para = String(f.get('reporte_para') ?? '').split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
		if (para.some((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) return fail(400, { error: tr(locals.lang, 'Revisa el email de quien recibe el reporte.') });
		const fecha = (/** @type {string} */ k) => { const v = String(f.get(k) ?? ''); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
		const desde = fecha('vac_desde'), hasta = fecha('vac_hasta');
		if (!!desde !== !!hasta || (desde && hasta && hasta < desde)) return fail(400, { error: tr(locals.lang, 'Las vacaciones necesitan las dos fechas, en orden.') });
		const silencio = f.get('silencio') === 'on';
		const value = { activos: f.get('activos') === 'on', reporte: f.get('reporte') === 'on', reporte_para: para.length ? para : REPORTE_PARA_DEFECTO, reporte_idioma: f.get('reporte_idioma') === 'en' ? 'en' : 'es',
			vacaciones: desde ? { desde, hasta } : null, silencio, silencio_desde: silencio ? fecha('silencio_desde') ?? new Date().toISOString().slice(0, 10) : null };
		const { error } = await locals.supabase.from('app_settings').upsert({ key: 'recordatorios', value, updated_at: new Date().toISOString() });
		if (error) return fail(400, { error: error.message });
		if (f.get('cambio') === 'vacaciones') return { ok: tr(locals.lang, desde ? 'Vacaciones guardadas: el reporte y los avisos «sin contacto» quedan en pausa, y a la vuelta te llega un resumen.' : 'Vacaciones quitadas.') };
		if (f.get('cambio') === 'silencio') return { ok: tr(locals.lang, silencio ? 'Regla de silencio guardada.' : 'Regla de silencio apagada.') };
		return { ok: tr(locals.lang, value.activos ? 'Recordatorios prendidos: desde mañana a las 7:00 salen solos.' : 'Recordatorios apagados: no le sale nada a ningún plantador.') };
	},
	// Te manda a vos un ejemplo de recordatorio (en tu idioma) y el reporte de esta semana (en el idioma del reporte); no le llega nada a nadie más
	prueba: async ({ locals, url }) => {
		if (!RESEND_API_KEY) return fail(400, { error: tr(locals.lang, 'Falta configurar Resend (RESEND_API_KEY en Cloudflare).') });
		const user = locals.user;
		if (!user?.email) return fail(400, { error: tr(locals.lang, 'No encuentro tu email.') });
		try {
			const est = await estado(locals);
			const hoy = new Date().toISOString().slice(0, 10);
			const ejemplo = { p: { id: 0, first_name: locals.lang === 'en' ? 'John (example)' : 'Juan (ejemplo)', next_action: locals.lang === 'en' ? 'Complete the “Church planting” form' : 'Completar el formulario «Plantación»', due_date: hoy, email: user.email }, kind: 'antes', dias: 0 };
			const r = emailRecordatorio(ejemplo, url.origin, locals.lang);
			await enviarResend({ clave: RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, to: [user.email], ...r, asunto: '[Prueba] ' + r.asunto });
			const rep = emailReporte(est, hoy, url.origin, idiomaReporte(est));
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
			const to = destinatariosReporte(est);
			const rep = emailReporte(est, hoy, url.origin, idiomaReporte(est));
			const id = await enviarResend({ clave: RESEND_API_KEY, from: RESEND_FROM, replyTo: RESEND_REPLY_TO, to, ...rep });
			await locals.supabase.rpc('recordatorio_registrar', { p_token: null, p_person: null, p_kind: 'reporte', p_due: hoy, p_to: to.join(', '), p_status: 'enviado', p_detail: `${rep.n} personas · ${id}` });
			return { ok: tr(locals.lang, 'Reporte enviado a {email}.', { email: to.join(', ') }) };
		} catch (e) { return fail(400, { error: tr(locals.lang, 'No salió el reporte: {e}', { e: /** @type {Error} */ (e).message }) }); }
	}
};
