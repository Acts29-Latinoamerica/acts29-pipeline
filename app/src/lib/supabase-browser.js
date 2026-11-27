import { createBrowserClient } from '@supabase/ssr';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';

/** @type {import('@supabase/supabase-js').SupabaseClient | undefined} */
let client;

/** Cliente de Supabase en el navegador. Usa la sesión de las cookies; la RLS decide qué ve. */
export function sb() {
	client ??= createBrowserClient(/** @type {string} */ (PUBLIC_SUPABASE_URL), /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY));
	return client;
}
