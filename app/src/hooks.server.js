import { createServerClient } from '@supabase/ssr';
import { redirect } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';

/** Rutas que se ven sin haber entrado */
// las demás /api/… públicas se protegen con su token o con la llave del bot (la revisa la base)
const PUBLIC = ['/login', '/auth/', '/configurar', '/api/sheet/semanal', '/api/recordatorios/diario', '/api/v1/', '/api/mcp'];

/** @type {import('@sveltejs/kit/hooks').Handle} */
const supabase = async ({ event, resolve }) => {
	const url = PUBLIC_SUPABASE_URL, key = PUBLIC_SUPABASE_PUBLISHABLE_KEY;
	event.locals.configured = !!(url && key);
	event.locals.user = null;
	// idioma: el de la cuenta (lo guarda Mi cuenta en la cookie); antes de entrar, el del navegador
	const c = event.cookies.get('lang');
	event.locals.lang = c === 'en' || c === 'es' ? c : /^en\b/i.test(event.request.headers.get('accept-language') ?? '') ? 'en' : 'es';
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

	/** Valida la sesión contra Supabase (no confía solo en la cookie). */
	event.locals.safeGetSession = async () => {
		const { data: { session } } = await event.locals.supabase.auth.getSession();
		if (!session) return { session: null, user: null };
		const { data: { user }, error } = await event.locals.supabase.auth.getUser();
		if (error) return { session: null, user: null };
		return { session, user };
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
