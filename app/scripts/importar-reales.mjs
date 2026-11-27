// Paso 2 del lanzamiento (PRODUCT.md §17b): ensayo e importación de los datos reales.
//
// No se conecta a ningún servicio. Lee copias locales de Notion y del Pipeline
// Dashboard (archivos *.local.json en app/importar, que nunca suben a GitHub) y escribe:
//   - importar/ensayo.local.md : el informe de lo que no cierra, para que Facundo decida.
//   - importar/carga.local.sql : el SQL de carga. Se puede correr varias veces sin
//     duplicar (usa private.import_map). Solo se corre a mano, con su visto bueno.
//
// Uso (desde la carpeta app):  node scripts/importar-reales.mjs [--hoy 2026-11-26]
// Ver importar/README.md para cómo se renuevan las copias y el formato de decisiones.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = new URL('../importar/', import.meta.url);
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const HOY = arg('--hoy', new Date().toISOString().slice(0, 10));

const leer = (f, opcional = false) => {
	const u = new URL(f, DIR);
	if (!existsSync(u)) { if (opcional) return null; throw new Error(`Falta ${fileURLToPath(u)} (ver importar/README.md)`); }
	return JSON.parse(readFileSync(u, 'utf8'));
};
const notionPersonas = leer('notion-personas.local.json');
const notionEventos = leer('notion-eventos.local.json');
const sheet = leer('sheet-latam.local.json');
const dec = leer('decisiones.local.json', true) ?? {};

