// Corazón de la sincronización con Notion. No se conecta a nada: recibe las páginas de
// Notion, lo que dice la app y lo que decía cada uno la vez anterior, y decide.
//
//   · Datos extra (Notion manda): como el Sheet. Cambió un solo lado → se copia al otro;
//     cambiaron los dos → gana el más reciente (fecha de edición de la página contra la de la
//     ficha); si falta una fecha, conflicto. La primera vez que se comparan, las diferencias se
//     aceptan tal cual (la app los acaba de importar de Notion, ya limpios).
//   · Email, país, ciudad e iglesia (17 dic 2026): igual, van y vienen. Lo que cambia en Notion
//     llega a la app y, desde ahí, al Sheet. Si la iglesia es de la red, se renombra la iglesia
//     (todos sus pastores, en la app, en Notion y en el Sheet).
//   · Región y Status: la app los escribe en Notion si difieren (nunca vacíos).
//     Si alguien puso a mano en Notion «Transición», «Archivado» o «Ancianos», se pregunta.
//   · Páginas nuevas en Notion → fichas nuevas en la app («todavía no»). Fichas de la app
//     sin página → página nueva en Notion. Si el nombre solo se parece, se pregunta.
//   · Notion cambia una página por pedido: se escriben como mucho MAX_PAGINAS por corrida;
//     el resto queda para la siguiente sin perder nada.
import { EXTRAS, DE_LA_APP, IDA_Y_VUELTA, SOLO_APP, STATUS_PREGUNTA, CAMPO_NOMBRE, canonApp, igual, haciaApp, haciaNotion, personaDesdeNotion, formsCanon } from './campos.js';
import { norm, lev } from '../sheet/texto.js';

export const MAX_PAGINAS = 25;
/** Las páginas creadas antes de la importación que no están en la app se dejaron afuera a propósito: se preguntan, no se crean solas. */
export const CORTE_IMPORTACION = '2026-11-28';

/**
 * @typedef {import('./campos.js').PaginaNotion} PaginaNotion
 * @typedef {{ person_id: number, page_id: string, base_notion: Record<string, string>, base_app: Record<string, string>, linked_by: string }} VinculoN
 * @typedef {{ people: any[], links: VinculoN[], conflicts: { id: number, person_id: number, field: string }[], pending?: any[], ignored: string[] }} EstadoN
 * @typedef {{ page_id: string | null, person_id: number, properties: Record<string, any>, campos: string[] }} Escritura
 */

const tokens = (/** @type {string} */ s) => norm(s).split(' ').filter(Boolean);
/** @param {string} a @param {string} b */
function parecido(a, b) {
	const t = tokens(a), u = tokens(b);
	if (t.length < 2 || u.length < 2) return false;
	const primero = u[0] === t[0] || (Math.min(u[0].length, t[0].length) >= 4 && (u[0].startsWith(t[0]) || t[0].startsWith(u[0])));
	const ultimo = u.slice(1).some((w) => w === t[t.length - 1] || (w.length > 4 && lev(w, t[t.length - 1]) <= 2));
	return primero && ultimo;
}
const nombreDe = (/** @type {any} */ p) => `${p.first_name} ${p.last_name}`.trim();

/** ¿Es el mismo valor? Para comparar con la vez anterior (los textos, sin tildes ni mayúsculas). @param {string} campo @param {string | undefined} x @param {string | undefined} y */
const mismo = (campo, x, y) => (['nombre', 'pais', 'ciudad', 'iglesia'].includes(campo) ? norm(x ?? '') === norm(y ?? '') : (x ?? '') === (y ?? ''));
/** Qué lado se editó último: 'notion', 'app' o null si falta una de las fechas. @param {string | undefined} enNotion @param {string | undefined} enApp */
export function masReciente(enNotion, enApp) {
	const n = Date.parse(enNotion ?? ''), a = Date.parse(enApp ?? '');
	if (Number.isNaN(n) || Number.isNaN(a)) return null;
	return n > a ? 'notion' : 'app';
}
/** Última edición del dato en la app: la iglesia de la red tiene su propia fecha. @param {any} p @param {string} campo @returns {string} */
const editadaEnApp = (p, campo) => (campo === 'iglesia' && p.church_id ? p.church_updated_at : p.updated_at) ?? '';

