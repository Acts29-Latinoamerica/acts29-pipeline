# Importación de datos reales (Paso 2 · PRODUCT.md §17b)

Esta carpeta junta todo lo de la importación. **Los archivos `*.local.*` tienen datos reales y confidenciales: nunca suben a GitHub** (están en `.gitignore`). Lo único que se versiona es este README y `decisiones.ejemplo.json`.

| Archivo | Qué es |
|---|---|
| `notion-personas.local.json` | Copia de la base «Partners, Candidates & Aplicants» (Notion › Acts 29 › Miembros) |
| `notion-eventos.local.json` | Copia de la base «Eventos de evaluación» (Notion › Evaluaciones Presenciales) |
| `sheet-latam.local.json` | Copia de la pestaña **Latam** del «Global Pipeline Dashboard» (leída con americalatina@acts29.com) |
| `decisiones.local.json` | Lo que Facundo decidió sobre el informe (formato en `decisiones.ejemplo.json`) |
| `ensayo.local.md` | **El informe**: lo que no cierra y hay que decidir |
| `carga.local.sql` | El SQL de carga, generado. **No se corre sin el visto bueno de Facundo.** |

## Cómo se usa

1. **Renovar las copias** (lo hace Claude con los conectores, solo lectura):
   - Notion personas: `notion-query-data-sources` sobre `collection://1ad1a53e-22ab-81aa-bb74-000b97a9dc65` con la consulta de abajo. Devuelve de a 100 filas: hay que pedir todas.
   - Notion eventos: lo mismo sobre `collection://a48f68c9-2e3f-4fd2-a7ab-b59137464e62`.
   - Sheet: Composio `GOOGLESHEETS_BATCH_GET`, cuenta `americalatina@acts29.com`, spreadsheet `1or4jNNbrj7lQoE9eQCxHcwPF2Jr6Li4cevXJlx_VMmU`, rango `Latam!A1:T200`. Se guarda `values` tal cual.
2. `node scripts/importar-reales.mjs` (desde `app`). Escribe `ensayo.local.md` y `carga.local.sql`. No se conecta a nada.
3. Facundo lee el informe y responde. Sus respuestas van a `decisiones.local.json` y se vuelve al paso 2 hasta que el informe quede limpio. Qué se puede decidir (ver `decisiones.ejemplo.json`):
   - `aplicantes_recruit` (`sheet` o `notion`) y `nombres` (`notion` o `sheet`): reglas generales.
   - `excluir`: fichas que no se cargan. `estado`: etapa y estado puestos a mano.
   - `vincular`: une una fila del Sheet con una ficha de Notion cuando no coinciden solas.
   - `unir_iglesias`: dos nombres que son la misma iglesia.
   - `iglesia_propia`: personas del pipeline que se preparan como ancianos para quedarse en su iglesia miembro (quedan vinculadas a ella). `iglesia_envia`: la iglesia que las envía a plantar.
   - `dos_en_una`: fichas con dos personas que se cargan como una.
   - `evaluaciones`: omitir una evaluación o corregir sus fechas y su estado.
4. **Carga real, solo con su visto bueno:**
   1. Aplicar la migración `supabase/migrations/20261127120000_importacion.sql` (crea `private.import_map`).
   2. Correr `supabase/seed/borrar-ejemplo.sql` (borra los datos y las cuentas de prueba).
   3. Correr `carga.local.sql` en el editor SQL de Supabase (o con la conexión de Supabase de Claude). Es una sola transacción: si algo falla, no queda nada a medias.
   4. Revisar la app con Facundo.

**Volver a correr:** la carga usa `private.import_map` para reconocer lo que ya cargó, así que no duplica. Pero **pisa** los campos importados con lo que digan Notion y el Sheet. Sirve mientras se ajusta la primera carga; cuando el equipo empiece a usar la app (Paso 3), los cambios van por la sincronización y no por este script.

### Consulta de Notion (personas)

```sql
SELECT substr(url,-32) id, Name, Status, Region, "País" pais, Ciudad, "Nombre Iglesia" iglesia,
  "Dirección Iglesia" dir, "Telefono Iglesia" tel_iglesia, Website website, Redes redes,
  Email, Whatsapp, Esposa esposa, "Tel esposa" tel_esposa, "Dirección personal" dir_personal,
  "date:Fecha nacimiento:start" nacimiento, "Formularios aprobados" fa, "Formularios en seguimiento" fs,
  "date:Fecha miembro A29:start" fm, "date:Fecha lanzamiento iglesia:start" fl, Coach,
  "Coach (relación)" coachrel, "Evaluación presencial" ev, "Próxima acción" pa,
  "date:Fecha próxima acción:start" fpa
FROM "collection://1ad1a53e-22ab-81aa-bb74-000b97a9dc65" ORDER BY Name LIMIT 100 OFFSET 0
```

Formato del archivo: `{ "fuente", "leido", "parcial": false, "filas": [ … ] }` (las listas de `fa`, `fs`, `coachrel` y `ev` como arreglos).

## Mapeo campo por campo

Regla general (PRODUCT.md §11): **en los campos que tiene el Sheet, gana el Sheet; en los demás, Notion.** Excepción propuesta: el nombre de la persona sale de Notion (el Sheet tiene errores de tipeo); se cambia con `"nombres": "sheet"`.

### Cómo se unen las fuentes

- Cada fila del Sheet se une a su ficha de Notion **por email**; si no hay email que coincida, **por nombre** (primer nombre parecido y apellido igual o casi). Las uniones por nombre salen en el informe para confirmar.
- Quien está solo en el Sheet se crea igual (el Sheet es la fuente oficial). Quien está solo en Notion también, y el informe avisa que falta en el Sheet.
- Fuera de la app: País o Region Canadá, Brasil o Estados Unidos, y las fichas vacías.

