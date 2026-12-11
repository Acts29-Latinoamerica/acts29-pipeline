# Proyecto en Claude: coordinador e hilos

Cómo pasar esta app a un **proyecto** de Claude Code (función Projects, en beta): un **coordinador** recibe los pedidos de Facundo y reparte el trabajo en **hilos**. Cada hilo es una sesión aparte, con su rama y su PR.

## Crear el proyecto (solo lo puede hacer Facundo)
1. En la app de escritorio, pestaña **Code**, entrá a **Projects** (en la barra lateral o en **More**) y tocá **New project**.
   - Si no aparece, todavía no te llegó la beta. Podés anotarte en https://claude.com/form/projects.
2. **Nombre:** `Pipeline A29`.
3. **Objetivo:** «Mantener y mejorar la app de pipeline y assessments de Acts 29 Latinoamérica (app.acts29latinos.com)».
4. **Context:** agregá el repo de GitHub `Acts29-Latinoamerica/acts29-pipeline`.
   - Pide tener instalada la GitHub App de Claude en la organización Acts29-Latinoamerica, con permiso para subir cambios.
   - No subas planillas ni archivos con datos de aplicantes.
5. Dejá activado **Project coordinator** y tocá **Create project**.
6. En **Project settings › General › Project instructions**, pegá el texto de abajo.

## Que los hilos trabajen en esta computadora (recomendado)
- Un hilo en la nube clona el repo en un servidor de Anthropic y no tiene el MCP de Supabase ni tus conectores. Sirve para cambios de código.
- Para lo que toca datos (base de Supabase, Sheet o Notion de la red), conviene que el hilo corra acá:
  1. En la app: **Settings › Code**, activá «Let your phone and claude.ai start sessions here».
  2. Agregá la carpeta `C:\Users\facul\proyectos\acts29\app-pipeline-assessments`.
- Para eso, la computadora tiene que estar prendida y con la app abierta.

## Instrucciones del proyecto (para pegar)

```
Proyecto: app Pipeline A29 de Acts 29 Latinoamérica (repo Acts29-Latinoamerica/acts29-pipeline, en producción en app.acts29latinos.com). El contexto técnico y las reglas están en CLAUDE.md, y qué hace cada función y por qué, en PRODUCT.md. Leé los dos antes de empezar.

Con Facundo:
- Hablale en español rioplatense (Uruguay), con voseo. Corto: primero el resultado, después el detalle. No es programador: explicá los términos técnicos en pocas palabras.
- Hacé todo lo que puedas solo; pedile solo lo imposible para vos (entrar con su cuenta, pegar una clave, aprobar algo afuera).
- Antes de publicar, enviar, borrar o pagar algo, preguntale.

Coordinador:
- Un pedido chico (un texto, un color, una consulta) lo resolvés en un solo hilo. Separá en hilos solo el trabajo que se puede hacer en paralelo sin tocar los mismos archivos.
- Lo que toca la base de Supabase, el Sheet o Notion de la red va en un hilo en la computadora de Facundo, no en la nube.
- Antes de decir que algo está listo, revisá el PR del hilo: svelte-check sin errores, PRODUCT.md al día y nada confidencial en el diff.
- Llevá una lista corta de pendientes y de lo que espera respuesta de Facundo.

Hilos:
- Cada hilo trabaja en su rama y abre un PR hacia main. Unir el PR a main publica la app (Cloudflare Pages), así que el merge lo hace Facundo o el coordinador con su OK.
- Si cambiás el esquema de la base, escribí la migración en app/supabase/migrations y avisá en el PR que falta aplicarla. Solo se aplica con el OK de Facundo.
- Si se ve en pantalla, probalo a 375 px (celular) y en la computadora.

Confidencial: los datos de aplicantes, evaluaciones y miembros de iglesias nunca van a commits, PRs, issues, textos públicos ni servicios externos. Para pruebas usá datos inventados y marcados como ejemplo. Nada de dependencias pesadas sin el visto bueno de Facundo.
```

## Qué cambia con esto
- Antes, cada sesión subía directo a `main` y publicaba al momento.
- Ahora cada hilo deja un PR, y el cambio se publica recién cuando se une a `main`.
- Esta carpeta y sus sesiones siguen andando igual. El proyecto es otra forma de trabajar sobre el mismo repo.