// ---------------------------------------------------------------- utilidades
const clean = (s) => (s == null ? '' : String(s)).replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (s) => clean(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const STOP = new Set(['iglesia', 'y', 'de', 'la', 'el', 'del', 'los', 'las', 'the', 'church', 'en']);
const nucleo = (s) => norm(s).split(' ').filter((w) => w && !STOP.has(w)).join(' ');
const lev = (a, b) => {
	const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
	for (let j = 1; j <= b.length; j++) d[0][j] = j;
	for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
		d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
	return d[a.length][b.length];
};
const titulo = (s) => (s === s.toUpperCase() && /[A-Z]/.test(s) ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()) : s);
const emailsDe = (s) => clean(s).split(/[\s/,;]+/).filter((x) => x.includes('@')).map((x) => x.toLowerCase());
const digitos = (s) => clean(s).replace(/\D/g, '').slice(-8);
const MESES = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
/** "10/1/2024" → 2024-10-01 · "Jul-2023" → 2023-07-01 · otro → null */
const fechaSheet = (s) => {
	const t = clean(s); let m;
	if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[1])}-${pad(m[2])}`;
	if ((m = t.match(/^([A-Za-z]{3})-(\d{4})$/)) && MESES[m[1].toLowerCase()]) return `${m[2]}-${pad(MESES[m[1].toLowerCase()])}-01`;
	return null;
};
const sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 864e5);
const corto = (id) => '#' + id.slice(-6);

// ---------------------------------------------------------------- países y regiones (PRODUCT.md §5)
const REGIONES = {
	mex: ['México'],
	car: ['Cuba', 'República Dominicana', 'Puerto Rico', 'Haití', 'Jamaica', 'Bahamas', 'Trinidad y Tobago', 'Barbados', 'Antigua y Barbuda', 'Dominica', 'Granada', 'San Vicente y las Granadinas', 'Santa Lucía', 'San Cristóbal y Nieves'],
	cam: ['Guatemala', 'Belice', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panamá'],
	atl: ['Colombia', 'Venezuela', 'Guyana', 'Surinam', 'Guayana Francesa'],
	and: ['Ecuador', 'Perú', 'Bolivia'],
	cs: ['Uruguay', 'Chile', 'Argentina', 'Paraguay']
};
const REGION_NOMBRE = { mex: 'México', car: 'Caribe', cam: 'Centroamérica', atl: 'Atlántico', and: 'Andina', cs: 'Cono Sur' };
const PAIS = new Map();
for (const [r, ps] of Object.entries(REGIONES)) for (const p of ps) PAIS.set(norm(p), { pais: p, region: r });
for (const [alias, p] of [['mexico', 'México'], ['peru', 'Perú'], ['dominican republic', 'República Dominicana'], ['rep dom', 'República Dominicana'], ['rd', 'República Dominicana'], ['belize', 'Belice'], ['haiti', 'Haití'], ['panama', 'Panamá']])
	PAIS.set(alias, PAIS.get(norm(p)));
const FUERA = new Set(['brasil', 'brazil', 'canada', 'estados unidos', 'eeuu', 'usa', 'united states']);
/** @returns {{pais:string, region:string}|{fuera:string}|null} */
const paisDe = (s) => {
	const n = norm(s);
	if (!n) return null;
	if (FUERA.has(n)) return { fuera: clean(s) };
	if (PAIS.has(n)) return PAIS.get(n);
	const ultima = norm(String(s).split(',').slice(-1)[0]);
	if (PAIS.has(ultima)) return PAIS.get(ultima);
	for (const [k, v] of PAIS) if (k.length > 3 && (` ${n} `).includes(` ${k} `)) return v;
	return null;
};
const REGION_NOTION = { mexico: 'mex', 'centro america': 'cam', caribe: 'car', atlantico: 'atl', andino: 'and', 'cono sur': 'cs', canada: 'FUERA' };
const ETAPA_SHEET = { recruit: 'rec', train: 'ent', assessment: 'ass', 'cohort 1': 'c1', 'cohort 2': 'c2' };
const ETAPA_NOMBRE = { rec: 'Reclutamiento', ent: 'Entrenamiento', ass: 'Assessment', c1: 'Condiciones · Cohort 1', c2: 'Cohort 2' };
const ESTADO_NOMBRE = { active: 'activo', former_member: 'ex miembro', archived: 'archivado' };
const etiqueta = (p) => p.pipeline_status !== 'active' ? `fuera del pipeline (${ESTADO_NOMBRE[p.pipeline_status]})`
	: p.stage ? ETAPA_NOMBRE[p.stage] + (p.stage === 'ass' ? ` › paso ${p.assessment_step}` : '') : p.anciano ? 'Miembros activos (anciano)' : 'Miembros activos › Establecida';

// ---------------------------------------------------------------- limpiezas
const CIUDAD_ES = { 'guatemala city': 'Ciudad de Guatemala', 'cdad de guatemala': 'Ciudad de Guatemala', cuzco: 'Cusco', havana: 'La Habana', 'mexico city': 'Ciudad de México' };
const mismaCiudad = (a, b) => { const x = nucleo(a), y = nucleo(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };
function ciudadDe(raw, pais) {
	let s = clean(raw);
	const avisos = [];
	if (!s) return { ciudad: '', avisos: ['sin ciudad'] };
	if (/\.\.\.$/.test(s)) { avisos.push('cortada'); s = s.replace(/,?\s*\S*\.\.\.$/, ''); }
	let partes = s.split(',').map((x) => x.trim()).filter(Boolean);
	if (partes.length > 1 && /^(zone|zona)\s*\d+|\d|blvd|carr\.|interior|\(/i.test(partes[0])) partes = partes.slice(1);
	s = partes[0] ?? '';
	s = CIUDAD_ES[norm(s)] ?? s;
	if (pais && norm(s) === norm(pais)) { avisos.push('dice solo el país'); s = ''; }
	if (/\d|blvd|carr\.|interior|zona|\(/i.test(s)) avisos.push('parece una dirección');
	return { ciudad: s, avisos };
}

const MARCADOR = /^(plantando|plantacion|plant|core group|contactar|por confirmar|nueva plantacion)$|^iglesia existente/;
/** Nombre de iglesia de Notion: separa marcadores («Plantando») e iglesias que envían. */
function iglesiaDe(raw) {
	const s = clean(raw).replace(/^"+|"+$/g, '').replace(/\.$/, '').trim();
	const n = norm(s);
	if (!n) return { nombre: null };
	if (MARCADOR.test(n)) return { nombre: null, marcador: s };
	let m;
	if ((m = s.match(/^enviadora:\s*(.+)$/i)) || (m = s.match(/^enviado de\s+(.+)$/i)) || (m = s.match(/^plantaci[oó]n de\s+(.+)$/i)) || (m = s.match(/^(.+?)\s*\(iglesia madre/i)))
		return { nombre: null, envia: clean(m[1]) };
	return { nombre: s };
}

/** Dirección de la iglesia: descarta notas («Contactar») y marca las incompletas. */
function direccionDe(raw) {
	const s = clean(raw);
	if (!s) return {};
	const n = norm(s);
	if (/^https?:/i.test(s)) return { descartada: s, web: s };
	if (['contactar', 'hablo con fredy'].includes(n)) return { descartada: s };
	return { texto: s, incompleta: !/\d/.test(s) };
}

function partirNombre(full) {
	const w = full.split(' ').filter(Boolean);
	if (w.length <= 1) return [full, ''];
	if (w.length >= 4) return [w.slice(0, 2).join(' '), w.slice(2).join(' ')];
	return [w[0], w.slice(1).join(' ')];
}
const nombreLimpio = (s) => titulo(clean(String(s ?? '').replace(/[“"][^”"]*[”"]/g, ' ').replace(/\s*\(y\s[^)]*\)/i, '')));

// ---------------------------------------------------------------- decisiones (importar/decisiones.local.json)
const resolverClave = (k) => {
	if (!k) return null;
	if (k.startsWith('#')) { const f = notionPersonas.filas.find((r) => r.id.endsWith(k.slice(1))); return f ? 'notion:' + f.id : null; }
	return k;
};
const mapaDec = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [resolverClave(k), v]));
const DEC = {
	excluir: mapaDec(dec.excluir),
	estado: mapaDec(dec.estado),
	vincular: Object.fromEntries(Object.entries(dec.vincular ?? {}).map(([k, v]) => [k, resolverClave(v)])),
	unir: (dec.unir_iglesias ?? []).map((par) => par.map(norm)),
	propia: new Set((dec.iglesia_propia ?? []).map(resolverClave)),
	envia: mapaDec(dec.iglesia_envia),
	dosEnUna: mapaDec(dec.dos_en_una),
	evaluaciones: dec.evaluaciones ?? {},
	aplicantesRecruit: dec.aplicantes_recruit ?? null,
	nombres: dec.nombres ?? 'notion',
	nombresDecidido: 'nombres' in dec
};
const hayDecisiones = Object.keys(dec).some((k) => !k.startsWith('_'));

// ---------------------------------------------------------------- 1. Notion
const FORM_REQ = ['A29 Values', 'Usted y Acts 29', 'Antecedentes'];
const informe = { excluidas: [], avisosPersona: [], conflictos: [], difEtapa: [], difs: [], soloSheet: [], soloNotion: [], porNombre: [], duplicados: [], dosEnUna: [] };
const personas = [];

for (const r of notionPersonas.filas) {
	const key = 'notion:' + r.id;
	const nombre = nombreLimpio(r.Name);
	const st = norm(r.Status);
	const p = {
		key, ref: corto(r.id), notion: r, nombre, avisos: [], notas: [], historial: [],
		emails: emailsDe(r.Email), whatsapp: clean(r.Whatsapp) || null,
		pipeline_status: 'active', stage: null, assessment_step: null, anciano: false, miembro: false,
		statusNotion: clean(r.Status) || '(vacío)'
	};
	if (/\(y\s/i.test(r.Name ?? '')) { informe.dosEnUna.push(p); p.notas.push(`En Notion la ficha era «${clean(r.Name)}».`); }
	if (/[|“”]/.test(r.Name ?? '') || /\n/.test(r.Name ?? '')) p.avisos.push('nombre con símbolos o saltos de línea (se limpió)');

	if (['prospecto', 'contactar'].includes(st)) p.stage = 'rec';
	else if (st === 'aplicante') p.stage = 'ass';
	else if (st === 'por evaluar') { p.stage = 'ass'; p.assessment_step = 3; }
	else if (st === 'candidato') p.stage = 'c1';
	else if (st === 'miembro') p.miembro = true;
	else if (st === 'ancianos') p.anciano = true;
	else if (st === 'transicion') p.pipeline_status = 'former_member';
	else if (st === 'archivado') p.pipeline_status = 'archived';
	else p.sinEstado = true;

	// país y región
	const regN = REGION_NOTION[norm(r.Region)] ?? null;
	const pd = paisDe(r.pais) ?? paisDe(r.Ciudad);
	if (regN === 'FUERA' || pd?.fuera) { informe.excluidas.push({ p, motivo: `fuera de la app (${pd?.fuera ?? 'Canadá'})` }); continue; }
	if (p.sinEstado && !r.Email && !r.Ciudad && !r.pais) { informe.excluidas.push({ p, motivo: 'ficha vacía: sin Status, país, ciudad ni email' }); continue; }
	if (p.sinEstado) { p.stage = 'rec'; p.avisos.push('sin Status en Notion: queda en Reclutamiento'); }
	p.country = pd?.pais ?? null;
	p.region_id = pd?.region ?? regN;
	if (!r.pais && pd) p.avisos.push(`sin País en Notion: deduje ${pd.pais} por la ciudad`);
	if (!pd && regN) p.avisos.push('sin país: solo se sabe la región');
	if (pd && regN && regN !== pd.region) p.avisos.push(`Region de Notion «${clean(r.Region)}» no coincide con ${pd.pais} (${REGION_NOMBRE[pd.region]}); uso la del país`);
	if (pd && r.Ciudad) { const pc = paisDe(String(r.Ciudad).split(',').slice(-1)[0]); if (pc?.pais && pc.pais !== pd.pais) p.avisos.push(`la ciudad «${clean(r.Ciudad)}» es de ${pc.pais}, pero el País dice ${pd.pais}`); }
	const c = ciudadDe(r.Ciudad, p.country);
	p.city = c.ciudad; p.avisosCiudad = c.avisos;

	// iglesia
	const ig = iglesiaDe(r.iglesia);
	p.iglesiaNombre = ig.nombre; p.iglesiaNotion = ig.nombre; p.envia = ig.envia ?? null;
	if (ig.marcador) p.avisos.push(`«${ig.marcador}» no es un nombre de iglesia (se ignora)`);
	p.dir = direccionDe(r.dir);
	p.fl = r.fl ?? null; p.fm = r.fm ?? null;
	p.tel_iglesia = clean(r.tel_iglesia) || null; p.website = clean(r.website) || p.dir.web || null;

	// formularios y próxima acción
	const fa = r.fa ?? [], fs = r.fs ?? [];
	p.forms = {};
	for (const f of fs) p.forms[f] = 'following';
	for (const f of fa) p.forms[f] = 'approved';
	p.formsCompletos = FORM_REQ.every((f) => fa.includes(f)) && (fa.includes('Plantación') || fa.includes('Iglesia Existente'));
	p.next_action = clean(r.pa) || null;
	// La próxima acción la ven los líderes de región; si toca temas delicados, va a «Solo equipo»
	if (p.next_action && /infidel|adulter|divorc|abus|pornograf|adicci|denuncia/i.test(p.next_action)) {
		p.notas.push(`Próxima acción completa (Notion): ${p.next_action}`);
		p.next_action = 'Seguimiento de temas sensibles: ver notas internas («Solo equipo»).';
		p.avisos.push('próxima acción con temas delicados: el texto completo pasa a notas internas');
	}
	p.due_date = r.fpa ?? null;
	p.action_owner = p.next_action ? (/^(esperar|sin pendientes)/i.test(p.next_action) ? 'planter' : 'coordinator') : null;
	p.mentor_name = clean(r.Coach) || null;
	// Esposa: «soltero» no es un nombre; el email puede venir en el mismo campo
	const esposa = clean(r.esposa);
	if (/^solter[oa]$/i.test(esposa)) { p.spouse_name = null; p.notas.push('Soltero (según Notion).'); }
	else {
		p.spouse_email = emailsDe(esposa)[0] ?? null;
		p.spouse_name = clean(esposa.replace(/\S+@\S+/g, '').replace(/[()/]/g, ' ')) || null;
	}
	p.spouse_phone = clean(r.tel_esposa) || null;
	p.personal_address = clean(r.dir_personal) || null; p.birth_date = r.nacimiento ?? null;
	// Redes: puede haber varios links juntos; se ordenan por red
	p.social = {};
	for (const u of clean(r.redes).split(/\s+/).filter((x) => /^https?:/i.test(x))) {
		const red = (u.match(/instagram|facebook|youtube|tiktok|linkedin|twitter|x\.com/i)?.[0] ?? 'otra').toLowerCase().replace('x.com', 'twitter');
		p.social[p.social[red] ? red + '_2' : red] = u;
	}
	if (p.emails.length > 1) p.avisos.push(`tiene ${p.emails.length} emails: uso el primero y guardo el otro en notas`);
	p.evaluacionesNotion = r.ev ?? [];
	personas.push(p);
}
const porKey = new Map(personas.map((p) => [p.key, p]));

// ---------------------------------------------------------------- 2. Sheet (pestaña Latam)
const V = sheet.values;
const hIdx = V.findIndex((row) => norm(row[0]) === 'region' && norm(row[3]) === 'name');
const filasSheet = V.slice(hIdx + 1).filter((row) => clean(row[3])).map((row, i) => ({
	fila: hIdx + 2 + i, sub: clean(row[1]), alta: fechaSheet(row[2]), nombre: nombreLimpio(row[3]), emails: emailsDe(row[4]),
	pais: clean(row[5]), ciudad: clean(row[6]), idioma: clean(row[7]), etapa: ETAPA_SHEET[norm(row[8])] ?? null, etapaTexto: clean(row[8]),
	evaluado: norm(row[9]) === 'yes', fechaEval: clean(row[10]), lanzo: norm(row[11]) === 'yes', lanzamiento: fechaSheet(row[12]),
	iglesia: clean(row[13]), contexto: clean(row[14]), lugar: clean(row[15]), deA29: norm(row[16]), envia: clean(row[17]),
	comentario: clean(row[18]), portal: clean(row[19])
}));
const eventosSheet = V.slice(0, hIdx).filter((row) => fechaSheet(row[6]) && clean(row[5])).map((row) => ({ lugar: clean(row[5]), fecha: fechaSheet(row[6]), cps: clean(row[7]), notas: clean(row[8]) }));

// vincular cada fila del Sheet con su ficha de Notion: por email, después por nombre
const porEmail = new Map();
for (const p of personas) for (const e of p.emails) porEmail.set(e, p);
const tokens = (s) => norm(s).split(' ').filter(Boolean);
function buscarPorNombre(s) {
	const t = tokens(s.nombre);
	const cands = personas.filter((p) => {
		const u = tokens(p.nombre);
		if (norm(p.nombre) === norm(s.nombre)) return true;
		const primero = u[0] === t[0] || (Math.min(u[0].length, t[0].length) >= 4 && (u[0].startsWith(t[0]) || t[0].startsWith(u[0])));
		const ultimo = u.slice(1).some((w) => w === t[t.length - 1] || (w.length > 4 && lev(w, t[t.length - 1]) <= 2));
		return primero && ultimo && t.length > 1;
	});
	return cands.length === 1 ? cands[0] : null;
}
const usadas = new Map();
for (const s of filasSheet) {
	const k = 'sheet:' + (s.emails[0] ?? norm(s.nombre).replace(/ /g, '-'));
	s.key = k;
	let p = DEC.vincular[k] ? porKey.get(DEC.vincular[k]) : null;
	let como = p ? 'decisión' : null;
	if (!p) for (const e of s.emails) if (porEmail.has(e)) { p = porEmail.get(e); como = 'email'; break; }
	if (!p) { p = buscarPorNombre(s); if (p) como = 'nombre'; }
	if (p && usadas.has(p.key)) { informe.duplicados.push({ tipo: 'Sheet', texto: `«${s.nombre}» (fila ${s.fila}) y «${usadas.get(p.key).nombre}» (fila ${usadas.get(p.key).fila}) apuntan a la misma ficha de Notion (${p.nombre} ${p.ref})` }); }
	if (p) { p.sheet = s; usadas.set(p.key, s); if (como === 'nombre' && norm(p.nombre) !== norm(s.nombre)) informe.porNombre.push({ p, s }); }
	else s.solo = true;
}

// personas que están solo en el Sheet: se crean (el Sheet es la fuente oficial)
for (const s of filasSheet.filter((x) => x.solo)) {
	const pd = paisDe(s.pais);
	const p = {
		key: s.key, ref: `fila ${s.fila}`, nombre: s.nombre, avisos: [], notas: [], historial: [], soloSheet: true,
		emails: s.emails, whatsapp: null, pipeline_status: 'active', stage: s.etapa ?? 'rec', assessment_step: null, anciano: false, miembro: false,
		statusNotion: '(no está en Notion)', forms: {}, formsCompletos: false, social: {}, dir: {}
	};
	if (pd?.fuera) { informe.excluidas.push({ p, motivo: `fuera de la app (${pd.fuera})` }); continue; }
	p.country = pd?.pais ?? null; p.region_id = pd?.region ?? null;
	const c = ciudadDe(s.ciudad, p.country); p.city = c.ciudad; p.avisosCiudad = c.avisos;
	p.iglesiaNombre = s.iglesia || null;
	if (!s.emails.length) p.avisos.push('sin email');
	p.sheet = s;
	personas.push(p); porKey.set(p.key, p);
	informe.soloSheet.push(p);
}

// ---------------------------------------------------------------- 3. etapa final (gana el Sheet; los conflictos se deciden)
for (const p of personas) {
	const s = p.sheet;
	if (p.soloSheet) { /* ya tiene la etapa del Sheet */ }
	else if (p.miembro) {
		if (s?.etapa === 'c2') p.stage = 'c2';
		else if (s?.etapa) { p.stage = s.etapa; informe.difEtapa.push({ p, notion: 'Miembro', sheet: s.etapaTexto }); }
		else p.stage = null; // establecida
	} else if (s?.etapa) {
		const fuera = p.pipeline_status !== 'active' || p.anciano;
		if (fuera) informe.conflictos.push({ p, texto: `Notion dice «${p.statusNotion}» (fuera del pipeline) y el Sheet lo tiene activo en «${s.etapaTexto}». Por ahora queda como dice Notion.` });
		else if (s.etapa !== p.stage) {
			informe.difEtapa.push({ p, notion: p.statusNotion, sheet: s.etapaTexto });
			const quedaEnAss = norm(p.statusNotion) === 'aplicante' && s.etapa === 'rec' && DEC.aplicantesRecruit === 'notion';
			if (!quedaEnAss) p.stage = s.etapa;
		}
	}
	const d = DEC.estado[p.key];
	if (d) { if ('stage' in d) p.stage = d.stage; if (d.pipeline_status) p.pipeline_status = d.pipeline_status; p.decidido = true; }
	if (p.pipeline_status !== 'active') p.stage = null;
	if (p.stage === 'ass') p.assessment_step = p.assessment_step ?? (p.formsCompletos ? 2 : 1); else p.assessment_step = null;
	if (DEC.excluir[p.key]) p.excluir = DEC.excluir[p.key];
	if (!p.region_id) p.excluir = p.excluir ?? 'sin país ni región: no se puede ubicar';

	// datos del Sheet que ganan
	if (s) {
		const pd = paisDe(s.pais);
		if (pd?.pais && p.country && pd.pais !== p.country) informe.difs.push({ p, campo: 'País', notion: p.country, sheet: pd.pais });
		if (pd?.pais) { p.country = pd.pais; p.region_id = pd.region; }
		const cs = ciudadDe(s.ciudad, p.country);
		if (cs.ciudad) {
			if (p.city && norm(cs.ciudad) !== norm(p.city)) informe.difs.push({ p, campo: 'Ciudad', notion: p.city, sheet: cs.ciudad });
			p.city = cs.ciudad; p.avisosCiudad = cs.avisos;
		}
		if (s.emails.length && !p.soloSheet && !s.emails.some((e) => p.emails.includes(e)))
			informe.difs.push({ p, campo: 'Email', notion: p.emails.join(' / ') || '(vacío)', sheet: s.emails.join(' / ') });
		if (s.emails.length) p.emails = [...new Set([...s.emails, ...p.emails])];
		if (!p.soloSheet && norm(s.nombre) !== norm(p.nombre)) informe.difs.push({ p, campo: 'Nombre', notion: p.nombre, sheet: s.nombre });
		if (DEC.nombres === 'sheet') p.nombre = s.nombre;
		if (s.iglesia && p.iglesiaNombre && norm(s.iglesia) !== norm(p.iglesiaNombre))
			informe.difs.push({ p, campo: 'Iglesia', notion: p.iglesiaNombre, sheet: s.iglesia });
		if (s.iglesia) p.iglesiaNombre = s.iglesia;
		if (s.envia && s.deA29.startsWith('yes')) p.sending_church = s.envia;
		if (s.deA29.startsWith('yes')) p.origin = 'Iglesia A29 que envía';
		if (s.lanzamiento) p.fl = s.lanzamiento;
		if (s.alta) p.historial.push({ fecha: s.alta, tipo: 'stage', texto: 'Entró al Pipeline Dashboard (Sheet).' });
		const f = fechaSheet(s.fechaEval);
		if (s.evaluado && f) { p.fechaEvalSheet = f; p.historial.push({ fecha: f, tipo: 'note', texto: `Evaluación presencial: ${s.fechaEval} (según el Sheet).` }); }
		else if (s.evaluado) p.notas.push('Según el Sheet ya fue evaluado (sin fecha).');
		else if (f) {
			p.notas.push(`Evaluación presencial prevista: ${s.fechaEval} (según el Sheet).`);
			if (f < HOY.slice(0, 8) + '01' && p.pipeline_status === 'active') p.avisos.push(`el Sheet tenía prevista su evaluación para ${s.fechaEval} y dice que todavía no fue evaluado`);
		}
		if (s.etapa === 'c1' && !s.evaluado) p.avisos.push('en el Sheet está en Cohort 1 pero dice que no fue evaluado');
		if (s.comentario) p.notas.push(`Comentario del Sheet: ${s.comentario}`);
		if (s.idioma && norm(s.idioma) !== 'spanish') p.notas.push(`Idioma principal (Sheet): ${s.idioma}.`);
	}
	if (p.envia && !p.sending_church) p.sending_church = p.envia;
	if (p.emails.length > 1) p.notas.push(`Otros emails: ${p.emails.slice(1).join(', ')}.`);
	const [fn, ln] = partirNombre(p.nombre); p.first_name = fn; p.last_name = ln;
}
const activas = personas.filter((p) => !p.excluir);
for (const p of personas.filter((x) => x.excluir)) informe.excluidas.push({ p, motivo: p.excluir });

// personas de Notion activas en el pipeline que no están en el Sheet
for (const p of activas) if (!p.soloSheet && !p.sheet && p.pipeline_status === 'active' && p.stage) informe.soloNotion.push(p);

// duplicados dentro de Notion (email, nombre o WhatsApp repetidos)
for (const [campo, f] of [['email', (p) => p.emails], ['nombre', (p) => [norm(p.nombre)]], ['WhatsApp', (p) => (p.whatsapp && digitos(p.whatsapp).length >= 7 ? [digitos(p.whatsapp)] : [])]]) {
	const g = new Map();
	for (const p of personas) for (const v of f(p)) g.set(v, [...(g.get(v) ?? []), p]);
	for (const [v, ps] of g) if (ps.length > 1) informe.duplicados.push({ tipo: campo, texto: `${campo} repetido (${campo === 'WhatsApp' ? '…' + v.slice(-4) : v}): ${ps.map((p) => `${p.nombre} (${p.statusNotion}, ${p.ref})`).join(' · ')}` });
}

// ---------------------------------------------------------------- 4. iglesias
const esMiembro = (p) => p.pipeline_status === 'active' && (p.stage === 'c2' || p.stage === null);
const alias = (n) => { for (const par of DEC.unir) if (par.includes(n)) return par[0]; return n; };
const claveIglesia = (nombre, pais) => `iglesia:${alias(nucleo(nombre))}|${norm(pais)}`;
for (const p of activas) if (DEC.envia[p.key]) { p.sending_church = DEC.envia[p.key]; p.iglesiaNombre = null; }
const iglesias = new Map();
for (const p of activas.filter(esMiembro)) {
	if (!p.iglesiaNombre) { p.avisos.push('miembro sin nombre de iglesia: no se crea la iglesia'); continue; }
	const k = claveIglesia(p.iglesiaNombre, p.country);
	if (!iglesias.has(k)) iglesias.set(k, { key: k, nombres: new Set(), pastores: [], otros: [], enProceso: [] });
	const ig = iglesias.get(k); ig.nombres.add(p.iglesiaNombre); ig.pastores.push(p); p.church = k;
}
// ex miembros y archivados de la misma iglesia quedan vinculados (historial); el pipeline la toma como «iglesia que envía»
informe.envia = [];
for (const p of activas.filter((x) => !esMiembro(x) && x.iglesiaNombre)) {
	const k = [p.iglesiaNombre, p.iglesiaNotion].filter(Boolean).map((x) => claveIglesia(x, p.country)).find((x) => iglesias.has(x));
	if (!k) continue;
	if (p.pipeline_status !== 'active') { iglesias.get(k).otros.push(p); iglesias.get(k).nombres.add(p.iglesiaNombre); p.church = k; }
	else if (DEC.propia.has(p.key)) { iglesias.get(k).enProceso.push(p); p.church = k; p.notas.push(`Se prepara como anciano para quedarse en ${p.iglesiaNombre}; no planta otra iglesia.`); }
	else { informe.envia.push({ p, iglesia: p.iglesiaNombre }); if (!p.sending_church) p.sending_church = p.iglesiaNombre; p.iglesiaNombre = null; }
}
for (const ig of iglesias.values()) {
	const ps = ig.pastores;
	const conSheet = ps.find((p) => p.sheet?.iglesia) ?? ps[0];
	// entre variantes del mismo nombre, la del Sheet; si no hay, la mejor escrita (mayúsculas y tildes)
	const cuidado = (s) => (s.match(/[A-ZÁÉÍÓÚÑ]|[áéíóúñ]/g) ?? []).length;
	ig.name = conSheet.sheet?.iglesia ? conSheet.iglesiaNombre : [...ig.nombres].sort((a, b) => cuidado(b) - cuidado(a))[0];
	ig.kind = ps.some((p) => p.stage === 'c2') ? 'plantation' : 'established';
	ig.mezcla = ps.some((p) => p.stage === 'c2') && ps.some((p) => p.stage === null && !p.anciano);
	ig.region_id = conSheet.region_id; ig.country = conSheet.country;
	ig.city = [conSheet, ...ps, ...ig.otros].find((p) => p.city && !p.avisosCiudad?.length)?.city ?? ps.find((p) => p.city)?.city ?? '';
	const conDir = [...ps, ...ig.otros].map((p) => p.dir).find((d) => d?.texto);
	ig.address_text = conDir?.texto ?? null; ig.dirIncompleta = conDir?.incompleta ?? false;
	ig.launch_date = ps.map((p) => p.fl).find(Boolean) ?? null;
	const fm = ps.map((p) => p.fm).filter(Boolean).sort()[0];
	ig.member_since = fm ? Number(fm.slice(0, 4)) : null;
	ig.phone = ps.map((p) => p.tel_iglesia).find(Boolean) ?? null;
	ig.website = ps.map((p) => p.website).find(Boolean) ?? null;
	ig.ciudadesDistintas = ps.some((a) => ps.some((b) => a.city && b.city && !mismaCiudad(a.city, b.city)));
}
// posibles misma iglesia con nombres distintos (mismo país)
informe.posibles = [];
const lista = [...iglesias.values()];
for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
	const a = lista[i], b = lista[j];
	if (norm(a.country) !== norm(b.country)) continue;
	const na = nucleo(a.name), nb = nucleo(b.name);
	if (!na || !nb) continue;
	const parecido = na === nb || (Math.min(na.length, nb.length) >= 5 && (na.includes(nb) || nb.includes(na))) || (Math.min(na.length, nb.length) > 8 && lev(na, nb) <= 2);
	if (parecido) informe.posibles.push({ a, b });
}
// pipeline: nombres de iglesia parecidos a una iglesia miembro (no exactos)
for (const p of activas.filter((x) => x.pipeline_status === 'active' && x.stage && x.stage !== 'c2' && x.iglesiaNombre && !x.church)) {
	const np = nucleo(p.iglesiaNombre);
	const ig = lista.find((g) => norm(g.country) === norm(p.country) && np.length > 4 && (nucleo(g.name) === np || lev(nucleo(g.name), np) <= 2));
	if (ig) informe.envia.push({ p, iglesia: p.iglesiaNombre, parecida: ig.name });
}

// ---------------------------------------------------------------- 5. evaluaciones presenciales
const ESTADO_EV = { planificado: 'planned', realizado: 'done', cancelado: 'cancelled' };
const evaluaciones = [];
const evSheetUsados = new Set();
for (const e of notionEventos.filas) {
	const pd = paisDe(e.pais) ?? paisDe(e.Ciudad);
	const anio = (e.ini ?? '').slice(0, 4) || (clean(e.Evento).match(/20\d\d/) ?? [])[0];
	const es = eventosSheet.find((x) => paisDe(x.lugar)?.pais === pd?.pais && x.fecha.slice(0, 4) === anio && (!e.ini || Math.abs(Number(x.fecha.slice(5, 7)) - Number(e.ini.slice(5, 7))) <= 1));
	if (es) evSheetUsados.add(es);
	const ev = { key: 'notion-evento:' + e.id, nombre: clean(e.Evento), avisos: [], country: pd?.pais, region_id: pd?.region, status: ESTADO_EV[norm(e.Estado)] ?? 'draft', candidatos: e.Candidatos ?? [] };
	ev.city = clean(e.Ciudad) || (es ? ciudadDe(es.lugar, pd?.pais).ciudad : '');
	if (!e.Ciudad && es) ev.avisos.push(`sin ciudad en Notion: uso la del Sheet («${ev.city}»)`);
	if (es && e.ini && es.fecha !== e.ini) ev.avisos.push(`fechas distintas: Notion ${e.ini}${e.fin ? ' a ' + e.fin : ''}, Sheet ${es.fecha}. Gana el Sheet`);
	ev.start_date = es?.fecha ?? e.ini ?? null;
	if (!e.ini && es) ev.avisos.push(`sin fechas en Notion: uso la del Sheet (${es.fecha})`);
	const dur = e.ini && e.fin ? diasEntre(e.ini, e.fin) : null;
	ev.end_date = ev.start_date ? sumarDias(ev.start_date, dur ?? 1) : null;
	if (ev.start_date && dur == null) ev.avisos.push('sin fecha de cierre: supongo 2 días');
	if (!ev.start_date) ev.avisos.push('sin fechas en ninguna fuente: no se puede cargar');
	if (ev.status === 'planned' && ev.end_date && ev.end_date < HOY) ev.avisos.push('figura «Planificado» pero la fecha ya pasó: ¿se marca como realizada?');
	if (!ev.candidatos.length) ev.avisos.push('sin candidatos vinculados en Notion');
	if (!clean(e.Evaluadores)) ev.avisos.push('sin evaluadores cargados');
	ev.omitida = DEC.evaluaciones[ev.key]?.omitir ?? null;
	if (DEC.evaluaciones[ev.key]?.start_date) { ev.start_date = DEC.evaluaciones[ev.key].start_date; ev.end_date = DEC.evaluaciones[ev.key].end_date ?? sumarDias(ev.start_date, 1); ev.avisos = ev.avisos.filter((a) => !/fecha|supongo/.test(a)); }
	if (DEC.evaluaciones[ev.key]?.status) { ev.status = DEC.evaluaciones[ev.key].status; ev.avisos = ev.avisos.filter((a) => !/Planificado/.test(a)); }
	evaluaciones.push(ev);
}
for (const es of eventosSheet.filter((x) => !evSheetUsados.has(x))) {
	const pd = paisDe(es.lugar);
	const ev = { key: `sheet-evento:${norm(pd?.pais ?? es.lugar)}|${es.fecha}`, nombre: `${es.lugar} (${es.fecha})`, avisos: ['no está en Notion: sale solo del Sheet', 'sin fecha de cierre: supongo 2 días'], country: pd?.pais, region_id: pd?.region, candidatos: [] };
	ev.city = ciudadDe(es.lugar, pd?.pais).ciudad; ev.start_date = es.fecha; ev.end_date = sumarDias(es.fecha, 1);
	ev.status = ev.end_date < HOY ? 'done' : 'planned';
	const d = DEC.evaluaciones[ev.key];
	ev.omitida = d?.omitir ?? null;
	if (d?.start_date) { ev.start_date = d.start_date; ev.end_date = d.end_date ?? sumarDias(d.start_date, 1); ev.avisos = ev.avisos.filter((a) => !/supongo/.test(a)); }
	if (d?.status) ev.status = d.status;
	evaluaciones.push(ev);
}
const evCargables = evaluaciones.filter((e) => e.start_date && e.region_id && !e.omitida);

// ---------------------------------------------------------------- 6. informe
const L = [];
const h = (t) => L.push('', `## ${t}`, '');
const li = (t) => L.push(`- ${t}`);
const cuenta = (arr, f) => arr.reduce((m, x) => { const k = f(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});

L.push(`# Ensayo de importación · ${HOY}`, '',
	'> Confidencial: datos reales de aplicantes y miembros. Este archivo no sale de esta computadora (no sube a GitHub).',
	'> Generado por `scripts/importar-reales.mjs`. No se cargó nada en la app.');
const parciales = [notionPersonas, notionEventos, sheet].filter((x) => x.parcial).map((x) => x.fuente);
if (parciales.length) L.push('', `> Copias parciales (faltan columnas que no cambian este informe; se leen completas antes de cargar): ${parciales.length} de 3.`);

h('Resumen');
const enPipeline = activas.filter((p) => p.pipeline_status === 'active' && p.stage);
li(`Notion: ${notionPersonas.filas.length} fichas · Sheet (pestaña Latam): ${filasSheet.length} filas · ${filasSheet.length - informe.soloSheet.length - informe.excluidas.filter((x) => x.p.soloSheet).length} coinciden con una ficha de Notion.`);
li(`Se importarían **${activas.length} personas**: ${enPipeline.length} en el pipeline, ${activas.filter((p) => p.pipeline_status === 'active' && !p.stage).length} pastores de iglesias establecidas o ancianos, ${activas.filter((p) => p.pipeline_status !== 'active').length} fuera del pipeline (ex miembros y archivados, para el archivo histórico).`);
li(`Pipeline por etapa: ${Object.entries(cuenta(enPipeline, (p) => p.stage)).sort(([a], [b]) => ['rec', 'ent', 'ass', 'c1', 'c2'].indexOf(a) - ['rec', 'ent', 'ass', 'c1', 'c2'].indexOf(b)).map(([k, n]) => `${ETAPA_NOMBRE[k]} ${n}`).join(' · ')}.`);
li(`Pipeline por región: ${Object.entries(cuenta(enPipeline, (p) => p.region_id)).map(([k, n]) => `${REGION_NOMBRE[k]} ${n}`).join(' · ')}.`);
li(`**${iglesias.size} iglesias miembro** (${lista.filter((g) => g.kind === 'plantation').length} plantaciones = Cohort 2, ${lista.filter((g) => g.kind === 'established').length} establecidas), ${lista.filter((g) => g.pastores.length > 1).length} con más de un pastor.`);
li(`${evCargables.length} evaluaciones presenciales cargables de ${evaluaciones.length}.`);
li(`${informe.excluidas.length} quedan afuera (ver «Fuera de la app»).`);

h('1. Lo que tenés que decidir');
L.push('Sin estas respuestas el script deja lo que dice Notion (o lo más prudente) y lo marca.', '');
let n = 0;
const recluta = informe.difEtapa.filter((d) => norm(d.notion) === 'aplicante' && d.p.stage === 'rec');
if (recluta.length && !DEC.aplicantesRecruit) li(`**${++n}.** ${recluta.length} personas que Notion tiene como «Aplicante» están en «Recruit» en el Sheet. Como gana el Sheet, quedan en **Reclutamiento** y no en Assessment › Aplicación inicial. ¿Está bien? (lista en la sección 5)`);
if (informe.difs.some((d) => d.campo === 'Nombre') && !DEC.nombresDecidido) li(`**${++n}.** Nombres de personas: propongo una excepción a «gana el Sheet» y usar el de Notion, que está completo y con tildes (el Sheet tiene errores como «Juan Palblo»). ¿De acuerdo? (lista en la sección 7)`);
for (const c of informe.conflictos.filter((x) => !DEC.estado[x.p.key])) li(`**${++n}.** ${c.p.nombre} (${c.p.ref}): ${c.texto}`);
for (const g of lista.filter((x) => x.mezcla)) li(`**${++n}.** ${g.name}: ${g.pastores.map((p) => `${p.nombre} (${p.stage === 'c2' ? 'Cohort 2' : 'establecida'})`).join(' y ')}. Una iglesia es plantación o establecida: la dejo como **plantación**. ¿Todos sus pastores pasan a Cohort 2?`);
for (const g of lista.filter((x) => x.ciudadesDistintas)) li(`**${++n}.** «${g.name}» aparece en ciudades distintas (${g.pastores.map((p) => `${p.nombre}: ${p.city}`).join(' · ')}). ¿Es una sola iglesia o son dos?`);
for (const { a, b } of informe.posibles) li(`**${++n}.** ¿Son la misma iglesia? «${a.name}» (${a.pastores.map((p) => p.nombre).join(', ')}) y «${b.name}» (${b.pastores.map((p) => p.nombre).join(', ')}), en ${a.country}. Hoy quedan separadas.`);
for (const p of informe.dosEnUna.filter((x) => !DEC.dosEnUna[x.key])) li(`**${++n}.** La ficha «${clean(p.notion.Name)}» (${p.ref}) tiene dos personas. ¿Las separo en dos fichas de la misma iglesia?`);
for (const x of informe.envia.filter((e) => !e.parecida)) li(`**${++n}.** ${x.p.nombre} (${etiqueta(x.p)}) figura con la iglesia «${x.iglesia}», que ya es miembro. La tomo como **iglesia que lo envía**, no como su iglesia. ¿Correcto?`);
for (const x of informe.envia.filter((e) => e.parecida)) li(`**${++n}.** ${x.p.nombre} (${etiqueta(x.p)}) figura con «${x.iglesia}», parecida a la iglesia miembro «${x.parecida}». ¿Es su iglesia que envía?`);
const sinPais = activas.filter((p) => !p.country);
if (sinPais.length) li(`**${++n}.** Sin país ni ciudad (solo la región de Notion): ${sinPais.map((p) => `${p.nombre} (${p.statusNotion}, ${REGION_NOMBRE[p.region_id]})`).join(', ')}. ¿De dónde son, o los archivo?`);
for (const e of evaluaciones.filter((x) => !x.omitida && x.avisos.some((a) => /supongo|Planificado/.test(a)))) li(`**${++n}.** Evaluación «${e.nombre}»: ${e.avisos.filter((a) => /supongo|Planificado/.test(a)).join('; ')}. ¿Fechas y estado correctos?`);
if (!n) L.push('**No queda nada por decidir.** El informe está listo para tu visto bueno final.');
if (hayDecisiones) {
	const d = [];
	const cuantos = (o) => Object.keys(o).length;
	if (DEC.aplicantesRecruit) d.push(`los «Aplicante» que el Sheet tiene en Recruit van a ${DEC.aplicantesRecruit === 'sheet' ? 'Reclutamiento' : 'Assessment › paso 1'}`);
	if (DEC.nombresDecidido) d.push(`nombres de personas: los de ${DEC.nombres === 'sheet' ? 'el Sheet' : 'Notion'}`);
	if (cuantos(DEC.estado)) d.push(`${cuantos(DEC.estado)} personas con etapa o estado decidido a mano`);
	if (cuantos(DEC.excluir)) d.push(`${cuantos(DEC.excluir)} fichas que no se cargan`);
	if (DEC.propia.size) d.push(`${DEC.propia.size} se preparan como ancianos de su propia iglesia (quedan vinculados a ella)`);
	if (cuantos(DEC.envia)) d.push(`${cuantos(DEC.envia)} con iglesia que los envía`);
	if (cuantos(DEC.dosEnUna)) d.push(`${cuantos(DEC.dosEnUna)} ficha doble que se carga como una sola persona`);
	const omitidas = Object.values(DEC.evaluaciones).filter((x) => x.omitir).length;
	if (omitidas) d.push(`${omitidas} evaluación${omitidas > 1 ? 'es' : ''} que no se carga${omitidas > 1 ? 'n' : ''}`);
	if (cuantos(DEC.evaluaciones) - omitidas) d.push(`${cuantos(DEC.evaluaciones) - omitidas} evaluaciones con fechas confirmadas`);
	L.push('', `Ya aplicadas (decisiones.local.json): ${d.join('; ')}.`);
}
for (const p of informe.excluidas.filter((x) => /Brasil|Brazil|vac/.test(x.motivo) === false && /sin país/.test(x.motivo))) li(`**${++n}.** ${p.p.nombre} (${p.p.ref}): ${p.motivo}. ¿De qué país es, o queda afuera?`);

h('2. Personas duplicadas');
if (!informe.duplicados.length) L.push('No encontré la misma persona dos veces en Notion ni en el Sheet (mismo email, nombre o WhatsApp).');
for (const d of informe.duplicados) li(d.texto);
if (informe.porNombre.length) {
	L.push('', `Se unieron por **nombre** (el email no coincide o falta), conviene confirmar: ${informe.porNombre.map(({ p, s }) => `${s.nombre} → ${p.nombre}`).join(' · ')}.`);
}

h('3. Iglesias con varios pastores (se unen en una)');
const varias = lista.filter((g) => g.pastores.length + g.otros.length + g.enProceso.length > 1);
if (!varias.length) L.push('Ninguna.');
for (const g of varias) li(`**${g.name}** (${g.city || 'sin ciudad'}, ${g.country}, ${g.kind === 'plantation' ? 'plantación' : 'establecida'}): ${g.pastores.map((p) => `${p.nombre} (${p.anciano ? 'anciano' : p.stage === 'c2' ? 'Cohort 2' : 'pastor'})`).join(', ')}${g.otros.length ? `; además, en el historial: ${g.otros.map((p) => `${p.nombre} (${ESTADO_NOMBRE[p.pipeline_status]})`).join(', ')}` : ''}${g.enProceso.length ? `; se preparan como ancianos: ${g.enProceso.map((p) => `${p.nombre} (${ETAPA_NOMBRE[p.stage]})`).join(', ')}` : ''}${g.nombres.size > 1 ? `. En Notion figura como: ${[...g.nombres].map((x) => `«${x}»`).join(', ')}` : ''}.`);

h('4. Direcciones sin ubicar');
const conDir = lista.filter((g) => g.address_text);
L.push(`Ninguna dirección de Notion tiene coordenadas, así que **todas las iglesias quedan «sin ubicar en el mapa»** hasta que alguien elija la dirección en el buscador (sección 5 de PRODUCT.md).`, '');
li(`Iglesias miembro con dirección escrita: ${conDir.length} de ${lista.length}. Sin dirección: ${lista.length - conDir.length}.`);
li(`Por región (con dirección / total): ${Object.keys(REGION_NOMBRE).map((r) => `${REGION_NOMBRE[r]} ${conDir.filter((g) => g.region_id === r).length}/${lista.filter((g) => g.region_id === r).length}`).join(' · ')}.`);
const incompletas = conDir.filter((g) => g.dirIncompleta);
if (incompletas.length) li(`Direcciones incompletas (solo ciudad o barrio, sin número): ${incompletas.map((g) => `${g.name} («${g.address_text}»)`).join(' · ')}.`);
const descartadas = personas.filter((p) => p.dir?.descartada);
if (descartadas.length) li(`Textos que no son direcciones y no se cargan: ${Object.entries(cuenta(descartadas, (p) => /^https?:/i.test(p.dir.descartada) ? 'un link a una web (pasa a «sitio web»)' : `«${p.dir.descartada}»`)).map(([k, v]) => `${k} ×${v}`).join(' · ')}.`);
const dirPipeline = activas.filter((p) => !p.church && p.dir?.texto);
if (dirPipeline.length) li(`${dirPipeline.length} personas del pipeline tienen dirección de iglesia, pero todavía no son iglesia miembro: la dirección se guarda en sus notas y se ubica cuando su iglesia entre a la red.`);

h('5. Status viejos de Notion → etapas nuevas');
L.push('| Status en Notion | Fichas | Cómo quedan |', '|---|---|---|');
const todasNotion = [...new Set([...personas, ...informe.excluidas.map((x) => x.p)])].filter((p) => !p.soloSheet);
const porStatus = cuenta(todasNotion, (p) => p.statusNotion);
for (const [s, k] of Object.entries(porStatus).sort((a, b) => b[1] - a[1])) {
	const ps = todasNotion.filter((p) => p.statusNotion === s);
	const destinos = cuenta(ps, (p) => p.excluir || informe.excluidas.some((x) => x.p === p) ? 'fuera de la app' : etiqueta(p));
	L.push(`| ${s} | ${k} | ${Object.entries(destinos).map(([d, c]) => `${d} (${c})`).join(' · ')} |`);
}
L.push('', '- «Miembro» pasa a **Cohort 2** si el Sheet lo tiene en Cohort 2; si no está en el Sheet, a **Miembros activos › Establecida**.',
	'- «Aplicante» queda en Assessment › paso 2 si tiene aprobados A29 Values, Usted y Acts 29, Antecedentes y Plantación o Iglesia Existente; si no, en el paso 1.',
	`- No hay ninguna ficha en «Por evaluar».`);
if (informe.difEtapa.length) {
	L.push('', `**La etapa del Sheet no coincide con el Status de Notion en ${informe.difEtapa.length} personas.** Gana el Sheet:`, '');
	const g = cuenta(informe.difEtapa, (d) => `Notion «${d.notion}» → Sheet «${d.sheet}»`);
	for (const [k, c] of Object.entries(g).sort((a, b) => b[1] - a[1])) li(`${k}: ${c} (${informe.difEtapa.filter((d) => `Notion «${d.notion}» → Sheet «${d.sheet}»` === k).map((d) => d.p.nombre).join(', ')})`);
}

h('6. Fuera de la app');
if (!informe.excluidas.length) L.push('Ninguna.');
for (const x of informe.excluidas) li(`${x.p.nombre} (${x.p.ref}, ${x.p.statusNotion}): ${x.motivo}.`);
L.push('', 'No hay fichas con País Canadá ni Brasil en esta base.');

h('7. Diferencias entre el Sheet y Notion (gana el Sheet)');
L.push(`**Personas que están solo en el Sheet (${informe.soloSheet.length})**: se crean con los datos del Sheet. Habría que agregarlas a Notion.`, '');
for (const [et, ps] of Object.entries(Object.groupBy(informe.soloSheet, (p) => p.stage))) li(`${ETAPA_NOMBRE[et] ?? et}: ${ps.map((p) => `${p.nombre} (${p.country ?? '¿país?'})`).join(', ')}`);
L.push('', `**Personas activas en el pipeline que están solo en Notion (${informe.soloNotion.length})**: se importan igual, pero faltan en el Sheet oficial.`, '');
for (const [et, ps] of Object.entries(Object.groupBy(informe.soloNotion, (p) => p.stage))) li(`${ETAPA_NOMBRE[et]}: ${ps.map((p) => p.nombre).join(', ')}`);
for (const campo of ['Email', 'País', 'Ciudad', 'Iglesia', 'Nombre']) {
	const ds = informe.difs.filter((d) => d.campo === campo);
	if (!ds.length) continue;
	L.push('', `**${campo} distinto (${ds.length})**${campo === 'Nombre' ? (DEC.nombres === 'sheet' ? ': uso el del Sheet.' : ': **excepción propuesta: uso el de Notion**, que suele estar completo y con tildes. El Sheet tiene errores de tipeo.') : ': uso el del Sheet.'}`, '');
	for (const d of ds) li(`${d.p.nombre}: Notion «${d.notion}» · Sheet «${d.sheet}»`);
}

h('8. Datos a limpiar (no frenan la carga)');
const vencidas = activas.filter((p) => p.due_date && p.due_date < HOY && p.pipeline_status === 'active');
if (vencidas.length) li(`**${vencidas.length} próximas acciones ya vencidas** al ${HOY}: aparecerán en rojo el primer día. ${Object.entries(cuenta(vencidas, (p) => p.due_date)).map(([f, c]) => `${f}: ${c}`).join(' · ')}.`);
const sinFecha = activas.filter((p) => p.pipeline_status === 'active' && p.stage && !p.due_date);
li(`${sinFecha.length} personas del pipeline no tienen fecha de próxima acción (la app las pide siempre).`);
const ciudadesRaras = activas.filter((p) => p.avisosCiudad?.length);
if (ciudadesRaras.length) li(`Ciudades a revisar: ${ciudadesRaras.map((p) => `${p.nombre} («${p.city || '—'}»: ${p.avisosCiudad.join(', ')})`).join(' · ')}.`);
const GRUPOS = [
	[/prevista su evaluación/, 'Según el Sheet, su evaluación presencial ya tendría que haber sido y figura «no evaluado»', (p, a) => `${p.nombre} (${a.match(/para (\S+)/)[1]})`],
	[/no es un nombre de iglesia/, 'En «Nombre Iglesia» hay una nota y no un nombre (se ignora)', (p, a) => `${p.nombre} («${a.match(/«(.+?)»/)[1]}»)`],
	[/nombre con símbolos/, 'Nombres con símbolos o saltos de línea (se limpian solos)', (p) => p.nombre],
	[/tiene \d emails/, 'Tienen dos emails (uso el primero y guardo el otro en notas)', (p) => p.nombre],
	[/sin País en Notion/, 'Sin País en Notion (lo deduje por la ciudad)', (p) => p.nombre],
	[/^sin email$/, 'Sin email (están solo en el Sheet)', (p) => p.nombre]
];
const avisos = activas.flatMap((p) => p.avisos.map((a) => ({ p, a })));
for (const [re, titulo, f] of GRUPOS) { const xs = avisos.filter((x) => re.test(x.a)); if (xs.length) li(`${titulo} (${xs.length}): ${xs.map((x) => f(x.p, x.a)).join(' · ')}.`); }
for (const x of avisos.filter((x) => !GRUPOS.some(([re]) => re.test(x.a)))) li(`${x.p.nombre}: ${x.a}.`);
li('Los nombres se separan solos en nombre y apellido (primera palabra, o primeras dos si hay cuatro o más). Se corrigen en la app.');

h('9. Evaluaciones presenciales');
for (const e of evaluaciones) if (e.omitida) li(`**${e.nombre}** → no se carga: ${e.omitida}.`); else li(`**${e.nombre}** → ${e.start_date ? `${e.city || '¿ciudad?'}, ${e.start_date} a ${e.end_date}` : 'sin fechas'}, ${{ planned: 'planificada', done: 'realizada', cancelled: 'cancelada', draft: 'borrador' }[e.status]}. ${e.avisos.join('; ')}.`);
L.push('', '- En PRODUCT.md figuran también Ibagué, Heredia y Monterrey (2025), que no están en la base de Notion ni en el Sheet: no se cargan hasta tener sus fechas.',
	'- Ninguna ficha tiene la relación «Evaluación presencial» completa, así que no se sabe quién fue a cada una. Las fechas de evaluación del Sheet («Date of assessment») quedan en el historial de cada persona.');
const evalPorMes = activas.filter((p) => p.fechaEvalSheet && p.fechaEvalSheet >= '2025-01-01');
if (evalPorMes.length) li(`Evaluados en 2025 y 2026 según el Sheet (sirve para saber quién fue a cada evaluación): ${evalPorMes.sort((a, b) => a.fechaEvalSheet.localeCompare(b.fechaEvalSheet)).map((p) => `${p.nombre} (${p.sheet.fechaEval})`).join(', ')}.`);

writeFileSync(new URL('ensayo.local.md', DIR), L.join('\n') + '\n');

// ---------------------------------------------------------------- 7. SQL de carga
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const j = (o) => `${q(JSON.stringify(o))}::jsonb`;
const S = [];
S.push(`-- carga.local.sql · generado por scripts/importar-reales.mjs el ${HOY}`,
	'-- CONFIDENCIAL. NO CORRER sin el visto bueno de Facundo sobre ensayo.local.md.',
	'-- Antes: aplicar la migración 20261127120000_importacion.sql y correr supabase/seed/borrar-ejemplo.sql.',
	'-- Se puede volver a correr: usa private.import_map para no duplicar (actualiza lo ya cargado).',
	'begin;', '');
S.push(`create or replace function pg_temp.fila(k text) returns bigint language sql stable as $$ select fila from private.import_map where clave = k $$;

create or replace function pg_temp.marcar(k text, t text, v bigint) returns bigint language sql as $$
  insert into private.import_map (clave, tabla, fila) values (k, t, v)
  on conflict (clave) do update set fila = excluded.fila, actualizado = now()
  returning fila $$;

create or replace function pg_temp.iglesia(k text, d jsonb) returns bigint language plpgsql as $$
declare v bigint := pg_temp.fila(k);
begin
  if v is not null and not exists (select 1 from public.churches where id = v) then v := null; end if;
  if v is null then
    insert into public.churches (name, kind, region_id, country, city, address_text, member_since, launch_date, phone, website)
    values (d->>'name', (d->>'kind')::public.church_kind, d->>'region_id', d->>'country', d->>'city', d->>'address_text',
            (d->>'member_since')::smallint, (d->>'launch_date')::date, d->>'phone', d->>'website')
    returning id into v;
  else
    update public.churches set name = d->>'name', kind = (d->>'kind')::public.church_kind, region_id = d->>'region_id',
      country = d->>'country', city = d->>'city',
      address_text = case when address_lat is null then d->>'address_text' else address_text end,
      member_since = (d->>'member_since')::smallint, launch_date = (d->>'launch_date')::date,
      phone = coalesce(d->>'phone', phone), website = coalesce(d->>'website', website)
    where id = v;
  end if;
  return pg_temp.marcar(k, 'churches', v);
end $$;

create or replace function pg_temp.persona(k text, d jsonb) returns bigint language plpgsql as $$
declare
  v bigint := pg_temp.fila(k);
  r public.people;
begin
  if v is not null and not exists (select 1 from public.people where id = v) then v := null; end if;
  r := jsonb_populate_record(null::public.people, d);
  r.church_id := pg_temp.fila(d->>'iglesia');
  if v is null then
    insert into public.people (first_name, last_name, region_id, country, city, church_id, church_name, stage, assessment_step,
      pipeline_status, next_action, action_owner, due_date, origin, mentor_name, sending_church, birth_date, email, whatsapp,
      personal_address, social, spouse_name, spouse_email, spouse_phone)
    values (r.first_name, r.last_name, r.region_id, r.country, r.city, r.church_id, r.church_name, r.stage, r.assessment_step,
      r.pipeline_status, r.next_action, r.action_owner, r.due_date, r.origin, r.mentor_name, r.sending_church, r.birth_date, r.email,
      r.whatsapp, r.personal_address, coalesce(r.social, '{}'), r.spouse_name, r.spouse_email, r.spouse_phone)
    returning id into v;
  else
    update public.people p set first_name = r.first_name, last_name = r.last_name, region_id = r.region_id, country = r.country,
      city = r.city, church_id = r.church_id, church_name = r.church_name, stage = r.stage, assessment_step = r.assessment_step,
      pipeline_status = r.pipeline_status, next_action = r.next_action, action_owner = r.action_owner, due_date = r.due_date,
      origin = r.origin, mentor_name = r.mentor_name, sending_church = r.sending_church,
      birth_date = coalesce(r.birth_date, p.birth_date), email = r.email, whatsapp = coalesce(r.whatsapp, p.whatsapp),
      personal_address = coalesce(r.personal_address, p.personal_address), social = coalesce(r.social, p.social),
      spouse_name = coalesce(r.spouse_name, p.spouse_name), spouse_email = coalesce(r.spouse_email, p.spouse_email),
      spouse_phone = coalesce(r.spouse_phone, p.spouse_phone)
    where p.id = v;
  end if;
  return pg_temp.marcar(k, 'people', v);
end $$;

create or replace function pg_temp.formularios(k text, d jsonb) returns void language sql as $$
  insert into public.person_forms (person_id, form, status)
  select pg_temp.fila(k), f.key, f.value::public.form_status from jsonb_each_text(d) f
  on conflict (person_id, form) do update set status = excluded.status $$;

create or replace function pg_temp.nota(k text, t text) returns void language sql as $$
  insert into public.person_private (person_id, internal_notes) values (pg_temp.fila(k), t)
  on conflict (person_id) do update set internal_notes = excluded.internal_notes $$;

create or replace function pg_temp.historial(k text, f date, tipo text, t text) returns void language sql as $$
  insert into public.person_events (person_id, occurred_on, kind, summary)
  select pg_temp.fila(k), f, tipo, t
  where not exists (select 1 from public.person_events e where e.person_id = pg_temp.fila(k) and e.occurred_on = f and e.summary = t) $$;

create or replace function pg_temp.evaluacion(k text, d jsonb) returns bigint language plpgsql as $$
declare v bigint := pg_temp.fila(k);
begin
  if v is not null and not exists (select 1 from public.assessment_events where id = v) then v := null; end if;
  if v is null then
    insert into public.assessment_events (city, country, region_id, start_date, end_date, status, notes)
    values (d->>'city', d->>'country', d->>'region_id', (d->>'start_date')::date, (d->>'end_date')::date, (d->>'status')::public.event_status, d->>'notes')
    returning id into v;
  else
    update public.assessment_events set city = d->>'city', country = d->>'country', region_id = d->>'region_id',
      start_date = (d->>'start_date')::date, end_date = (d->>'end_date')::date, status = (d->>'status')::public.event_status
    where id = v;
  end if;
  return pg_temp.marcar(k, 'assessment_events', v);
end $$;

create or replace function pg_temp.aplicante(ke text, kp text) returns void language sql as $$
  insert into public.assessment_event_applicants (event_id, person_id)
  select pg_temp.fila(ke), pg_temp.fila(kp) where pg_temp.fila(kp) is not null
  on conflict do nothing $$;
`);
S.push('-- Iglesias miembro');
for (const g of lista) S.push(`select pg_temp.iglesia(${q(g.key)}, ${j({ name: g.name, kind: g.kind, region_id: g.region_id, country: g.country, city: g.city, address_text: g.address_text, member_since: g.member_since, launch_date: g.launch_date, phone: g.phone, website: g.website })});`);
S.push('', '-- Personas');
for (const p of activas) {
	const d = {
		first_name: p.first_name, last_name: p.last_name, region_id: p.region_id, country: p.country ?? '', city: p.city ?? '',
		iglesia: p.church ?? null, church_name: p.church ? null : p.iglesiaNombre ?? null, stage: p.stage, assessment_step: p.assessment_step,
		pipeline_status: p.pipeline_status, next_action: p.next_action ?? null, action_owner: p.action_owner ?? null, due_date: p.due_date ?? null,
		origin: p.origin ?? null, mentor_name: p.mentor_name ?? null, sending_church: p.sending_church ?? null, birth_date: p.birth_date ?? null,
		email: p.emails[0] ?? null, whatsapp: p.whatsapp ?? null, personal_address: p.personal_address ?? null,
		social: Object.keys(p.social ?? {}).length ? p.social : null, spouse_name: p.spouse_name ?? null, spouse_email: p.spouse_email ?? null, spouse_phone: p.spouse_phone ?? null
	};
	S.push(`select pg_temp.persona(${q(p.key)}, ${j(d)});`);
	const forms = { ...p.forms };
	if (p.stage === 'ass') for (const f of [...FORM_REQ, forms['Iglesia Existente'] ? 'Iglesia Existente' : 'Plantación']) forms[f] ??= 'pending';
	if (Object.keys(forms).length) S.push(`select pg_temp.formularios(${q(p.key)}, ${j(forms)});`);
	const notas = [...p.notas];
	if (!p.church && p.dir?.texto) notas.push(`Dirección de la iglesia (Notion, sin ubicar): ${p.dir.texto}.`);
	if (p.fl && !p.church) notas.push(`Lanzamiento ${p.fl <= HOY ? '' : 'previsto '}de la iglesia: ${p.fl}.`);
	if (notas.length) S.push(`select pg_temp.nota(${q(p.key)}, ${q('Importado de Notion y del Sheet el ' + HOY + '.\n' + notas.join('\n'))});`);
	for (const e of p.historial) S.push(`select pg_temp.historial(${q(p.key)}, ${q(e.fecha)}, ${q(e.tipo)}, ${q(e.texto)});`);
}
S.push('', '-- Evaluaciones presenciales');
for (const e of evCargables) {
	S.push(`select pg_temp.evaluacion(${q(e.key)}, ${j({ city: e.city, country: e.country, region_id: e.region_id, start_date: e.start_date, end_date: e.end_date, status: e.status, notes: e.avisos.length ? 'Importada: ' + e.avisos.join('; ') + '.' : null })});`);
	for (const c of e.candidatos) S.push(`select pg_temp.aplicante(${q(e.key)}, ${q('notion:' + String(c).slice(-32))});`);
}
S.push('', 'commit;', '');
writeFileSync(new URL('carga.local.sql', DIR), S.join('\n'));

console.log(`Ensayo listo (${HOY}): ${activas.length} personas, ${iglesias.size} iglesias, ${evCargables.length} evaluaciones, ${informe.excluidas.length} afuera.`);
console.log('  importar/ensayo.local.md  ← informe para Facundo');
console.log('  importar/carga.local.sql  ← NO correr sin su visto bueno');
