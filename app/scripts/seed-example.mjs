// Genera datos de EJEMPLO (inventados) para probar la app. Todo queda con is_example = true.
// Uso: node scripts/seed-example.mjs  →  supabase/seed/ejemplo.sql
// Para borrarlos más adelante: supabase/seed/borrar-ejemplo.sql
import { writeFileSync, mkdirSync } from 'node:fs';
import { REGIONS, FORMS } from '../src/lib/catalog.js';

const TODAY = new Date('2026-11-26T12:00:00Z');
let seed = 29;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const sample = (a, n) => { const c = [...a], o = []; while (o.length < n && c.length) o.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return o; };
const day = (n) => new Date(TODAY.getTime() + n * 864e5).toISOString().slice(0, 10);
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
const q = (v) => v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const arr = (a) => a?.length ? `array[${a.map(q).join(',')}]::text[]` : `'{}'::text[]`;
const json = (o) => `${q(JSON.stringify(o))}::jsonb`;

const FIRST = ['Andrés', 'Daniel', 'Mateo', 'Samuel', 'Jonatán', 'Esteban', 'Gabriel', 'Lucas', 'Tomás', 'Rubén', 'Ezequiel', 'Nicolás', 'Josué', 'Marcos', 'Felipe', 'Joel', 'Hernán', 'Ignacio', 'Rodrigo', 'Emanuel', 'Caleb', 'Isaac', 'Martín', 'Sergio', 'Elías', 'Benjamín'];
const WIVES = ['Ana', 'Lucía', 'Carolina', 'Sofía', 'Valeria', 'Paula', 'Daniela', 'Mariela', 'Raquel', 'Noemí', 'Elena', 'Julieta', 'Rebeca', 'Florencia', 'Abigail', 'Natalia'];
const LAST = ['Ramírez', 'Castillo', 'Herrera', 'Medina', 'Vargas', 'Rojas', 'Navarro', 'Paredes', 'Salazar', 'Fuentes', 'Aguilar', 'Cabrera', 'Molina', 'Ortega', 'Peña', 'Ríos', 'Sandoval', 'Vera', 'Acosta', 'Benítez', 'Cordero', 'Duarte', 'Escobar', 'Ferreyra', 'Montoya', 'Quiroga'];
const CHURCH = ['Iglesia Gracia', 'Comunidad Redención', 'Iglesia Sola Fe', 'Iglesia El Camino', 'Iglesia Nueva Esperanza', 'Iglesia Cristo Rey', 'Comunidad Emanuel', 'Iglesia La Roca', 'Iglesia Evangelio Vivo', 'Iglesia Ciudad de Dios', 'Iglesia Pan de Vida', 'Comunidad Gracia y Verdad', 'Iglesia Puerta Abierta', 'Iglesia Semilla'];
const KIDS = ['Sara', 'Juan', 'Emma', 'Mateo', 'Lía', 'Tobías', 'Ana Paula', 'Benjamín', 'Clara', 'Simón', 'Martina', 'Elías'];
const SENDING = ['Iglesia Bautista Central (ejemplo)', 'Iglesia Gracia del Sur (ejemplo)', 'Comunidad Reforma (ejemplo)', 'Iglesia Esperanza Viva (ejemplo)'];
const HIGHLIGHTS = ['Describe con claridad su llamado y su iglesia que envía lo confirma.', 'Entiende bien el evangelio; la eclesiología está menos desarrollada.', 'Su esposa apoya la plantación y pide acompañamiento para ella.', 'El plan financiero hoy depende de una sola iglesia que apoya.', 'Tiene experiencia sostenida en predicación expositiva.', 'Ya reúne un equipo inicial de 6 a 8 personas.', 'Conoce bien su ciudad y tiene un plan de alcance concreto.', 'Sus respuestas en «Antecedentes» son breves; conviene pedir más detalle.'];
const STRENGTHS = ['Llamado claro y confirmado por su iglesia', 'Predicación clara y centrada en Cristo', 'Matrimonio sólido y unido en la misión', 'Conocimiento profundo del contexto local', 'Capacidad de reunir y formar líderes', 'Humildad y disposición a ser enseñado'];
const GROWTH = ['Plan de sostenimiento financiero', 'Eclesiología y gobierno de ancianos', 'Ritmo de descanso y cuidado de la familia', 'Delegación y formación de equipo', 'Estrategia de evangelismo más concreta'];
const Q_CALL = ['¿Cómo están tú y tu esposa con los tiempos del proceso?', '¿Qué avances hubo con el equipo inicial desde la última conversación?', '¿Qué apoyo concreto necesitas de la red en este momento?', '¿Cómo ves el sostenimiento financiero del primer año?'];
const Q_FORMS = ['En «Antecedentes» mencionas una transición de iglesia: ¿puedes contar más?', '¿Cómo entiendes el rol de los ancianos en una iglesia nueva?', '¿Qué fuentes de sostenimiento tienes confirmadas por escrito?', '¿Cómo participa tu esposa en la visión de la plantación?'];
const Q_EVAL = ['Cuéntanos de un conflicto en el ministerio que te costó y qué aprendiste.', '¿Cómo cuidas tu vida devocional en temporadas de mucha carga?', 'Si en dos años la plantación no crece como esperas, ¿qué harías?', '¿Qué hará distinta tu iglesia de las que ya hay en tu ciudad?'];
const MENTORS = ['Pr. Rafael Ibarra', 'Pr. Mauricio Lenz', 'Pr. Óscar Villalba', 'Pr. Tomás Grün', 'Pr. Diego Saravia'];
const ORIGINS = ['Conferencia A29', 'Iglesia A29 que envía', 'Sitio web', 'Redes sociales', 'Recomendación de un pastor'];
const PROGRAMS = ['Pasantía', 'Residencia', 'Escuela de plantadores', 'Entrenamiento en su iglesia local', 'Seminario'];
const ACTIONS = {
	rec: [['Primera conversación por Zoom', 'coordinator'], ['Enviar información de la red', 'coordinator'], ['Conectar con un pastor A29 de su ciudad', 'coordinator']],
	ent: [['Revisar avance de la Residencia', 'mentor'], ['Confirmar inscripción a la Pasantía', 'planter'], ['Conversar sobre aplicar al Assessment', 'coordinator']],
	ass1: [['Completar la aplicación inicial', 'planter']],
	ass2: [['Terminar formulario «Plantación»', 'planter'], ['Revisar formulario «Antecedentes»', 'coordinator'], ['Llamada de seguimiento', 'coordinator']],
	ass3: [['Asignar a una evaluación presencial', 'coordinator'], ['Enviar invitación 2 meses antes', 'coordinator']],
	c1: [['Reunión con su mentor sobre condiciones', 'mentor'], ['Enviar avance de condiciones', 'planter'], ['Confirmar fecha del primer servicio', 'planter']],
	c2: [['Revisar plan de autofinanciamiento', 'mentor'], ['Conversar sobre ancianos provisionales', 'coordinator'], ['Preparar informe anual de la iglesia', 'planter']]
};
const COHORTS = { mex: 'Cohort Norte', car: 'Cohort Antillas', cam: 'Cohort Istmo', atl: 'Cohort Caribe Sur', and: 'Cohort Andes', cs: 'Cohort Río de la Plata' };
const WEIGHTS = { mex: 14, car: 8, cam: 12, atl: 13, and: 9, cs: 11 };
const STAGE_W = [['rec', 0.17], ['ent', 0.17], ['ass', 0.3], ['c1', 0.21], ['c2', 0.15]];
const pickStage = () => { const r = rnd(); let a = 0; for (const [s, w] of STAGE_W) { a += w; if (r < a) return s; } return 'c2'; };
const BARRIOS = ['Centro', 'Barrio Norte', 'Barrio Sur', 'La Floresta', 'San Miguel', 'Las Flores', 'El Prado', 'Los Pinos'];

