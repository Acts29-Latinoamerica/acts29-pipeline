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
	},
	GOOGLE_SERVICE_ACCOUNT_KEY: {
		schema: optional,
		description: 'Llave (JSON completo) de la cuenta de servicio de Acts 29 que lee y escribe el Pipeline Dashboard (solo servidor, secreto)'
	},
	PIPELINE_SHEET_ID: {
		schema: (v) => optional(v) ?? '1or4jNNbrj7lQoE9eQCxHcwPF2Jr6Li4cevXJlx_VMmU',
		description: 'ID del Google Sheet «Global Pipeline Dashboard» (pestaña Latam)'
	},
	NOTION_TOKEN: {
		schema: optional,
		description: 'Clave de la conexión de Notion «Pipeline A29» con acceso a la base Partners, Candidates & Aplicants (solo servidor, secreto)'
	},
	NOTION_DATA_SOURCE_ID: {
		schema: (v) => optional(v) ?? '1ad1a53e-22ab-81aa-bb74-000b97a9dc65',
		description: 'ID de la fuente de datos de Notion «Partners, Candidates & Aplicants»'
	},
	DRIVE_EVENTOS_ID: {
		// «05 Viajes y eventos», unidad compartida «Latam» del Drive de Acts 29
		schema: (v) => optional(v) ?? '11sWaQnFGLHIJ1CXO8Q02HnDNeU05wFjh',
		description: 'ID de la carpeta de eventos del Drive de Acts 29 (compartida con la cuenta de servicio como editor)'
	},
	DRIVE_RESPALDOS_ID: {
		// carpeta PRIVADA (solo administradores) en una unidad compartida del Drive de Acts 29
		schema: optional,
		description: 'ID de la carpeta del Drive donde van las copias de seguridad diarias de la base (compartida con la cuenta de servicio como editor; PRODUCT.md §15)'
	},
	RESEND_API_KEY: {
		schema: optional,
		description: 'Clave de Resend para los recordatorios automáticos y el reporte semanal (solo servidor, secreto)'
	},
	RESEND_FROM: {
		schema: (v) => optional(v) ?? 'Acts 29 América Latina <avisos@acts29latinos.com>',
		description: 'Remitente de los emails automáticos (dominio verificado en Resend)'
	},
	RESEND_REPLY_TO: {
		schema: (v) => optional(v) ?? 'americalatina@acts29.com',
		description: 'A dónde llegan las respuestas a los emails automáticos'
	},
	META_APP_ID: {
		// app «Pipeline A29» de Meta for Developers (portfolio «Acts 29 America Latina»)
		schema: (v) => optional(v) ?? '2063410164233411',
		description: 'Identificador de la app de Meta «Pipeline A29» (no es secreto)'
	},
	META_CONFIG_ID: {
		// configuración «API de Instagram (inicio de sesión unificado)»
		schema: (v) => optional(v) ?? '1500517146471691',
		description: 'Identificador de la configuración de ingreso unificado de Instagram (no es secreto)'
	},
	META_CONFIG_FB_ID: {
		// configuración «Pagina de Facebook (publicar)»: ingreso con la cuenta que administra la página
		schema: (v) => optional(v) ?? '979594044899795',
		description: 'Identificador de la configuración de ingreso para la página de Facebook (no es secreto)'
	},
	YOUTUBE_CLIENT_ID: {
		schema: (v) => optional(v) ?? '777051136888-ae1q5fld0hg04n5sv0vviq2s5bgjs4b5.apps.googleusercontent.com',
		description: 'Identificador del cliente OAuth «Pipeline A29 · YouTube» del proyecto de Google pipeline-a29-latinoamerica (no es secreto)'
	},
	YOUTUBE_CLIENT_SECRET: {
		schema: optional,
		description: 'Clave secreta del cliente OAuth «Pipeline A29 · YouTube» (solo servidor, secreto)'
	},
	META_APP_SECRET: {
		schema: optional,
		description: 'Clave secreta de la app de Meta «Pipeline A29» (Configuración de la app › Básica; solo servidor, secreto)'
	},
	SHEET_SYNC_TOKEN: {
		schema: optional,
		description: 'Token con el que el reloj semanal de Supabase llama a /api/sheet/semanal (el mismo que está en Vault; secreto)'
	}
});
