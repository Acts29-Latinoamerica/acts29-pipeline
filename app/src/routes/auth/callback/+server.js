import { redirect } from '@sveltejs/kit';

// Vuelta desde Google o desde el link del email: cambia el código por una sesión.
/** @type {import('./$types').RequestHandler} */
export async function GET({ url, locals }) {
	const code = url.searchParams.get('code');
	if (code) {
		const { error } = await locals.supabase.auth.exchangeCodeForSession(code);
		if (!error) redirect(303, '/');
	}
	redirect(303, '/login?error=link');
}