### `people`

| Campo | Sale de |
|---|---|
| `first_name`, `last_name` | Name (Notion), limpio de `\|`, apodos entre comillas y saltos de línea. Primera palabra = nombre; si hay 4 palabras o más, las dos primeras |
| `country`, `region_id` | Country (Sheet) → País (Notion) → lo que diga la ciudad. **La región sale siempre del país** (§5); si la Region de Notion no coincide, se avisa |
| `city` | City (Sheet) → Ciudad (Notion), cortando «, Estado, País» y traduciendo «Guatemala City», «Cuzco», etc. |
| `stage`, `pipeline_status` | Pipeline Stage (Sheet): Recruit → rec, Train → ent, Assessment → ass, Cohort 1 → c1, Cohort 2 → c2. Si no está en el Sheet, Status (Notion) con la tabla de §6.1. Si Notion dice Transición o Archivado y el Sheet lo tiene activo, **queda fuera** hasta que Facundo decida |
| `stage` de «Miembro» | c2 si el Sheet lo tiene en Cohort 2; si no, vacío (= Miembros activos › Establecida) |
| `assessment_step` | 3 si «Por evaluar»; 2 si tiene aprobados A29 Values, Usted y Acts 29, Antecedentes y Plantación o Iglesia Existente; si no, 1 |
| `church_id` | La iglesia miembro (ver `churches`). Ex miembros y archivados de esa iglesia también quedan vinculados |
| `church_name` | Nombre de iglesia de quienes están en el pipeline (todavía no es iglesia miembro). «Plantando», «Plantación», «core group» se descartan |
| `sending_church` | «If Yes, Name of sending Church» (Sheet); si no, lo que diga Notion («ENVIADORA: …», «Enviado de …», «plantación de …»). Si alguien del pipeline figura con una iglesia que ya es miembro, se toma como iglesia que envía |
| `origin` | «Iglesia A29 que envía» si el Sheet dice «From an A29 Church? Yes» |
| `email` | Email del Sheet, si no el de Notion. Si hay varios, el primero; los demás van a notas |
| `whatsapp` | Whatsapp (Notion) |
| `birth_date` | Fecha nacimiento (Notion) |
| `personal_address` | Dirección personal (Notion) |
| `spouse_name`, `spouse_phone` | Esposa, Tel esposa (Notion) |
| `social` | Redes (Notion) como `{ "otra": url }` (Notion no dice de qué red es) |
| `mentor_name` | Coach (texto, Notion) |
| `next_action`, `due_date` | Próxima acción, Fecha próxima acción (Notion) |
| `action_owner` | Si la próxima acción empieza con «Esperar…» → plantador; si no → coordinador |
| `is_example` | siempre `false` |

### `churches` (solo iglesias miembro: Cohort 2 y establecidas)

| Campo | Sale de |
|---|---|
| (unión) | Pastores con el mismo nombre de iglesia en el mismo país se unen en **una iglesia** (se comparan sin «Iglesia», «de», «y», tildes ni mayúsculas). Nombres parecidos pero no iguales quedan separados y van al informe |
| `name` | Name of new Church plant (Sheet); si no, Nombre Iglesia (Notion), la variante mejor escrita |
| `kind` | `plantation` si algún pastor está en Cohort 2; si no, `established` |
| `region_id`, `country`, `city` | Los del pastor |
| `address_text` | Dirección Iglesia (Notion), sin «Contactar», «habló con Fredy» ni links. **Sin coordenadas**: todas quedan «sin ubicar en el mapa» |
| `address_lat`, `address_lng`, `address_place_id` | vacíos (se completan con el buscador de direcciones) |
| `launch_date` | Launch date (Sheet, «Mes-Año» → día 1); si no, Fecha lanzamiento iglesia (Notion) |
| `member_since` | Año de Fecha miembro A29 (Notion) |
| `phone`, `website` | Telefono Iglesia, Website (Notion) |

### `person_forms`

Formularios aprobados → `approved`; Formularios en seguimiento → `following`. A quien está en Assessment se le agregan como `pending` los que falten (A29 Values, Usted y Acts 29, Antecedentes y Plantación o Iglesia Existente).

### `person_private` («Solo equipo»)

Solo `internal_notes`, con: otros emails, comentarios del Sheet, idioma si no es español, evaluación prevista según el Sheet, dirección de la iglesia de quien todavía no es miembro y lanzamiento previsto. El resto (resumen, fortalezas, red flags…) lo prepara la IA después (§12).

### `person_events` (historial)

«Date added to the Pipeline» (Sheet) → «Entró al Pipeline Dashboard» y, si fue evaluado, «Evaluación presencial: Mes-Año».

### `assessment_events`

Base «Eventos de evaluación» (Notion) unida con la tabla «Next CP Assessment Conferences» del Sheet por país y mes. Gana la fecha del Sheet; si falta la de cierre, se suponen 2 días. Estado: Planificado → `planned`, Realizado → `done`, Cancelado → `cancelled`. Los candidatos vinculados en Notion van a `assessment_event_applicants` (hoy no hay ninguno).

### Lo que no se importa (todavía)

- La base «Reuniones» y las notas de reuniones.
- La base vieja de «Alex Stuff» (§6.1: se usa solo la de Miembros).
- Ibagué, Heredia y Monterrey 2025 (no están en Notion ni en el Sheet con fechas).