const sql = [];
sql.push('-- DATOS DE EJEMPLO · inventados · generados por scripts/seed-example.mjs', 'begin;');

// ---------- Cohorts ----------
const cohortId = {};
REGIONS.forEach((r, i) => { cohortId[r.id] = 9001 + i; });
sql.push(`insert into public.cohorts (id, name, region_id, year, mentor_name, is_example) overriding system value values\n` +
	REGIONS.map((r) => `(${cohortId[r.id]}, ${q(COHORTS[r.id] + ' 2026')}, ${q(r.id)}, 2026, ${q(pick(MENTORS))}, true)`).join(',\n') + ';');

// ---------- Personas del pipeline ----------
const people = [];
let pid = 1001;
for (const r of REGIONS) {
	for (let i = 0; i < WEIGHTS[r.id]; i++) {
		const country = pick(Object.keys(r.cities));
		const city = pick(Object.keys(r.cities[country]));
		const stage = pickStage();
		const step = stage === 'ass' ? int(1, 3) : null;
		const [action, owner] = pick(ACTIONS[stage === 'ass' ? 'ass' + step : stage]);
		const first = pick(FIRST), last = sample(LAST, 2).join(' '), age = int(29, 47);
		const p = {
			id: pid++, first, last, region: r.id, country, city, stage, step, action, owner,
			due: day(int(-18, 30)), lastContact: day(-int(1, 40)), age, wife: pick(WIVES),
			origin: pick(ORIGINS), churchName: pick(CHURCH) + ' ' + city, mentor: pick(MENTORS),
			programs: stage === 'ent' ? [...new Set([pick(PROGRAMS), rnd() < 0.4 ? pick(PROGRAMS) : null].filter(Boolean))] : [],
			launch: stage === 'c1' ? day(int(30, 300)) : stage === 'c2' ? day(-int(200, 700)) : stage === 'ass' ? day(int(180, 480)) : null,
			flag: stage === 'ass' && rnd() < 0.3, sending: pick(SENDING),
			kids: Array.from({ length: int(0, 4) }, () => ({ name: pick(KIDS), age: int(1, 17) })).sort((a, b) => b.age - a.age),
			birth: `${2026 - age}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`
		};
		p.forms = FORMS.slice(0, 4).map((f, j) => ({ f, s: stage === 'rec' || stage === 'ent' ? 'pending' : stage === 'ass' ? (step === 1 ? 'pending' : step === 3 ? 'approved' : j < int(1, 3) ? 'approved' : pick(['following', 'pending'])) : 'approved' }));
		p.hasForms = p.forms.some((f) => f.s === 'approved');
		p.highlights = sample(HIGHLIGHTS, 3); p.strengths = sample(STRENGTHS, 3); p.growth = sample(GROWTH, 2);
		p.qs = { call: sample(Q_CALL, 3), forms: sample(Q_FORMS, 3), eval: sample(Q_EVAL, 3) };
		p.years = int(3, 15);
		people.push(p);
	}
}
// Dos personas plantan la misma iglesia en Cohort 2 (en el pipeline son 2; en la red, 1 iglesia)
{
	const c2 = people.filter((p) => p.stage === 'c2');
	const a = c2[0], b = c2.find((x) => x !== a && x.region === a.region);
	if (a && b) Object.assign(b, { country: a.country, city: a.city, churchName: a.churchName, launch: a.launch });
}

