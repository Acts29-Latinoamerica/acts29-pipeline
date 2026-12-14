# Copias de seguridad de la base

El plan gratis de Supabase no guarda copias. La app hace una por día y la sube al Drive de Acts 29 (PRODUCT.md §15).

## Cómo funciona
- Todos los días a las 3:30 (hora de Uruguay), un reloj de Supabase (`copia-de-seguridad-diaria`) le pide a la app `/api/respaldo`.
- La app pide a la base todo su contenido (`public.respaldo_datos`), lo comprime y lo sube como `pipeline-a29_AAAA-MM-DD_HHMM.json.gz` a la carpeta `DRIVE_RESPALDOS_ID`.
- Quedan las últimas 30 copias y, de antes, la primera de cada mes. Las demás van a la papelera del Drive (se pueden recuperar durante 30 días).
- En **Gestión › Sincronización › Copias de seguridad** se ve la última copia, los errores y un botón para hacer una al momento (solo admin).

Qué lleva:
- Todas las tablas del esquema `public` (las tablas nuevas entran solas) y `private.import_map`.
- Los usuarios, solo con id y email.
- La lista de archivos guardados en Supabase (nombre y tamaño), pero no los archivos. Las fotos y medios ya viven en el Drive.

Qué no lleva: las claves del esquema `private` (Instagram, Facebook, YouTube, bots y avisos). Si hay que restaurar, se vuelven a conectar desde la app.

La copia tiene datos confidenciales de aplicantes. La carpeta tiene que ser privada: solo administradores y la cuenta de servicio.

## Puesta en marcha (una vez)
1. En el Drive de Acts 29, crear una carpeta privada para las copias dentro de una unidad compartida. Una cuenta de servicio no tiene espacio propio y no puede subir a «Mi unidad». Si la unidad «Latam» la ven personas que no deberían ver fichas, crear una unidad compartida aparte solo con administradores.
2. Compartir esa carpeta con la cuenta de servicio (el email que aparece en Gestión › Sincronización). Como **Administrador de contenido**, para que pueda mandar las copias viejas a la papelera. Como Colaborador también sube las copias, pero las viejas se acumulan y la app avisa.
3. Copiar el ID de la carpeta (lo que va después de `/folders/` en la dirección) y cargarlo en Cloudflare Pages como variable `DRIVE_RESPALDOS_ID` (Settings › Variables and Secrets, en Production). Volver a publicar.
4. Aplicar las migraciones `20261211120000_copias_de_seguridad.sql` y `20261211120100_copias_de_seguridad_reloj.sql`.
5. En Gestión › Sincronización, tocar **Hacer una copia ahora** y revisar que el archivo aparezca en la carpeta.

## Restaurar
Una copia se vuelve a cargar con un script que arma el SQL. No se conecta a nada.

1. Bajar del Drive la copia que se quiere usar.
2. Desde la carpeta `app`:
   ```
   node scripts/restaurar-respaldo.mjs pipeline-a29_2026-12-11_0330.json.gz > restaurar.sql
   ```
   - `--tablas people,churches`: solo esas tablas.
   - `--reemplazar`: vacía esas tablas antes de cargar. Sin esto, solo agrega las filas que faltan y no pisa las que ya están.
3. Pegar `restaurar.sql` en el SQL Editor de Supabase (o correrlo con psql). Corre en una sola transacción: si algo falla, no cambia nada.
4. **No subir `restaurar.sql` ni la copia al repo**: tienen datos de aplicantes. Borrarlos de la computadora al terminar.

Detalles:
- El SQL corre con `session_replication_role = replica`, así que no avisa al Sheet ni a Notion mientras carga y no revisa el orden de las claves foráneas.
- La base de destino tiene que tener el mismo esquema que la copia. El SQL dice hasta qué migración llegaba.
- Los usuarios (cuentas de ingreso) no se recrean. Si se borró una fila por error, los usuarios siguen ahí. Si hubiera que pasar todo a un proyecto nuevo de Supabase, cada persona entra de nuevo con Google y hay que volver a asignarle sus roles.

## Prueba
`PGLITE=<carpeta con @electric-sql/pglite> node scripts/probar-respaldo.mjs` hace una copia en una base en memoria con datos inventados, la borra, la restaura y compara.
