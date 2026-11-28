/** El idioma queda en una cookie para que el servidor lo sepa desde el primer pedido @param {import('@sveltejs/kit').Cookies} cookies @param {'es'|'en'} lang */
export function guardarIdioma(cookies, lang) {
	cookies.set('lang', lang, { path: '/', maxAge: 60 * 60 * 24 * 365, httpOnly: false, sameSite: 'lax' });
}