// ---------- Iglesias ----------
const churches = [];
let cid = 5001;
const CH_W = { mex: 9, car: 5, cam: 7, atl: 8, and: 5, cs: 8 };
const jitter = () => (rnd() - 0.5) * 0.08;
for (const r of REGIONS) {
	for (let i = 0; i < CH_W[r.id]; i++) {
		const country = pick(Object.keys(r.cities)); const city = pick(Object.keys(r.cities[country]));
		const [lon, lat] = r.cities[country][city];
		const hasAddr = rnd() < 0.8;
		const located = hasAddr && churches.length % 5 !== 2;
		churches.push({
			id: cid++, name: pick(CHURCH) + ' ' + city, kind: 'established', region: r.id, country, city, since: int(2009, 2022), launch: null,
			addr: hasAddr ? `Calle de ejemplo ${int(100, 2400)}, ${pick(BARRIOS)}, ${city}` : null,
			lat: located ? lat + jitter() : null, lng: located ? lon + jitter() : null
		});
	}
}
// Pastores de las iglesias establecidas (una de cada cuatro tiene dos pastores)
const pastors = [];
churches.forEach((c, i) => {
	const n = i % 4 === 1 ? 2 : 1;
	for (let k = 0; k < n; k++) pastors.push({ id: pid++, first: k ? FIRST[(i * 7 + 3) % FIRST.length] : pick(FIRST), last: k ? LAST[(i * 5 + 2) % LAST.length] + ' ' + pick(LAST) : sample(LAST, 2).join(' '), region: c.region, country: c.country, city: c.city, church: c.id, wife: pick(WIVES) });
});
// Plantaciones = las iglesias de las personas en Cohort 2 (una por iglesia, aunque la planten varios)
const plantByKey = new Map();
for (const p of people.filter((x) => x.stage === 'c2')) {
	const key = p.churchName + '|' + p.city;
	if (!plantByKey.has(key)) {
		const [lon, lat] = REGIONS.find((r) => r.id === p.region).cities[p.country][p.city];
		const hasAddr = rnd() < 0.85, located = hasAddr && plantByKey.size % 4 !== 3;
		const c = { id: cid++, name: p.churchName, kind: 'plantation', region: p.region, country: p.country, city: p.city, since: +p.launch.slice(0, 4), launch: p.launch,
			addr: hasAddr ? `Calle de ejemplo ${int(100, 2400)}, ${pick(BARRIOS)}, ${p.city}` : null, lat: located ? lat + jitter() : null, lng: located ? lon + jitter() : null };
		churches.push(c); plantByKey.set(key, c);
	}
	p.church = plantByKey.get(key).id;
}

