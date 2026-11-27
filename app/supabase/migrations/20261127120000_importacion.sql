-- =====================================================================
-- Pipeline A29 · Paso 2 · Importación de datos reales (PRODUCT.md §17b)
-- Guarda qué fila de la app salió de qué ficha de Notion o fila del Sheet,
-- para que la carga (scripts/importar-reales.mjs → importar/carga.local.sql)
-- se pueda volver a correr sin duplicar personas, iglesias ni evaluaciones.
-- Vive en el esquema privado: la API no la expone y ningún rol la lee.
-- =====================================================================

create table private.import_map (
  clave text primary key,          -- notion:<id de página> · sheet:<email> · iglesia:<nombre>|<país> · notion-evento:<id> · sheet-evento:<país>|<fecha>
  tabla text not null check (tabla in ('people', 'churches', 'assessment_events')),
  fila bigint not null,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index import_map_fila_idx on private.import_map (tabla, fila);

alter table private.import_map enable row level security;
revoke all on private.import_map from public, anon, authenticated;
