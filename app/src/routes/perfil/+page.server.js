import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO } from '$app/env/private';
import { enviarResend } from '#lib/server/recordatorios.js';
import { tr } from '#lib/i18n/core.js';

// §6.2 Mi perfil: el pastor de una iglesia miembro actualiza sus datos y los de su iglesia.
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const { user } = await requireView(parent, 'profile');
	const db = locals.supabase;
	const { data: p } = await db.from('people')
		.select('id, first_name, last_name, email, whatsapp, birth_date, personal_address, spouse_name, spouse_email, spouse_phone, children, social, country, city, region_id, stage, church_id, church:churches(id, name, kind, city, country, region_id, address_text, address_lat, phone, website, meeting_schedule, avg_attendance, elders_count, social)')
		.eq('user_id', user?.id ?? '').maybeSingle();
	// con quién comparte la iglesia (solo nombres)
	const { data: pastores } = p?.church_id ? await db.rpc('church_pastors') : { data: [] };
	const otros = (/** @type {any[]} */ (pastores ?? [])).filter((x) => x.church_id === p?.church_id && `${x.first_name} ${x.last_name}` !== `${p?.first_name} ${p?.last_name}`).map((x) => `${x.first_name} ${x.last_name}`);
	return { p: /** @type {any} */ (p), otros, email: user?.email ?? '' };
}

/** @param {FormData} f @param {string} pre */
const redes = (f, pre) => Object.fromEntries(['instagram', 'facebook', 'youtube', 'linkedin', 'tiktok', 'otra'].map((k) => [k, String(f.get(`${pre}_${k}`) ?? '').trim().slice(0, 200)]).filter(([, v]) => v));

/** @type {import('./$types').Actions} */
export const actions = {
	guardar: async ({ locals, request }) => {
		const f = await request.formData();
		const t = (/** @type {string} */ k, max = 200) => String(f.get(k) ?? '').trim().slice(0, max);
		/** @type {{ name: string, age: number | null }[]} */
		const hijos = f.getAll('hijo_nombre').map((n, i) => ({ name: String(n).trim().slice(0, 80), age: f.getAll('hijo_edad')[i] ? Math.max(0, Math.min(60, Number(f.getAll('hijo_edad')[i]) || 0)) : null })).filter((h) => h.name);
		const fecha = t('birth_date', 10);
		const persona = {
			first_name: t('first_name', 80), last_name: t('last_name', 80), whatsapp: t('whatsapp', 40), birth_date: /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : '',
			personal_address: t('personal_address', 300), spouse_name: t('spouse_name', 120), spouse_email: t('spouse_email', 160), spouse_phone: t('spouse_phone', 40),
			children: hijos, social: redes(f, 'p')
		};
		if (persona.spouse_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(persona.spouse_email)) return fail(400, { error: tr(locals.lang, 'Revisa el email de tu esposa: parece incompleto.') });
		const num = (/** @type {string} */ k) => { const v = t(k, 8); return v === '' ? '' : String(Math.max(0, Math.round(Number(v) || 0))); };
		const iglesia = f.get('tiene_iglesia') ? {
			name: t('c_name', 160), city: t('c_city', 80), phone: t('c_phone', 40), website: t('c_website', 200),
			meeting_schedule: t('c_schedule', 200), avg_attendance: num('c_attendance'), elders_count: num('c_elders'), social: redes(f, 'c')
		} : {};
		const { data: cambios, error } = await locals.supabase.rpc('guardar_mi_perfil', { p_persona: persona, p_iglesia: iglesia });
		if (error) return fail(400, { error: tr(locals.lang, error.message) });
		const lista = /** @type {string[]} */ (cambios ?? []);
		if (!lista.length) return { ok: tr(locals.lang, 'No había cambios para guardar.') };
		// §6.2: el equipo recibe un aviso (al coordinador, por email)
		if (RESEND_API_KEY && RESEND_REPLY_TO) {
			const nombre = `${persona.first_name} ${persona.last_name}`;
			const texto = `${nombre} actualizó su perfil en la app.\n\nCambió: ${lista.join(', ')}.\n\nEl cambio ya está aplicado y queda en el historial de su ficha. Llega a Notion en la próxima sincronización.`;
			await enviarResend({ clave: RESEND_API_KEY, from: RESEND_FROM, to: [RESEND_REPLY_TO], asunto: `Perfil actualizado: ${nombre}`, texto, html: `<p>${texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>` }).catch(() => {});
		}
		return { ok: tr(locals.lang, 'Guardado: {cambios}.', { cambios: lista.map((x) => tr(locals.lang, x)).join(', ') }) };
	}
};