sql.push(`insert into public.churches (id, name, kind, region_id, country, city, address_text, address_lat, address_lng, member_since, launch_date, website, social, is_example) overriding system value values\n` +
	churches.map((c) => `(${c.id}, ${q(c.name)}, ${q(c.kind)}, ${q(c.region)}, ${q(c.country)}, ${q(c.city)}, ${q(c.addr)}, ${c.lat ?? 'null'}, ${c.lng ?? 'null'}, ${c.since}, ${q(c.launch)}, ${q(slug(c.name).slice(0, 14) + '.ejemplo.org')}, ${json({ instagram: '@' + slug(c.name).slice(0, 18), facebook: 'página de ejemplo', youtube: 'canal de ejemplo' })}, true)`).join(',\n') + ';');

const email = (first, last) => `${slug(first)}.${slug(last.split(' ')[0])}@ejemplo.org`;
sql.push(`insert into public.people (id, first_name, last_name, region_id, country, city, church_id, church_name, stage, assessment_step, stage_since, next_action, action_owner, due_date, last_contact_on, origin, programs, assessment_type, recommendation, recommendation_conditions, mentor_name, cohort_id, sending_church, birth_date, email, whatsapp, social, spouse_name, spouse_email, spouse_phone, children, is_example) overriding system value values\n` +
	people.map((p) => `(${p.id}, ${q(p.first)}, ${q(p.last)}, ${q(p.region)}, ${q(p.country)}, ${q(p.city)}, ${p.church ?? 'null'}, ${q(p.churchName)}, ${q(p.stage)}, ${p.step ?? 'null'}, ${q(day(-int(20, 160)))}, ${q(p.action)}, ${q(p.owner)}, ${q(p.due)}, ${q(p.lastContact)}, ${q(p.origin)}, ${arr(p.programs)}, ${p.stage === 'ass' || p.stage === 'c1' || p.stage === 'c2' ? "'planter'" : 'null'}, ${p.stage === 'c1' || p.stage === 'c2' ? "'recommended_with_conditions'" : 'null'}, ${p.stage === 'c1' ? q('Plan de financiamiento a 2 años; lecturas teológicas asignadas; equipo de liderazgo inicial.') : 'null'}, ${p.stage === 'ent' || p.stage === 'c1' || p.stage === 'c2' ? q(p.mentor) : 'null'}, ${p.stage === 'c1' || p.stage === 'c2' ? cohortId[p.region] : 'null'}, ${q(p.sending)}, ${q(p.birth)}, ${q(email(p.first, p.last))}, '+000 0000 0000', ${json({ instagram: '@' + slug(p.first + p.last.split(' ')[0]), facebook: p.first + ' ' + p.last.split(' ')[0], linkedin: 'perfil' })}, ${q(p.wife)}, ${q(slug(p.wife) + '@ejemplo.org')}, '+000 0000 0000', ${json(p.kids)}, true)`).join(',\n') + ';');
sql.push(`insert into public.people (id, first_name, last_name, region_id, country, city, church_id, spouse_name, email, is_example) overriding system value values\n` +
	pastors.map((p) => `(${p.id}, ${q(p.first)}, ${q(p.last)}, ${q(p.region)}, ${q(p.country)}, ${q(p.city)}, ${p.church}, ${q(p.wife)}, ${q(email(p.first, p.last))}, true)`).join(',\n') + ';');

// Formularios
sql.push(`insert into public.person_forms (person_id, form, status) values\n` +
	people.flatMap((p) => p.forms.map((f) => `(${p.id}, ${q(f.f)}, ${q(f.s)})`)).join(',\n') + ';');

