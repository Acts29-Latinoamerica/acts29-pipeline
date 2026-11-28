import { fail } from '@sveltejs/kit';
import { tr } from '#lib/i18n/core.js';
import { guardarIdioma } from '#lib/server/idioma.js';

/** «Mi cuenta»: cada persona edita su propio perfil (la base solo deja tocar el propio). */
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const { user, roles } = await parent();
	const { data } = await locals.supabase.from('profiles').select('full_name, avatar_url, phone, title, language').eq('id', /** @type {any} */ (user).id).maybeSingle();
	const meta = locals.user?.user_metadata ?? {};
	return {
		perfil: data ?? { full_name: '', avatar_url: null, phone: null, title: null, language: 'es' },
		fotoGoogle: /** @type {string | null} */ (meta.avatar_url ?? meta.picture ?? null),
		email: /** @type {any} */ (user).email,
		roles
	};
}

const limpio = (/** @type {FormDataEntryValue | null} */ v, max = 120) => String(v ?? '').trim().slice(0, max) || null;

/** @type {import('./$types').Actions} */
export const actions = {
	guardar: async ({ locals, request, cookies }) => {
		if (!locals.user) return fail(401, { error: tr(locals.lang, 'Tu sesión venció. Vuelve a entrar.') });
		const f = await request.formData();
		const full_name = limpio(f.get('full_name'));
		if (!full_name) return fail(400, { error: tr(locals.lang, 'Escribe tu nombre.') });
		const language = f.get('language') === 'en' ? 'en' : 'es';
		const { error } = await locals.supabase.from('profiles')
			.update({ full_name, phone: limpio(f.get('phone'), 40), title: limpio(f.get('title')), language })
			.eq('id', locals.user.id);
		if (error) return fail(400, { error: tr(locals.lang, 'No se pudo guardar: {e}', { e: error.message }) });
		guardarIdioma(cookies, language);
		return { ok: tr(language, 'Listo, tus datos quedaron guardados.') };
	}
};
