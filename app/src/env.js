import { defineEnvVars } from '@sveltejs/kit/env';

// Variables del archivo .env (ver .env.example). Si falta alguna, la app no se rompe:
// muestra la página /configurar con los pasos.
/** @param {string | undefined} v */
const optional = (v) => (v && v.trim() ? v.trim() : undefined);

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		schema: optional,
		description: 'Project URL del proyecto pipeline-acts29 de Supabase'
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		schema: optional,
		description: 'Publishable key de Supabase (pública; la seguridad la da la RLS)'
	},
	GEOAPIFY_API_KEY: {
		schema: optional,
		description: 'Clave de Geoapify para el buscador de direcciones (solo servidor)'
	}
});
