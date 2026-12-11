// Arma el SQL para volver a cargar una copia de seguridad (las del Drive: pipeline-a29_….json.gz).
// No se conecta a nada: lee el archivo y escribe un .sql que se pega en el SQL Editor de Supabase
// (o se corre con psql). Ver docs/copias-de-seguridad.md antes de usarlo.
//
// Uso (desde la carpeta app):
//   node scripts/restaurar-respaldo.mjs <copia.json.gz> [--tablas people,churches] [--reemplazar] > restaurar.sql
//
//   --tablas      solo esas tablas (sin «public.»); por defecto, todas.
//   --reemplazar  vacía cada tabla elegida antes de cargarla (las demás no se tocan). Sin esto, solo agrega las filas que faltan
//                 (las que ya están, con la misma clave, quedan como están).
//
// El SQL corre en una transacción y con session_replication_role = replica: no dispara los avisos
// al Sheet y Notion ni revisa el orden de las claves foráneas mientras carga.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const archivo = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--tablas');
if (!archivo) { console.error('Uso: node scripts/restaurar-respaldo.mjs <copia.json.gz> [--tablas a,b] [--reemplazar]'); process.exit(1); }
const i = args.indexOf('--tablas');
const soloTablas = i >= 0 ? new Set(String(args[i + 1] ?? '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => (x.includes('.') ? x : `public.${x}`))) : null;
const reemplazar = args.includes('--reemplazar');

const crudo = readFileSync(archivo);
const copia = JSON.parse((crudo[0] === 0x1f && crudo[1] === 0x8b ? gunzipSync(crudo) : crudo).toString('utf8'));
if (copia.formato !== 1) { console.error(`Formato de copia desconocido: ${copia.formato}`); process.exit(1); }

/** @param {string} x */
const id = (x) => `"${x.replace(/"/g, '""')}"`;
/** @param {string} nombre esquema.tabla */
const tabla = (nombre) => nombre.split('.').map(id).join('.');
/** Texto entre $…$ que no choque con el contenido. @param {string} s */
function citar(s) {
	let tag = 'copia';
	while (s.includes(`$${tag}$`)) tag += 'x';
	return `$${tag}$${s}$${tag}$`;
}

const nombres = Object.keys(copia.tablas).filter((n) => !soloTablas || soloTablas.has(n));
if (soloTablas) for (const n of soloTablas) if (!copia.tablas[n]) console.error(`Aviso: la copia no tiene la tabla ${n}`);

const out = [];
out.push(`-- Restauración de la copia del ${copia.creado} (${nombres.length} tablas).`);
out.push(`-- Migraciones de esa copia: hasta ${copia.migraciones?.at(-1) ?? '(sin dato)'}. La base de destino tiene que tener el mismo esquema.`);
out.push('begin;');
out.push('set local session_replication_role = replica;');
// delete y no truncate: con replica no arrastra en cascada a las tablas que no se cargan
if (reemplazar) for (const n of nombres) out.push(`delete from ${tabla(n)};`);
for (const n of nombres) {
	const { columnas, filas } = copia.tablas[n];
	if (!filas.length) continue;
	const cols = columnas.map(id).join(', ');
	out.push(`-- ${n}: ${filas.length} filas`);
	out.push(`insert into ${tabla(n)} (${cols}) overriding system value\n  select ${cols} from jsonb_populate_recordset(null::${tabla(n)}, ${citar(JSON.stringify(filas))}::jsonb)\n  on conflict do nothing;`);
}
// los contadores de las columnas «identity» siguen desde el mayor id cargado
out.push(`do $$
declare r record; m bigint;
begin
  for r in select c.table_schema s, c.table_name t, c.column_name col from information_schema.columns c
    where c.is_identity = 'YES' and c.table_schema in ('public', 'private')
  loop
    execute format('select max(%I) from %I.%I', r.col, r.s, r.t) into m;
    if m is not null then
      perform setval(pg_get_serial_sequence(format('%I.%I', r.s, r.t), r.col), m);
    end if;
  end loop;
end $$;`);
out.push('commit;');
process.stdout.write(out.join('\n') + '\n');
console.error(`Listo: ${nombres.length} tablas, ${nombres.reduce((a, n) => a + copia.tablas[n].filas.length, 0)} filas.${copia.usuarios?.length ? ` La copia trae ${copia.usuarios.length} usuarios (id y email): no se recrean; ver docs/copias-de-seguridad.md.` : ''}`);
