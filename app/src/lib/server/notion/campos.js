// Cómo se leen y escriben las propiedades de la base de Notion «Partners, Candidates &
// Aplicants» y cómo se comparan con la app. Las limpiezas son las de la importación.
import { clean, norm, emailsDe, nombreLimpio, paisDe, ciudadDe, partirNombre } from '../sheet/texto.js';
import { haciaApp as haciaAppSheet } from '../sheet/campos.js';

/** Nombre de cada propiedad en Notion. */
export const PROP = {
	nombre: 'Name', email: 'Email', pais: 'País', region: 'Region', ciudad: 'Ciudad', iglesia: 'Nombre Iglesia', status: 'Status',
	whatsapp: 'Whatsapp', nacimiento: 'Fecha nacimiento', dir_personal: 'Dirección personal', esposa: 'Esposa', tel_esposa: 'Tel esposa',
	redes: 'Redes', coach: 'Coach', proxima: 'Próxima acción', fecha_proxima: 'Fecha próxima acción',
	aprobados: 'Formularios aprobados', seguimiento: 'Formularios en seguimiento',
	// dato de la iglesia, no de la persona: va aparte (sync.js → fechasMiembro)
	miembro: 'Fecha miembro A29'
};
/** Datos extra: Notion manda; van y vienen. */
export const EXTRAS = /** @type {const} */ (['nombre', 'whatsapp', 'nacimiento', 'dir_personal', 'esposa', 'tel_esposa', 'redes', 'coach', 'proxima', 'fecha_proxima', 'formularios']);
/** Campos del Sheet y Status (los que la app lleva siempre a una página nueva). */
export const DE_LA_APP = /** @type {const} */ (['email', 'pais', 'region', 'ciudad', 'iglesia', 'status']);
/** De esos, los que también vuelven de Notion a la app (17 dic 2026): gana el lado que cambió; si cambiaron los dos, el más reciente. */
export const IDA_Y_VUELTA = /** @type {const} */ (['email', 'pais', 'ciudad', 'iglesia']);
/** Los que siguen yendo solo de la app a Notion: la región sale del país y el Status, de la etapa. */
export const SOLO_APP = /** @type {const} */ (['region', 'status']);
export const CAMPO_NOMBRE = {
	email: 'Email', pais: 'País', ciudad: 'Ciudad', iglesia: 'Iglesia',
	nombre: 'Nombre', whatsapp: 'WhatsApp', nacimiento: 'Fecha de nacimiento', dir_personal: 'Dirección personal', esposa: 'Esposa',
	tel_esposa: 'Teléfono de la esposa', redes: 'Redes', coach: 'Coach', proxima: 'Próxima acción', fecha_proxima: 'Fecha de la próxima acción',
	formularios: 'Formularios'
};

const REGION_NOTION = { mex: 'Mexico', cam: 'Centro América', car: 'Caribe', atl: 'Atlántico', and: 'Andino', cs: 'Cono Sur' };
const REGION_DE_NOTION = Object.fromEntries(Object.entries(REGION_NOTION).map(([k, v]) => [norm(v), k]));
/** Países que en Notion tienen otro nombre */
const PAIS_NOTION = { Belice: 'Belize' };
const FUERA = /canad|brasil|brazil|estados unidos|usa/i;
/** Status de Notion que, si alguien los pone a mano, la app pregunta. */
export const STATUS_PREGUNTA = ['Transición', 'Archivado', 'Ancianos'];

/** Status que corresponde en Notion según la app. @param {any} p */
export function statusApp(p) {
	if (p.pipeline_status === 'former_member') return 'Transición';
	if (p.pipeline_status !== 'active') return 'Archivado';
	if (p.dashboard === 'anciano') return 'Ancianos';
	return { rec: 'Prospecto', ent: 'Aplicante', ass: p.assessment_step === 3 ? 'Por evaluar' : 'Aplicante', c1: 'Candidato', c2: 'Miembro' }[/** @type {string} */ (p.stage)] ?? 'Miembro';
}

// ---------- Leer una página ----------
/** @param {any} v */
function texto(v) {
	if (!v) return '';
	switch (v.type) {
		case 'title': return (v.title ?? []).map((/** @type {any} */ t) => t.plain_text).join('');
		case 'rich_text': return (v.rich_text ?? []).map((/** @type {any} */ t) => t.plain_text).join('');
		case 'select': return v.select?.name ?? '';
		case 'date': return (v.date?.start ?? '').slice(0, 10);
		case 'phone_number': return v.phone_number ?? '';
		case 'url': return v.url ?? '';
		case 'email': return v.email ?? '';
		default: return '';
	}
}
/** @param {any} v @returns {string[]} */
const lista = (v) => (v?.type === 'multi_select' ? v.multi_select.map((/** @type {any} */ o) => o.name) : []);
/** Formularios como un texto comparable. @param {string[]} aprobados @param {string[]} seguimiento */
export const formsCanon = (aprobados, seguimiento) =>
	`aprobados: ${[...new Set(aprobados)].sort().join(', ') || '—'} · en seguimiento: ${[...new Set(seguimiento)].filter((f) => !aprobados.includes(f)).sort().join(', ') || '—'}`;
