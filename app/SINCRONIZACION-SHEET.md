# Sincronización con el Pipeline Dashboard (Google Sheet)

PRODUCT.md §11 y §17b. La app y la pestaña **Latam** del «Global Pipeline Dashboard» se mantienen iguales en cinco campos: **etapa, país, ciudad, email e iglesia**. Va en los dos sentidos.

## Cómo funciona

- **Cuándo corre:** sola, los lunes a las 6:00 de Uruguay (el reloj lo pone Supabase con `pg_cron`, porque Cloudflare Pages no tiene reloj propio), y cada vez que un admin aprieta **Sincronizar ahora** en *Gestión › Sincronización*.
- **Cómo empareja:** cada fila del Sheet con su persona, por email; si no hay email, por nombre igual. Si el nombre solo *se parece*, pregunta («¿Es la misma persona?»). Una vez unidas, se reconocen por esa clave aunque la fila cambie de lugar.
- **Qué decide**, campo por campo, comparando con lo que decía cada lado la vez anterior:

| Situación | Qué hace |
|---|---|
| Dicen lo mismo | Nada |
| Cambió solo el Sheet | Actualiza la app y lo anota en el historial de la persona |
| Cambió solo la app | Escribe el valor en el Sheet |
| Cambiaron los dos, o no coinciden desde el arranque | **Conflicto:** la pantalla muestra los dos valores y el coordinador elige |
| El Sheet está vacío | No borra nada en la app |

- **Excepciones:** si en la app la persona está fuera del pipeline (archivada, ex miembro…) y el Sheet la tiene activa, o si el cambio de iglesia es de una iglesia miembro (afecta a todos sus pastores), no se aplica solo: queda como conflicto.
- **Nombre:** no se sincroniza (sigue valiendo el de Notion, como en la importación). Solo se usa para emparejar.
- **Evaluación presencial:** si el Sheet anota una fecha nueva de evaluación, queda como nota en el historial. No vuelve al Sheet.
- **Filas nuevas en el Sheet:** no se crean solas; la pantalla ofrece **Crear en la app**. Las personas del pipeline de la app que no están en el Sheet aparecen con **Agregar al Sheet** (se escriben en la primera fila libre debajo de la tabla, en inglés como el resto).
- **Qué nunca hace:** borrar filas o celdas del Sheet, escribir sobre una fila ocupada o pisar un dato cuando los dos lados cambiaron.

## Dónde está el código

| Archivo | Qué hace |
|---|---|
| `supabase/migrations/20261127180000_sincronizacion_sheet.sql` | Tablas (`sheet_links`, `sheet_conflicts`, `sheet_pending`, `sheet_ignored`, `sheet_sync_runs`) y las dos funciones con las que la app lee y guarda (`sheet_sync_state`, `sheet_sync_apply`). Solo admin o el token del reloj. |
| `supabase/migrations/20261127180100_sheet_reloj_semanal.sql` | El reloj de los lunes y el token (se genera dentro de Supabase, en Vault). |
| `src/lib/server/sheet/` | `google.js` (conexión con la cuenta de servicio, sin librerías), `campos.js` (columnas y reglas de cada campo), `plan.js` (la decisión), `sync.js` (lo orquesta). |
| `src/routes/sincronizacion/` | La pantalla. |
| `src/routes/api/sheet/semanal/` | Lo que llama el reloj. |
| `scripts/probar-sincronizacion.mjs` | Prueba con datos inventados (ver abajo). |

## Puesta en marcha (una sola vez)

1. **Cuenta de servicio de Google** (Facundo, con americalatina@acts29.com, en el proyecto `pipeline-a29-latinoamerica` de Google Cloud):
   1. *APIs y servicios › Biblioteca* → «Google Sheets API» → **Habilitar**.
   2. *IAM y administración › Cuentas de servicio* → **Crear cuenta de servicio**: nombre `pipeline-sheet`, sin roles.
   3. En esa cuenta: *Claves › Agregar clave › Crear clave nueva › JSON*. Se descarga un archivo `.json`: es la llave del robot. Si Google no deja crear claves, es una política de la organización acts29.com (`iam.disableServiceAccountKeyCreation`): la tiene que habilitar para este proyecto quien administre Google Workspace de Acts 29.
2. **Cloudflare** (*Workers & Pages › pipeline-a29 › Configuración › Variables y secretos*): agregar un **Secreto** `GOOGLE_SERVICE_ACCOUNT_KEY` con *todo* el contenido del `.json`. Después borrar el archivo descargado (o guardarlo en el gestor de contraseñas).
3. **Compartir el Sheet** con el email del robot (termina en `.iam.gserviceaccount.com`; la pantalla lo muestra) como **Editor**, sin enviar notificación.
4. **Supabase:** aplicar las dos migraciones de arriba. La del reloj crea el token en Vault.
5. **Token del reloj:** en el *SQL Editor* de Supabase, `select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_token';` y cargar ese valor en Cloudflare como **Secreto** `SHEET_SYNC_TOKEN`.
6. Publicar la app (push a `main`) y apretar **Sincronizar ahora**. La primera vez aparecen como conflictos las diferencias que ya había entre el Sheet y la app (por ejemplo, las que se decidieron a mano en la importación): se eligen una vez y no vuelven.

Para probar en la computadora con el Sheet real, las mismas variables (`GOOGLE_SERVICE_ACCOUNT_KEY`, `SHEET_SYNC_TOKEN`) pueden ir en `app/.env`. `PIPELINE_SHEET_ID` ya trae el ID del Dashboard.

## Prueba con datos inventados

Sin conectarse a nada: Postgres en memoria (PGlite, instalado aparte) con las migraciones reales y un Sheet de mentira con la forma de la pestaña Latam. Todas las personas son de ejemplo.

```powershell
$env:PGLITE = "<carpeta con @electric-sql/pglite instalado>"; node scripts/probar-sincronizacion.mjs
```

Cubre: emparejar por email y por nombre, conflicto al arrancar, cada caso de la tabla de arriba, nota de evaluación, crear, agregar al Sheet, vincular, ignorar, reactivar un archivado, «dejar así», corrida sin cambios, permisos, error de Google y la firma de la llave.
