// Cambiar el idioma desde el menú de la foto (con la sesión abierta): queda en «Mi cuenta» y en la cookie,
// y se vuelve a la misma página.
import { redirect } from '@sveltejs/kit';
import { guardarIdioma } from '#lib/server/idioma.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, cookies, locals }) {
	const f = await request.formData();
	const lang = f.get('lang') === 'en' ? 'en' : 'es';
	const pedido = String(f.get('volver') ?? '/');
	// solo rutas de la propia app (nada de «//otro-sitio»)
	const volver = pedido.startsWith('/') && !pedido.startsWith('//') ? pedido.replace(/([?&])lang=(es|en)&?/, '$1').replace(/[?&]$/, '') : '/';
	if (locals.user) await locals.supabase.from('profiles').update({ language: lang }).eq('id', locals.user.id);
	guardarIdioma(cookies, lang);
	redirect(303, volver || '/');
}