/** @param {string} canon */
export const formsDe = (canon) => {
	const m = canon.match(/^aprobados: (.*) · en seguimiento: (.*)$/);
	const l = (/** @type {string} */ s) => (s === '—' ? [] : s.split(', ').filter(Boolean));
	return m ? { approved: l(m[1]), following: l(m[2]) } : { approved: [], following: [] };
};

/**
 * @typedef {{ page_id: string, creada: string, editada: string, raw: Record<string, string>, emails: string[], region_id: string | null, fuera: boolean,
 *   canon: Record<string, string> }} PaginaNotion
 * @param {any} page objeto de la API de Notion
 * @returns {PaginaNotion}
 */
export function leerPagina(page) {
	const pr = page.properties ?? {};
	/** @type {Record<string, string>} */
	const raw = {};
	for (const [k, nombre] of Object.entries(PROP)) raw[k] = clean(texto(pr[nombre]));
	const p = paisDe(raw.pais);
	const pais = p && 'pais' in p ? p.pais : '';
	const emails = emailsDe(raw.email);
	return {
		page_id: String(page.id).replace(/-/g, ''),
		creada: page.created_time ?? '',
		raw, emails,
		region_id: p && 'region' in p ? p.region : REGION_DE_NOTION[norm(raw.region)] ?? null,
		fuera: (!!p && 'fuera' in p) || FUERA.test(raw.region),
		editada: page.last_edited_time ?? '',
		canon: {
			nombre: nombreLimpio(raw.nombre), whatsapp: raw.whatsapp, nacimiento: raw.nacimiento, dir_personal: raw.dir_personal,
			esposa: raw.esposa, tel_esposa: raw.tel_esposa, redes: raw.redes, coach: raw.coach, proxima: raw.proxima, fecha_proxima: raw.fecha_proxima,
			formularios: formsCanon(lista(pr[PROP.aprobados]), lista(pr[PROP.seguimiento])),
			email: emails[0] ?? '', pais, region: raw.region, ciudad: ciudadDe(raw.ciudad, pais), iglesia: raw.iglesia, status: raw.status
		}
	};
}

