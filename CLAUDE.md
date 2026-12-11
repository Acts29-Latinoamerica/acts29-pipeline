# Pipeline A29 · app de la red Acts 29 Latinoamérica

App para seguir a cada plantador desde que aplica hasta que es miembro de la red: mapa de la red, pipeline por etapas, evaluaciones presenciales, actividades con fotos, medios y programador de publicaciones, presupuesto por región, reporte anual y sincronización con Sheet y Notion.

- En producción: https://app.acts29latinos.com (también pipeline-a29.pages.dev).
- **Qué hace y por qué: `PRODUCT.md`.** Leelo antes de cambiar una función. Cuando agregues o cambies algo, anotalo ahí en el mismo commit.

## Con quién trabajás
- Facundo Luzardo, coordinador de la red y dueño de la app. No es programador de oficio.
- Respondele en español rioplatense (Uruguay) con voseo. Corto y directo: primero el resultado, después el detalle. Explicá los términos técnicos en pocas palabras.
- Hacé vos todo lo que puedas; pedile solo lo que no podés hacer (entrar con su cuenta, pegar claves, aprobar algo en un servicio externo).
- **Antes de publicar, enviar, borrar o pagar algo, preguntale.**

## Reglas que no se negocian
- **Datos de aplicantes, evaluaciones y miembros: confidenciales.** No los copies a servicios externos, textos públicos, commits, issues ni PRs. Para pruebas usá datos inventados y marcados como ejemplo.
- Nunca escribas contraseñas, claves de API ni tokens en campos ni en archivos del repo. Los secretos viven en Cloudflare, Supabase Vault o `.env` (no se sube).
- Mobile primero y accesible. **Nada de dependencias pesadas sin el visto bueno de Facundo.**
- Cuenta de Google propia de Acts 29 (no la personal) para Drive, Sheets y Calendar de la red.
- Diseño: seguí `maqueta/` y los estilos existentes (`app/src/maqueta.css`, `app/src/app-extra.css`). Nada de estética genérica.

## Stack
- `app/`: SvelteKit 3 con Svelte 5 (runes), JavaScript con JSDoc (no TypeScript). Adaptador de Cloudflare.
- Supabase (proyecto `pipeline-acts29`): Postgres con RLS, funciones `security definer`, pg_cron, pg_net y Vault. Migraciones en `app/supabase/migrations/`.
- Cloudflare Pages publica solo cada push a `main` (repo `Acts29-Latinoamerica/acts29-pipeline`, raíz `app`). Tarda de 2 a 6 minutos. Para confirmar que salió, mirá `/_app/version.json`.

## Cómo está armado
- Permisos por rol en `app/src/lib/access.js`. Roles: admin, direction, region_leader, evaluator, member, planter. Los datos los protege la base (RLS), no la pantalla.
- Textos: `t('texto en español')`. El texto en español es la clave; la traducción va en `app/src/lib/i18n/en/*.js`. Una clave repetida rompe `svelte-check`.
- Componentes compartidos en `app/src/lib/components/` (por ejemplo `Buscador.svelte`, `Calendario.svelte` y `Boletin.svelte`).
- La sincronización con Sheet y Notion corre en los dos sentidos: `app/src/lib/server/sync/` y `/api/sync/*`.

## Antes de dar algo por hecho
1. En `app/`, corré `npx svelte-check --threshold error`. Tiene que dar 0 errores; si los tipos están viejos, corré antes `npx svelte-kit sync`.
2. Si se ve en pantalla, probalo en el celular (375 px) y en la computadora.
3. Commits en español, describiendo qué cambia para el usuario. Terminalos con la línea `Co-Authored-By` que corresponda al modelo.

## Base de datos
- Un cambio de esquema es una migración nueva en `app/supabase/migrations/` (`AAAAMMDDHHMMSS_nombre.sql`), con RLS en toda tabla nueva.
- Aplicarla a producción lo hace una sesión con el MCP de Supabase y con el OK de Facundo. Un hilo en la nube no tiene ese acceso: deja la migración escrita y avisa en el PR que falta aplicarla.