/**
 * Email, país, ciudad e iglesia: qué hacer cuando Notion y la app no dicen lo mismo.
 *   a_app     cambió solo Notion (o los dos y Notion es más reciente) → se trae a la app
 *   a_notion  cambió solo la app, o no hay con qué comparar → se escribe en Notion (como antes)
 *   conflicto cambiaron los dos y no hay fechas para saber cuál es más reciente
 * Sin base de la app (vínculos de antes del 17 dic 2026, cuando la app siempre pisaba Notion):
 * se toma que la app no cambió, así que solo cuenta si cambió Notion.
 * @param {string} campo @param {string} n @param {string} a @param {Record<string, string>} bN @param {Record<string, string>} bA @param {any} p @param {PaginaNotion} pg
 * @returns {'nada' | 'a_app' | 'a_notion' | 'conflicto'}
 */
export function decidirIdaYVuelta(campo, n, a, bN, bA, p, pg) {
	if (igual(campo, n, a, p)) return 'nada';
	if (!n || !(campo in bN)) return 'a_notion'; // Notion vacío no borra nada; la primera vez manda la app
	const cambioN = !mismo(campo, n, bN[campo]);
	const cambioA = campo in bA && !mismo(campo, a, bA[campo]);
	if (!cambioN) return 'a_notion';
	if (!cambioA) return 'a_app';
	const r = masReciente(pg.editada, editadaEnApp(p, campo));
	return r === 'notion' ? 'a_app' : r === 'app' ? 'a_notion' : 'conflicto';
}

