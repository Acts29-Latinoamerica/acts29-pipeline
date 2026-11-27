import { redirect } from '@sveltejs/kit';

// Link del email con token (sirve aunque se abra en otro navegador o en el celular).
// Plantilla de email en Supabase: {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
/** @type {import('./$types').RequestHandler} */
export async function GET({ url, locals }) {
	const token_hash = url.searchParams.get('token_hash');
	const type = /** @type {import('@supabase/supabase-js').EmailOtpType | null} */ (url.searchParams.get('type'));
	if (token_hash && type) {
		const { error } = await locals.supabase.auth.verifyOtp({ token_hash, type });
		if (!error) redirect(303, '/');
	}
	redirect(303, '/login?error=link');
}