// ---------- La app en el mismo formato ----------
/** @param {any} p @returns {Record<string, string>} */
export function canonApp(p) {
	const forms = /** @type {Record<string, string>} */ (p.forms ?? {});
	return {
		nombre: `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim(), whatsapp: clean(p.whatsapp), nacimiento: p.birth_date ?? '',
		dir_personal: clean(p.personal_address), esposa: clean(p.spouse_name), tel_esposa: clean(p.spouse_phone),
		redes: Object.values(p.social ?? {}).filter(Boolean).map(String)[0] ?? '', coach: clean(p.mentor_name), proxima: clean(p.next_action),
		fecha_proxima: p.due_date ?? '',
		formularios: formsCanon(Object.keys(forms).filter((f) => forms[f] === 'approved'), Object.keys(forms).filter((f) => forms[f] === 'following')),
		email: (p.email ?? '').toLowerCase().trim(), pais: p.country ?? '', region: REGION_NOTION[/** @type {keyof typeof REGION_NOTION} */ (p.region_id)] ?? '',
		ciudad: p.city ?? '', iglesia: clean(p.church ?? p.church_name ?? ''), status: statusApp(p)
	};
}

/** ¿Dicen lo mismo Notion y la app? @param {string} campo @param {string} n valor en Notion @param {string} a valor en la app @param {any} [p] persona */
export function igual(campo, n, a, p) {
	if (campo === 'nombre' || campo === 'ciudad' || campo === 'iglesia' || campo === 'pais') return norm(n) === norm(a);
	if (campo === 'redes') return !n ? !a : Object.values(p?.social ?? {}).map(String).includes(n) || n === a;
	if (campo === 'email') return !a || n === a;
	return (n ?? '') === (a ?? '');
}

/**
 * Cambio para la app cuando Notion trae un dato nuevo.
 * En la iglesia de un pastor vinculado a una iglesia de la red se renombra la iglesia (vale para todos sus pastores).
 * @param {string} campo @param {string} v @param {any} p
 * @returns {{ patch: Record<string, any> } | { forms: { approved: string[], following: string[] } } | { iglesia: { id: number, name: string } } | null}
 */
export function haciaApp(campo, v, p) {
	switch (campo) {
		case 'email': case 'pais': case 'ciudad': case 'iglesia': {
			if (!v) return null; // un vacío en Notion no borra nada en la app
			if (campo === 'iglesia' && p.church_id) return { iglesia: { id: p.church_id, name: v } };
			const r = haciaAppSheet(/** @type {'email'|'pais'|'ciudad'|'iglesia'} */ (campo), v, p);
			return 'patch' in r ? { patch: r.patch } : null;
		}
		case 'nombre': { if (!v) return null; const [first_name, last_name] = partirNombre(v); return { patch: { first_name, last_name } }; }
		case 'whatsapp': return { patch: { whatsapp: v } };
		case 'nacimiento': return { patch: { birth_date: v } };
		case 'dir_personal': return { patch: { personal_address: v } };
		case 'esposa': return { patch: { spouse_name: /^solter[oa]$/i.test(v) ? '' : clean(v.replace(/\S+@\S+/g, '').replace(/[()/]/g, ' ')) } };
		case 'tel_esposa': return { patch: { spouse_phone: v } };
		case 'redes': {
			const social = { ...(p.social ?? {}) };
			if (!v) return { patch: { social: {} } };
			if (!Object.values(social).includes(v)) social[(v.match(/instagram|facebook|youtube|tiktok|linkedin/i)?.[0] ?? 'otra').toLowerCase()] = v;
			return { patch: { social } };
		}
		case 'coach': return { patch: { mentor_name: v } };
		case 'proxima': return { patch: v ? { next_action: v, action_owner: /^(esperar|sin pendientes)/i.test(v) ? 'planter' : 'coordinator' } : { next_action: '' } };
		case 'fecha_proxima': return { patch: { due_date: v } };
		case 'formularios': return { forms: formsDe(v) };
	}
	return null;
}

const rich = (/** @type {string} */ v) => ({ rich_text: v ? [{ text: { content: v.slice(0, 2000) } }] : [] });
/**
 * Propiedades de Notion para llevar el valor de la app. null = no se escribe (por ejemplo, vacío en un campo del Sheet).
 * @param {string} campo @param {string} v @param {{ emails?: string[], canon?: Record<string, string> }} [pagina]
 * @returns {Record<string, any> | null}
 */
export function haciaNotion(campo, v, pagina) {
	switch (campo) {
		case 'nombre': return v ? { [PROP.nombre]: { title: [{ text: { content: v } }] } } : null;
		case 'whatsapp': case 'dir_personal': case 'esposa': case 'coach': case 'proxima':
			return { [PROP[campo]]: rich(v) };
		case 'tel_esposa': return { [PROP.tel_esposa]: { phone_number: v || null } };
		case 'redes': return { [PROP.redes]: { url: v || null } };
		case 'nacimiento': case 'fecha_proxima': return { [PROP[campo]]: { date: v ? { start: v } : null } };
		case 'formularios': {
			const f = formsDe(v);
			return { [PROP.aprobados]: { multi_select: f.approved.map((name) => ({ name })) }, [PROP.seguimiento]: { multi_select: f.following.map((name) => ({ name })) } };
		}
		case 'email': {
			if (!v) return null;
			const otros = (pagina?.emails ?? []).filter((e) => e !== pagina?.canon?.email && e !== v);
			return { [PROP.email]: rich([v, ...otros].join(' / ')) };
		}
		case 'pais': return v ? { [PROP.pais]: { select: { name: PAIS_NOTION[/** @type {keyof typeof PAIS_NOTION} */ (v)] ?? v } } } : null;
		case 'region': case 'status': return v ? { [PROP[campo]]: { select: { name: v } } } : null;
		case 'ciudad': case 'iglesia': return v ? { [PROP[campo]]: rich(v) } : null;
	}
	return null;
}

/** Ficha nueva de la app a partir de una página de Notion (para crearla). @param {PaginaNotion} pg */
export function personaDesdeNotion(pg) {
	const c = pg.canon;
	const [first_name, last_name] = partirNombre(c.nombre);
	const st = norm(c.status);
	/** @type {Record<string, any>} */
	const persona = {
		first_name, last_name, region_id: pg.region_id, country: c.pais, city: c.ciudad, email: c.email, church_name: c.iglesia,
		stage: 'rec', assessment_step: null, pipeline_status: 'active', dashboard: 'todavia'
	};
	for (const campo of ['whatsapp', 'nacimiento', 'dir_personal', 'esposa', 'tel_esposa', 'redes', 'coach', 'proxima', 'fecha_proxima']) {
		const r = c[campo] ? haciaApp(campo, c[campo], {}) : null;
		if (r && 'patch' in r) Object.assign(persona, r.patch);
	}
	if (st === 'aplicante') { persona.stage = 'ass'; persona.assessment_step = 1; }
	else if (st === 'por evaluar') { persona.stage = 'ass'; persona.assessment_step = 3; }
	else if (st === 'candidato') persona.stage = 'c1';
	else if (st === 'miembro') persona.stage = 'c2';
	else if (st === 'ancianos') persona.dashboard = 'anciano';
	else if (st === 'transicion') persona.pipeline_status = 'former_member';
	else if (st === 'archivado') persona.pipeline_status = 'archived';
	return { persona, forms: formsDe(c.formularios) };
}