// «Solo equipo»
const ORIGIN_TXT = { 'Conferencia A29': 'a través de una conferencia de la red', 'Iglesia A29 que envía': 'por medio de su iglesia que envía, que es parte de la red', 'Sitio web': 'por el sitio web', 'Redes sociales': 'por las redes sociales', 'Recomendación de un pastor': 'por recomendación de un pastor' };
const bio = (p) => `${p.first} tiene ${p.age} años y sirve hace ${p.years} años en ${p.sending}. Está casado con ${p.wife}${p.kids.length ? ` y tienen ${p.kids.length === 1 ? 'un hijo' : p.kids.length + ' hijos'}` : ''}. Siente el llamado a plantar en ${p.city} y llegó a Acts 29 ${ORIGIN_TXT[p.origin]}.`;
sql.push(`insert into public.person_private (person_id, bio_summary, form_highlights, strengths, growth_areas, questions_call, questions_forms, questions_eval, red_flags, internal_notes, ai_prepared) values\n` +
	people.map((p) => `(${p.id}, ${q(bio(p))}, ${arr(p.hasForms ? p.highlights : [])}, ${arr(p.hasForms ? p.strengths : [])}, ${arr(p.hasForms ? p.growth : [])}, ${arr(p.qs.call)}, ${arr(p.qs.forms)}, ${arr(p.qs.eval)}, ${arr(p.flag ? ['Plan financiero con una sola fuente de apoyo (ejemplo)'] : [])}, ${p.flag ? q('Nota interna de ejemplo: conversar con su iglesia que envía sobre el sostenimiento.') : 'null'}, true)`).join(',\n') + ';');

// Historial
const STAGE_NAME = { rec: 'Reclutamiento', ent: 'Entrenamiento', ass: 'Assessment', c1: 'Condiciones · Cohort 1', c2: 'Cohort 2' };
const ev = [];
for (const p of people) {
	const lc = Math.round((new Date(p.lastContact) - TODAY) / 864e5);
	ev.push([p.id, day(lc), 'meeting', 'Reunión por Zoom con Facundo']);
	ev.push([p.id, day(lc - int(4, 12)), p.stage === 'ass' ? 'document' : 'message', p.stage === 'ass' ? 'Subió documento: carta de recomendación' : 'Mensaje enviado desde la app']);
	ev.push([p.id, day(lc - int(20, 40)), 'stage', `Pasó a ${STAGE_NAME[p.stage]}`]);
	ev.push([p.id, day(lc - int(60, 120)), 'email', 'Email «Solicitud inicial» enviado']);
	ev.push([p.id, day(lc - int(130, 200)), 'contact', `Primer contacto · origen: ${p.origin}`]);
}
sql.push(`insert into public.person_events (person_id, occurred_on, kind, summary) values\n` + ev.map((e) => `(${e.map(q).join(', ')})`).join(',\n') + ';');

// Evaluaciones presenciales
const ready = people.filter((p) => p.stage === 'ass' && p.step === 3);
sql.push(`insert into public.assessment_events (id, city, country, region_id, start_date, end_date, status, venue_type, venue_name, venue_address, is_example) overriding system value values
(7001, 'Lima', 'Perú', 'and', '2027-02-11', '2027-02-12', 'planned', 'church', 'Iglesia anfitriona de ejemplo', 'Miraflores, Lima', true),
(7002, 'Bogotá', 'Colombia', 'atl', '2026-11-13', '2026-11-14', 'done', null, null, null, true),
(7003, 'Monterrey', 'México', 'mex', '2026-07-09', '2026-07-10', 'done', null, null, null, true),
(7004, 'Ciudad de Guatemala', 'Guatemala', 'cam', '2026-04-16', '2026-04-17', 'done', null, null, null, true),
(7005, 'Asunción', 'Paraguay', 'cs', '2026-02-19', '2026-02-20', 'done', null, null, null, true);`);
if (ready.length) sql.push(`insert into public.assessment_event_applicants (event_id, person_id) values ${ready.map((p) => `(7001, ${p.id})`).join(', ')};`);
const c1c2 = people.filter((p) => p.stage === 'c1').slice(0, 5);
if (c1c2.length) sql.push(`insert into public.assessment_event_applicants (event_id, person_id, recommendation) values ${c1c2.map((p) => `(7002, ${p.id}, 'recommended_with_conditions')`).join(', ')};`);
sql.push(`insert into public.assessment_event_evaluators (event_id, name, status) values (7001, 'Pr. Rafael Ibarra', 'confirmed'), (7001, 'Pr. Iván Ledesma', 'confirmed'), (7001, 'Pr. Gustavo Prieto', 'invited'), (7001, 'Pr. Diego Saravia', 'invited');`);

