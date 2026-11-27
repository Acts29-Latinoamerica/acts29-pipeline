# App · Pipeline A29

La app real (SvelteKit + Supabase + Cloudflare Pages). La maqueta aprobada sigue en `../maqueta/`.

## Dónde vive

- **App publicada:** https://app.acts29latinos.com (Cloudflare Pages, cuenta americalatina@acts29.com). Se vuelve a publicar sola con cada cambio que llega a `main` en GitHub.
  - La dirección de Cloudflare, https://pipeline-a29.pages.dev, sigue andando.
  - El subdominio sale de un registro CNAME `app` → `pipeline-a29.pages.dev` en el DNS de Squarespace del dominio acts29latinos.com, que administra la cuenta info@acts29latinos.com.
  - Las dos claves de Geoapify aceptan las dos direcciones y `localhost:5173`.
  - Compila con `npx vite build` desde la carpeta `app`, con `NODE_VERSION=22`.
  - Las variables públicas de Supabase están en `wrangler.jsonc`. La clave de Geoapify va como secreto en Cloudflare (Settings → Variables and Secrets).
- **Código:** https://github.com/Acts29-Latinoamerica/acts29-pipeline (privado).
- **Base de datos:** Supabase `pipeline-acts29` (São Paulo).
- **Ingreso con Google:** Google Cloud, proyecto `pipeline-a29-latinoamerica`. Está en «modo prueba»: solo entran los usuarios de prueba de *Audience*.
- **Supabase → Authentication → URL Configuration:** Site URL `https://app.acts29latinos.com`; Redirect URLs para las dos direcciones publicadas y para `localhost:5173`.

## Arrancar en la computadora

1. Copia `.env.example` como `.env` y completa las claves (Supabase y Geoapify). El `.env` nunca se sube a GitHub.
2. `npm install`
3. `npm run dev` → http://localhost:5173

Sin `.env`, la app muestra la página `/configurar` con los pasos.

## Qué hay en esta entrega (Paso 1)

- Ingreso con Google y con link por email (`/login`). Sin rol asignado, la cuenta no ve nada.
- Menú de 5 grupos según el rol (`src/lib/access.js`); en el celular, barra fija abajo.
- **Mapa** (`/`), **Personas** (`/personas`) y **fichas** (ventana sobre cualquier vista).
- Las demás secciones muestran en qué entrega llegan.

## Base de datos

- `supabase/migrations/`: tablas, permisos por rol (RLS) y catálogos.
- `supabase/seed/ejemplo.sql`: datos **inventados** (todo con `is_example = true`). Se generan con `node scripts/seed-example.mjs`.
- `supabase/seed/borrar-ejemplo.sql`: borra los datos y las cuentas de prueba antes de cargar los reales.

## Mapa

`src/lib/map/latam.json` se genera una vez con `node scripts/build-map.mjs` (datos de Natural Earth). El navegador no carga librerías de mapas.

## Cuentas de prueba

Solo en desarrollo (`npm run dev`) la página de ingreso muestra «Cuentas de prueba» (`@ejemplo.test`). Ese acceso no existe en la app publicada. Sus claves quedan en un archivo `*.local.*` que no se sube a GitHub.
