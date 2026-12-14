import { createServerClient } from '@supabase/ssr';
import { redirect } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';

/** Rutas que se ven sin haber entrado */
// las demás /api/… públicas se protegen con su token o con la llave del bot (la revisa la base)
// '/p/': link público para sustentadores (lo valida la base con el token, PRODUCT.md §9d-bis)
const PUBLIC = ['/p/', '/login', '/privacidad', '/terminos', '/borrar-datos', '/auth/', '/configurar', '/api/sheet/semanal', '/api/sync', '/api/respaldo', '/api/recordatorios/diario', '/api/publicaciones/cron', '/api/v1/', '/api/mcp'];

/** Países de América Latina y el Caribe, más España (código ISO de Cloudflare) */
const HISPANOS = new Set('AR BO BR BZ CL CO CR CU DO EC ES GF GT GY HN HT JM MX NI PA PE PR PY SR SV TT UY VE BS BB AG DM GD KN LC VC AW CW BQ SX GP MQ KY TC VG VI AI MS'.split(' '));

/**
 * Idioma con el que arranca la app:
 * 1. el que la persona eligió (Mi cuenta o el botón del ingreso, guardado en la cookie);
 * 2. navegador en español, o conexión desde América Latina → español;
 * 3. navegador en inglés, o conexión desde fuera de la región → inglés;
 * 4. si no se sabe, español.
 * @param {import('@sveltejs/kit').RequestEvent} event @returns {'es'|'en'}
 */
function idiomaInicial(event) {
	// un link con ?lang=en o ?lang=es manda (sirve para compartir páginas públicas en un idioma)
	const q = event.url.searchParams.get('lang');
	if (q === 'en' || q === 'es') return q;
	const c = event.cookies.get('lang');
	if (c === 'en' || c === 'es') return c;
	// el link público para sustentadores arranca en inglés (pedido de Facundo, 3 dic 2026)
	if (event.url.pathname.startsWith('/p/')) return 'en';
	const nav = (event.request.headers.get('accept-language') ?? '').trim().slice(0, 2).toLowerCase();
	const pais = (event.request.headers.get('cf-ipcountry') ?? /** @type {any} */ (event.platform)?.cf?.country ?? '').toUpperCase();
	const pais_conocido = /^[A-Z]{2}$/.test(pais) && pais !== 'XX' && pais !== 'T1';
	if (nav === 'es' || (pais_conocido && HISPANOS.has(pais))) return 'es';
	if (nav === 'en' || pais_conocido) return 'en';
	return 'es';
}

/** @type {import('@sveltejs/kit/hooks').Handle} */
const supabase = async ({ event, resolve }) => {
	const url = PUBLIC_SUPABASE_URL, key = PUBLIC_SUPABASE_PUBLISHABLE_KEY;
	event.locals.configured = !!(url && key);
	event.locals.user = null;
	event.locals.lang = idiomaInicial(event);
	if (!url || !key) {
		if (!event.url.pathname.startsWith('/configurar')) redirect(303, '/configurar');
		return resolve(event);
	}
	event.locals.supabase = createServerClient(url, key, {
		cookies: {
			getAll: () => event.cookies.getAll(),
			setAll: (/** @type {{ name: string, value: string, options: import('cookie').SerializeOptions }[]} */ cookies) => {
				cookies.forEach(({ name, value, options }) => event.cookies.set(name, value, { ...options, path: '/' }));
			}
		}
	});

	/**
	 * Valida la sesión sin confiar solo en la cookie: verifica la firma del token (ES256) con las llaves
	 * públicas del proyecto, que quedan en memoria. Antes se le preguntaba a Supabase en cada pedido
	 * (getUser), un viaje de ida y vuelta a São Paulo antes de cada pantalla. Si la sesión venció,
	 * getClaims la renueva con el token de refresco y actualiza la cookie.
	 */
	event.locals.safeGetSession = async () => {
		const { data, error } = await event.locals.supabase.auth.getClaims();
		const c = /** @type {any} */ (data?.claims);
		if (error || !c?.sub) return { session: null, user: null };
		const user = /** @type {import('@supabase/supabase-js').User} */ (/** @type {unknown} */ ({
			id: c.sub, email: c.email, phone: c.phone, role: c.role, aud: c.aud,
			user_metadata: c.user_metadata ?? {}, app_metadata: c.app_metadata ?? {}, is_anonymous: !!c.is_anonymous
		}));
		return { session: null, user };
	};

	return resolve(event, {
		filterSerializedResponseHeaders: (name) => name === 'content-range' || name === 'x-supabase-api-version'
	});
};

/** @type {import('@sveltejs/kit/hooks').Handle} */
const guard = async ({ event, resolve }) => {
	if (!event.locals.configured) return resolve(event);
	const path = event.url.pathname;
	const isPublic = PUBLIC.some((p) => path === p || path.startsWith(p));
	const { user } = await event.locals.safeGetSession();
	event.locals.user = user;
	if (!user && !isPublic) redirect(303, '/login');
	if (user && path === '/login') redirect(303, '/');
	return resolve(event);
};

/** Encabezados de seguridad básicos, e idioma de la página */
/** @type {import('@sveltejs/kit/hooks').Handle} */
const headers = async ({ event, resolve }) => {
	const res = await resolve(event, { transformPageChunk: ({ html }) => html.replace('<html lang="es">', `<html lang="${event.locals.lang}">`) });
	res.headers.set('X-Frame-Options', 'DENY');
	res.headers.set('X-Content-Type-Options', 'nosniff');
	res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	return res;
};

export const handle = sequence(supabase, guard, headers);