/** @param {{ paginas: PaginaNotion[], estado: EstadoN, incluirEjemplo?: boolean }} x */
export function planificarNotion({ paginas, estado, incluirEjemplo = false }) {
	const gente = estado.people.filter((p) => incluirEjemplo || !p.is_example);
	const porId = new Map(gente.map((p) => [p.id, p]));
	const ignorado = new Set(estado.ignored);
	const vinculoDe = new Map(estado.links.map((l) => [l.person_id, l]));
	const personaDePagina = new Map(estado.links.filter((l) => porId.has(l.person_id)).map((l) => [l.page_id, l.person_id]));
	const abiertos = new Map(estado.conflicts.map((c) => [`${c.person_id}|${c.field}`, c]));
	const paginaIds = new Set(paginas.map((p) => p.page_id));

	const plan = {
		/** @type {{ person_id: number, patch: Record<string, unknown> }[]} */ updates: [],
		/** @type {{ church_id: number, name: string }[]} */ churches: [],
		/** @type {{ person_id: number, approved: string[], following: string[] }[]} */ forms: [],
		/** @type {any[]} */ create: [],
		/** @type {any[]} */ links: [],
		/** @type {any[]} */ conflicts_open: [],
		/** @type {{ id: number, status: string }[]} */ conflicts_close: [],
		/** @type {any[]} */ pending: [],
		/** @type {any[]} */ events: [],
		summary: { paginas: paginas.length, vinculadas: 0, actualizadas: 0, paginas_escritas: 0, paginas_creadas: 0, fichas_creadas: 0, conflictos: 0, quedan_para_notion: 0, a_la_app: 0, iglesias_renombradas: 0 }
	};
	/** @type {Escritura[]} */
	const escrituras = [];
	let cupo = MAX_PAGINAS;

	// ---------- 1. Emparejar páginas con personas ----------
	/** @type {Map<number, PaginaNotion>} */
	const paginaDe = new Map();
	const libre = (/** @type {any} */ p) => !paginaDe.has(p.id) && (!vinculoDe.has(p.id) || !paginaIds.has(/** @type {VinculoN} */ (vinculoDe.get(p.id)).page_id));
	/** @type {PaginaNotion[]} */
	const sueltas = [];
	for (const pg of paginas) {
		if (ignorado.has(`notion:${pg.page_id}`)) continue;
		const pid = personaDePagina.get(pg.page_id);
		if (pid != null) { paginaDe.set(pid, pg); continue; }
		let p = gente.find((x) => libre(x) && x.email && pg.emails.includes(String(x.email).toLowerCase()));
		let como = 'email';
		if (!p) { const m = gente.filter((x) => libre(x) && norm(nombreDe(x)) === norm(pg.canon.nombre)); if (m.length === 1) { p = m[0]; como = 'nombre'; } }
		if (p) { paginaDe.set(p.id, pg); plan.links.push({ person_id: p.id, page_id: pg.page_id, linked_by: como }); }
		else sueltas.push(pg);
	}

	// páginas sin persona: parecidas → se pregunta; viejas → se pregunta; nuevas → ficha nueva
	/** @type {Set<number>} */
	const candidatas = new Set();
	for (const pg of sueltas) {
		if (pg.fuera || !pg.canon.nombre) continue;
		const datos = { nombre: pg.canon.nombre, email: pg.canon.email, pais: pg.canon.pais, ciudad: pg.canon.ciudad, status: pg.canon.status, creada: pg.creada.slice(0, 10) };
		const cands = gente.filter((x) => libre(x) && parecido(pg.canon.nombre, nombreDe(x)));
		if (cands.length === 1) { candidatas.add(cands[0].id); plan.pending.push({ kind: 'dudosa', page_id: pg.page_id, candidate_id: cands[0].id, data: datos }); continue; }
		if (pg.creada && pg.creada.slice(0, 10) < CORTE_IMPORTACION) { plan.pending.push({ kind: 'vieja', page_id: pg.page_id, data: datos }); continue; }
		if (!pg.region_id) { plan.pending.push({ kind: 'aviso', page_id: pg.page_id, data: { ...datos, texto: `La ficha de Notion «${pg.canon.nombre}» no tiene País ni Región de la red: complétalos en Notion para que se cree en la app.` } }); continue; }
		const { persona, forms } = personaDesdeNotion(pg);
		const nueva = { ...persona, forms: {} };
		for (const f of forms.approved) /** @type {any} */ (nueva.forms)[f] = 'approved';
		for (const f of forms.following) /** @type {any} */ (nueva.forms)[f] ??= 'following';
		plan.create.push({ page_id: pg.page_id, person: persona, forms, base_notion: { ...pg.canon }, base_app: canonApp(nueva) });
		plan.summary.fichas_creadas++;
	}

	// ---------- 2a. Iglesias de la red renombradas en Notion ----------
	// El nombre es de la iglesia, no del pastor: si se cambió en la página de uno, se renombra la
	// iglesia y se escribe en las páginas de los demás. Si dos páginas traen nombres distintos,
	// gana la editada más tarde.
	/** @type {Map<number, { name: string, editada: string }>} */
	const renombres = new Map();
	for (const [pid, pg] of paginaDe) {
		const p = porId.get(pid);
		if (!p?.church_id || abiertos.has(`${pid}|iglesia`)) continue;
		const v = vinculoDe.get(pid);
		const bN = v?.page_id === pg.page_id ? v.base_notion ?? {} : {};
		const bA = v?.page_id === pg.page_id ? v.base_app ?? {} : {};
		if (decidirIdaYVuelta('iglesia', pg.canon.iglesia, canonApp(p).iglesia, bN, bA, p, pg) !== 'a_app') continue;
		const antes = renombres.get(p.church_id);
		if (!antes || (masReciente(pg.editada, antes.editada) ?? 'app') === 'notion') renombres.set(p.church_id, { name: pg.canon.iglesia, editada: pg.editada });
	}
	for (const [church_id, { name }] of renombres) {
		const pastores = gente.filter((x) => x.church_id === church_id);
		const antes = pastores[0]?.church ?? '';
		plan.churches.push({ church_id, name });
		for (const x of pastores) {
			plan.events.push({ person_id: x.id, kind: 'note', summary: `Su iglesia cambió de nombre en Notion: «${antes}» → «${name}».` });
			porId.set(x.id, { ...x, church: name });
		}
		plan.summary.iglesias_renombradas++;
		plan.summary.a_la_app++;
	}

	// ---------- 2b. Comparar ----------
	for (const [pid, pg] of paginaDe) {
		const p = porId.get(pid);
		const v = vinculoDe.get(pid);
		const bN = v?.page_id === pg.page_id ? v.base_notion ?? {} : {};
		const bA = v?.page_id === pg.page_id ? v.base_app ?? {} : {};
		const A = canonApp(p), N = pg.canon;
		/** @type {Record<string, string>} */ const nN = {};
		/** @type {Record<string, string>} */ const nA = {};
		/** @type {Record<string, unknown>} */ const patch = {};
		/** @type {Record<string, any>} */ let props = {};
		/** @type {string[]} */ const campos = [];
		const escribir = (/** @type {string} */ campo, /** @type {Record<string, any> | null} */ pr) => { if (pr) { props = { ...props, ...pr }; campos.push(campo); } return !!pr; };

		for (const campo of EXTRAS) {
			const n = N[campo], a = A[campo];
			const abierto = abiertos.get(`${pid}|${campo}`);
			nN[campo] = n; nA[campo] = a;
			if (igual(campo, n, a, p)) { if (abierto) plan.conflicts_close.push({ id: abierto.id, status: 'same' }); continue; }
			if (abierto) { plan.conflicts_open.push({ person_id: pid, field: campo, app_value: a, sheet_value: n, reason: '' }); continue; }
			if (!(campo in bN) || !(campo in bA)) continue; // primera vez: la diferencia se acepta (viene de la importación)
			let cambioN = n !== bN[campo], cambioA = a !== bA[campo];
			if (!cambioN && !cambioA) continue;
			if (cambioN && cambioA) {
				// cambiaron los dos: gana el más reciente; sin fechas, elige el coordinador
				const r = masReciente(pg.editada, p.updated_at);
				if (!r) { plan.conflicts_open.push({ person_id: pid, field: campo, app_value: a, sheet_value: n, reason: 'Cambió en la app y en Notion desde la última sincronización.' }); continue; }
				plan.events.push({ person_id: pid, kind: 'note', summary: `${CAMPO_NOMBRE[/** @type {keyof typeof CAMPO_NOMBRE} */ (campo)]}: cambió en la app y en Notion; quedó lo más reciente (${r === 'notion' ? 'Notion' : 'la app'}).` });
				if (r === 'notion') cambioA = false; else cambioN = false;
			}
			if (cambioN) {
				const r = haciaApp(campo, n, p);
				if (!r) continue;
				if ('forms' in r) plan.forms.push({ person_id: pid, ...r.forms });
				else if ('patch' in r) Object.assign(patch, r.patch);
				nA[campo] = n;
			} else if (escribir(campo, haciaNotion(campo, a, pg))) nN[campo] = a;
		}

		// email, país, ciudad e iglesia: van y vienen (la iglesia de la red ya se resolvió en 2a)
		for (const campo of IDA_Y_VUELTA) {
			const n = N[campo], a = A[campo];
			const abierto = abiertos.get(`${pid}|${campo}`);
			nN[campo] = n; nA[campo] = a;
			const d = decidirIdaYVuelta(campo, n, a, bN, bA, p, pg);
			if (d === 'nada') { if (abierto) plan.conflicts_close.push({ id: abierto.id, status: 'same' }); continue; }
			if (abierto) { plan.conflicts_open.push({ person_id: pid, field: campo, app_value: a, sheet_value: n, reason: '' }); continue; }
			if (d === 'conflicto') { plan.conflicts_open.push({ person_id: pid, field: campo, app_value: a, sheet_value: n, reason: 'Cambió en la app y en Notion desde la última sincronización.' }); continue; }
			if (d === 'a_app') {
				const r = haciaApp(campo, n, p);
				if (r && 'patch' in r) {
					Object.assign(patch, r.patch);
					nA[campo] = n;
					plan.events.push({ person_id: pid, kind: 'note', summary: `${CAMPO_NOMBRE[/** @type {keyof typeof CAMPO_NOMBRE} */ (campo)]} según Notion: ${a || '(vacío)'} → ${n}.` });
					plan.summary.a_la_app++;
				} else plan.conflicts_open.push({ person_id: pid, field: campo, app_value: a, sheet_value: n,
					reason: r && 'iglesia' in r ? 'Otro pastor de la misma iglesia le puso otro nombre en Notion.' : 'Cambió en Notion, pero la app no reconoce ese valor.' });
				continue;
			}
			if (escribir(campo, haciaNotion(campo, a, pg))) nN[campo] = a;
		}

		// región y Status: la app manda (con el país que haya quedado)
		const A2 = Object.keys(patch).length ? canonApp({ ...p, ...patch }) : A;
		for (const campo of SOLO_APP) {
			const n = N[campo], a = A2[campo];
			nN[campo] = n;
			if (campo === 'status' && 'status' in bN && n !== bN.status && STATUS_PREGUNTA.includes(n) && n !== a) {
				plan.pending.push({ kind: 'status', page_id: pg.page_id, person_id: pid, data: { status: n, antes: bN.status, app: a } });
				nN.status = bN.status; // hasta que alguien conteste, no se pisa ni se olvida
				continue;
			}
			if (!igual(campo, n, a, p) && escribir(campo, haciaNotion(campo, a, pg))) nN[campo] = a;
		}

		if (Object.keys(patch).length) { plan.updates.push({ person_id: pid, patch }); plan.summary.actualizadas++; }
		if (campos.length) {
			if (cupo > 0) { cupo--; escrituras.push({ page_id: pg.page_id, person_id: pid, properties: props, campos }); }
			else { // sin cupo: se deja como estaba para que la próxima corrida lo vuelva a intentar
				for (const c of campos) { if (c in bN) nN[c] = bN[c]; else delete nN[c]; if (c in bA) nA[c] = bA[c]; else delete nA[c]; }
				plan.summary.quedan_para_notion++;
			}
		}
		plan.links.push({ person_id: pid, page_id: pg.page_id, base_notion: nN, base_app: nA });
	}

	// ---------- 3. Fichas de la app sin página en Notion: se crean allá ----------
	for (const p of gente) {
		if (paginaDe.has(p.id) || candidatas.has(p.id)) continue;
		const v = vinculoDe.get(p.id);
		if (v) { plan.pending.push({ kind: 'aviso', person_id: p.id, data: { texto: 'Su página de Notion ya no aparece (¿la borraron?). La ficha sigue en la app.' } }); continue; }
		if (cupo <= 0) { plan.summary.quedan_para_notion++; continue; }
		cupo--;
		const A = canonApp(porId.get(p.id) ?? p);
		/** @type {Record<string, any>} */ let props = {};
		for (const campo of [...EXTRAS, ...DE_LA_APP]) props = { ...props, ...(A[campo] ? haciaNotion(campo, A[campo]) : null) };
		if (A.formularios === formsCanon([], [])) for (const k of Object.keys(props)) if (/Formularios/.test(k)) delete props[k];
		escrituras.push({ page_id: null, person_id: p.id, properties: props, campos: ['nueva'] });
	}

	plan.summary.vinculadas = paginaDe.size;
	plan.summary.conflictos = plan.conflicts_open.length;
	plan.summary.paginas_escritas = escrituras.filter((e) => e.page_id).length;
	plan.summary.paginas_creadas = escrituras.filter((e) => !e.page_id).length;
	return { plan, escrituras };
}
