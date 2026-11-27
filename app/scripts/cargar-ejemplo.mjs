// Carga supabase/seed/ejemplo.sql en Supabase entrando con la cuenta admin de PRUEBA.
// Usa la función temporal public.tmp_cargar_ejemplo (que solo acepta ese archivo exacto).
// Uso: node scripts/cargar-ejemplo.mjs  (lee la clave de supabase/seed/cuentas-prueba.local.txt)
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const SB_URL = 'https://rfqwahzaaulujtlhjeve.supabase.co';
const KEY = 'sb_publishable_EV8YVRJamgr4V8JClqtAnw_XsSTG8Pr'; // pública
const pw = readFileSync(new URL('../supabase/seed/cuentas-prueba.local.txt', import.meta.url), 'utf8').match(/Clave: (\S+)/)?.[1];
const sql = readFileSync(new URL('../supabase/seed/ejemplo.sql', import.meta.url), 'utf8');

const sb = createClient(SB_URL, KEY, { auth: { persistSession: false } });
const { error: e1 } = await sb.auth.signInWithPassword({ email: 'admin@ejemplo.test', password: pw ?? '' });
if (e1) { console.error('No pudo entrar:', e1.message); process.exit(1); }
const { data, error } = await sb.rpc('tmp_cargar_ejemplo', { sql });
console.log(error ? 'Error: ' + error.message : 'Resultado: ' + data);