// Actividades (algunas, para el presupuesto)
sql.push(`insert into public.activities (id, name, type, region_id, country, city, venue_type, venue_name, start_date, end_date, attendees, description, assessment_event_id, is_example) overriding system value values
(8001, 'Retiro de pastores Cono Sur', 'retreat', 'cs', 'Uruguay', 'Montevideo', 'retreat_center', 'Centro de retiros de ejemplo', '2026-10-17', '2026-10-19', 34, 'Retiro anual de pastores y esposas (ejemplo).', null, true),
(8002, 'Acts en tu ciudad · Tegucigalpa', 'acts_en_tu_ciudad', 'cam', 'Honduras', 'Tegucigalpa', 'church', 'Iglesia anfitriona de ejemplo', '2026-04-25', null, 60, 'Taller de un día sobre plantación (ejemplo).', null, true),
(8003, 'Taller Simeon Trust · Montevideo', 'simeon_trust', 'cs', 'Uruguay', 'Montevideo', 'church', 'Iglesia anfitriona de ejemplo', '2026-04-10', '2026-04-11', 45, 'Taller de predicación expositiva (ejemplo).', null, true),
(8004, 'Evaluación presencial · Bogotá', 'other', 'atl', 'Colombia', 'Bogotá', 'church', 'Iglesia anfitriona de ejemplo', '2026-11-13', '2026-11-14', 14, 'Evaluación presencial (ejemplo).', 7002, true),
(8005, 'Encuentro de cohort Andes', 'cohort_meeting', 'and', 'Perú', 'Lima', 'rented', 'Local de ejemplo', '2026-09-05', null, 18, 'Encuentro del cohort (ejemplo).', null, true);`);

// Presupuesto 2026 y gastos
const BUDGET = { mex: 9000, car: 6000, cam: 8000, atl: 8500, and: 7000, cs: 8000 };
sql.push(`insert into public.budgets (year, region_id, amount_usd) values ${REGIONS.map((r) => `(2026, ${q(r.id)}, ${BUDGET[r.id]})`).join(', ')};`);
sql.push(`insert into public.expenses (region_id, activity_id, spent_on, category, amount_usd, detail, is_example) values
('cs', 8001, '2026-10-17', 'lodging', 1850, 'Alojamiento 2 noches (ejemplo)', true),
('cs', 8001, '2026-10-17', 'meals', 920, 'Comidas del retiro (ejemplo)', true),
('cs', 8003, '2026-04-10', 'honoraria', 600, 'Ofrenda a los maestros (ejemplo)', true),
('cam', 8002, '2026-04-25', 'venue', 250, 'Uso del salón (ejemplo)', true),
('cam', 8002, '2026-04-25', 'materials', 180, 'Impresión de materiales (ejemplo)', true),
('atl', 8004, '2026-11-13', 'travel', 1400, 'Pasajes de evaluadores (ejemplo)', true),
('and', 8005, '2026-09-05', 'venue', 300, 'Alquiler del local (ejemplo)', true);`);

// Las secuencias siguen después de los ids de ejemplo
for (const t of ['cohorts', 'churches', 'people', 'assessment_events', 'activities']) {
	sql.push(`select setval(pg_get_serial_sequence('public.${t}', 'id'), (select max(id) from public.${t}));`);
}
sql.push('commit;');

mkdirSync(new URL('../supabase/seed/', import.meta.url), { recursive: true });
writeFileSync(new URL('../supabase/seed/ejemplo.sql', import.meta.url), sql.join('\n\n') + '\n');
writeFileSync(new URL('../supabase/seed/borrar-ejemplo.sql', import.meta.url), `-- Borra todos los datos de ejemplo (antes de cargar los reales)
begin;
delete from public.expenses where is_example;
delete from public.activities where is_example;
delete from public.assessment_events where is_example;
delete from public.people where is_example;
delete from public.churches where is_example;
delete from public.cohorts where is_example;
delete from public.budgets where year = 2026 and updated_by is null;
-- Cuentas de prueba (@ejemplo.test): se borran antes de cargar datos reales
delete from auth.users where email like '%@ejemplo.test';
commit;
`);
console.log(`ejemplo.sql: ${people.length} personas en el pipeline, ${pastors.length} pastores, ${churches.length} iglesias (${plantByKey.size} plantaciones), ${ready.length} prontos para evaluación`);
