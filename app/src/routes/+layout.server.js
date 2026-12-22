import { allowedViews, capabilities } from '#lib/access.js';
import { guardarIdioma } from '#lib/server/idioma.js';

/** @type {import('./$types').LayoutServerLoad} */
export async function load({ locals, cookies }) {
	const EMPTY = { user: null, roles: /** @type {import('#lib/access.js').UserRole[]} */ ([]), views: /** @type {string[]} */ ([]), caps: capabilities([]), mensajesNuevos: 0, decisionesNuevas: 0, vacaciones: /** @type {import('#lib/alertas.js').Vacaciones} */ (null), me: null, lang: locals.lang };
	if (!locals.configured || !locals.user) return EMPTY;
	const user = locals.user;

	// todo en una sola tanda (antes los mensajes se pedían después, en otro viaje a la base)
	const [{ data: roles }, { data: profile }, { data: mine }, { count: sinLeer }, { count: decisiones }, { data: ajuste }] = await Promise.all([
		locals.supabase.from('user_roles').select('role, region_id').eq('user_id', user.id),
		locals.supabase.from('profiles').select('full_name, avatar_url, language').eq('id', user.id).maybeSingle(),
		locals.supabase.from('people').select('id, first_name, last_name, church_id, stage').eq('user_id', user.id).maybeSingle(),
		// la base solo deja contarlos a los administradores; a los demás les da 0
		locals.supabase.from('messages').select('id', { count: 'exact', head: true }).eq('from_team', false).is('read_at', null),
		// decisiones pendientes y vacaciones: la base se las da solo al administrador
		locals.supabase.from('decisiones').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
		locals.supabase.from('app_settings').select('value').eq('key', 'recordatorios').maybeSingle()
	]);
	// el idioma elegido en «Mi cuenta» manda; si la cookie no coincide, se corrige
	const lang = profile?.language === 'en' ? 'en' : profile?.language === 'es' ? 'es' : locals.lang;
	if (lang !== locals.lang) { locals.lang = lang; guardarIdioma(cookies, lang); }
	const r = /** @type {import('#lib/access.js').UserRole[]} */ (roles ?? []);
	// «Mi perfil» es para pastores de iglesias miembro (establecidas o Cohort 2), no para quien está en proceso
	const views = allowedViews(r, !!mine?.church_id && (mine.stage === null || mine.stage === 'c2'));
	// mensajes de plantadores sin leer (solo administradores)
	const mensajesNuevos = r.some((x) => x.role === 'admin') ? (sinLeer ?? 0) : 0;
	// el nombre que la persona eligió en «Mi cuenta» manda; si no, el de su ficha o el email
	const name = profile?.full_name || (mine ? `${mine.first_name} ${mine.last_name}` : '') || user.email || '';
	return {
		user: { id: user.id, email: user.email ?? '' },
		roles: r,
		views,
		caps: capabilities(r),
		mensajesNuevos,
		decisionesNuevas: r.some((x) => x.role === 'admin') ? (decisiones ?? 0) : 0,
		vacaciones: /** @type {any} */ (ajuste)?.value?.vacaciones ?? null,
		me: { name, first: mine?.first_name || name.split(/[\s@]/)[0] || '', avatar: profile?.avatar_url ?? null },
		lang
	};
}
