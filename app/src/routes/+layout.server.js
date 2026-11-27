import { allowedViews, capabilities } from '#lib/access.js';

const EMPTY = { user: null, roles: /** @type {import('#lib/access.js').UserRole[]} */ ([]), views: /** @type {string[]} */ ([]), caps: capabilities([]), me: null };

/** @type {import('./$types').LayoutServerLoad} */
export async function load({ locals }) {
	if (!locals.configured || !locals.user) return EMPTY;
	const user = locals.user;

	const [{ data: roles }, { data: profile }, { data: mine }] = await Promise.all([
		locals.supabase.from('user_roles').select('role, region_id').eq('user_id', user.id),
		locals.supabase.from('profiles').select('full_name, avatar_url').eq('id', user.id).maybeSingle(),
		locals.supabase.from('people').select('id, first_name, last_name, church_id').eq('user_id', user.id).maybeSingle()
	]);
	const r = /** @type {import('#lib/access.js').UserRole[]} */ (roles ?? []);
	const views = allowedViews(r, !!mine?.church_id);
	// el nombre que la persona eligió en «Mi cuenta» manda; si no, el de su ficha o el email
	const name = profile?.full_name || (mine ? `${mine.first_name} ${mine.last_name}` : '') || user.email || '';
	return {
		user: { id: user.id, email: user.email ?? '' },
		roles: r,
		views,
		caps: capabilities(r),
		me: { name, first: mine?.first_name || name.split(/[\s@]/)[0] || '', avatar: profile?.avatar_url ?? null }
	};
}
