import { guardarIdioma } from '#lib/server/idioma.js';

/** @type {import('./$types').Actions} */
export const actions = {
	// Cambiar de idioma sin haber entrado (después manda el de Mi cuenta)
	idioma: async ({ request, cookies, locals }) => {
		const l = (await request.formData()).get('lang') === 'en' ? 'en' : 'es';
		guardarIdioma(cookies, l);
		locals.lang = l;
		return {};
	}
};
