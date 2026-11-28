import { fail, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { tr } from '#lib/i18n/core.js';
import { guardarIdioma } from '#lib/server/idioma.js';

/** @type {import('./$types').PageServerLoad} */
export function load({ url }) {
	return { error: url.searchParams.get('error'), devLogin: dev };
}

/** @type {import('./$types').Actions} */
export const actions = {
	// Idioma antes de entrar (después manda el de Mi cuenta)
	idioma: async ({ request, cookies, locals }) => {
		const l = (await request.formData()).get('lang') === 'en' ? 'en' : 'es';
		guardarIdioma(cookies, l);
		locals.lang = l;
		return {};
	},

	// Ingreso con Google (el equipo)
	google: async ({ locals, url }) => {
		const { data, error } = await locals.supabase.auth.signInWithOAuth({
			provider: 'google',
			options: { redirectTo: `${url.origin}/auth/callback`, queryParams: { prompt: 'select_account' } }
		});
		if (error || !data.url) return fail(400, { message: tr(locals.lang, 'No pudimos abrir el ingreso con Google. ¿Está activado Google en Supabase?') });
		// Solo se permite salir hacia el servidor de Supabase del proyecto
		redirect(303, data.url, { external: [new URL(/** @type {string} */ (PUBLIC_SUPABASE_URL)).origin] });
	},

	// Link por email, sin contraseña (evaluadores y plantadores)
	email: async ({ locals, request, url }) => {
		const form = await request.formData();
		const email = String(form.get('email') ?? '').trim().toLowerCase();
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, { email, message: tr(locals.lang, 'Revisa el email: parece incompleto.') });
		const { error } = await locals.supabase.auth.signInWithOtp({
			email,
			options: { emailRedirectTo: `${url.origin}/auth/callback` }
		});
		if (error) {
			const msg = /rate|limit/i.test(error.message)
				? tr(locals.lang, 'Se pidieron muchos links seguidos. Espera unos minutos y vuelve a intentar.')
				: tr(locals.lang, 'No pudimos enviar el link. Intenta de nuevo en un momento.');
			return fail(400, { email, message: msg });
		}
		return { sent: email };
	},

	// Solo en la computadora de desarrollo: ingreso con cuentas de PRUEBA (datos de ejemplo).
	// No existe en la app publicada.
	dev: async ({ locals, request }) => {
		if (!dev) return fail(404, { message: 'No disponible.' });
		const form = await request.formData();
		const email = String(form.get('email') ?? '');
		const password = String(form.get('password') ?? '');
		if (!email.endsWith('@ejemplo.test')) return fail(400, { message: 'Solo cuentas de prueba (@ejemplo.test).' });
		const { error } = await locals.supabase.auth.signInWithPassword({ email, password });
		if (error) return fail(400, { message: 'Cuenta de prueba incorrecta.' });
		redirect(303, '/');
	}
};
