import { fail, redirect } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { COUNTRY_REGION } from '#lib/catalog.js';
import { PLANTILLAS } from '#lib/emails.js';
import { tr } from '#lib/i18n/core.js';

const EV_COLS = 'id, city, country, region_id, start_date, end_date, status, venue_type, venue_name, venue_address, notes, checklist, logistica, seguimiento,'
	+ ' applicants:assessment_event_applicants(person_id, recommendation, person:people(id, first_name, last_name, city, country, stage, assessment_step, pipeline_status, recommendation_conditions, email, spouse_email)),'
	+ ' evaluators:assessment_event_evaluators(id, name, email, user_id, status, person_id)';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const db = locals.supabase;
	// sale ya, junto con la revisión del permiso (la base igual filtra)
	const eventosP = db.from('assessment_events').select(EV_COLS).order('start_date', { ascending: false });
	const { caps, user } = await requireView(parent, 'evals');
	const { data: eventos } = await eventosP;
	const lista = /** @type {any[]} */ (eventos ?? []);
	const ids = [...new Set(lista.flatMap((e) => e.applicants.map((/** @type {any} */ a) => a.person_id)))];
	/** @type {any[]} */ let candidatos = [];
	// quienes ya salieron del pipeline (no recomendados, en pausa): también se registran en la
	// evaluación a la que fueron, sin volver a entrar al pipeline (pedido de Facundo, 4 dic 2026)
	/** @type {any[]} */ let fuera = [];
	/** @type {string[]} */ let conAcceso = [];
	/** @type {any[]} */
	const pedidos = [ids.length ? db.from('person_forms').select('person_id, form, status').in('person_id', ids) : Promise.resolve({ data: [] })];
	if (caps.admin) {
		pedidos.push(db.from('people').select('id, first_name, last_name, city, country, region_id, stage, assessment_step, dashboard').in('stage', ['ass', 'c1', 'c2']).eq('pipeline_status', 'active')
			.order('stage').order('assessment_step', { ascending: false }).order('last_name'));
		pedidos.push(db.from('profiles').select('email'));
		// firma de los emails tipo: el nombre y el cargo que la persona puso en «Mi cuenta»
		pedidos.push(db.from('profiles').select('full_name, title').eq('id', user?.id ?? '').maybeSingle());
		pedidos.push(db.from('people').select('id, first_name, last_name, city, country, region_id, stage, pipeline_status, left_on')
			.neq('pipeline_status', 'active').eq('is_example', false).order('last_name'));
		// pastores de la red (iglesias miembro y plantaciones en Cohort 2), para elegir evaluadores
		pedidos.push(db.from('people').select('id, first_name, last_name, email, city, country, stage, church:churches(name)')
			.not('church_id', 'is', null).eq('pipeline_status', 'active').eq('is_example', false).or('stage.is.null,stage.eq.c2').order('last_name'));
	}
	const [forms, cand, perfiles, yo, afuera, past] = /** @type {any[]} */ (await Promise.all(pedidos));
	candidatos = cand?.data ?? [];
	fuera = afuera?.data ?? [];
	const pastores = /** @type {any[]} */ (past?.data ?? []);
	conAcceso = (perfiles?.data ?? []).map((/** @type {any} */ p) => String(p.email ?? '').toLowerCase()).filter(Boolean);
	/** @type {Record<number, { aprobados: number, total: number }>} */
	const formularios = {};
	for (const f of forms.data ?? []) {
		const x = (formularios[f.person_id] ??= { aprobados: 0, total: 0 });
		x.total++; if (f.status === 'approved') x.aprobados++;
	}
	const pedido = Number(url.searchParams.get('id'));
	const hoy = new Date().toISOString().slice(0, 10);
	const proximas = lista.filter((e) => e.status !== 'done' && e.status !== 'cancelled').sort((a, b) => a.start_date.localeCompare(b.start_date));
	const elegida = lista.find((e) => e.id === pedido) ?? proximas[0] ?? lista[0] ?? null;
	return {
		eventos: lista, elegida: elegida?.id ?? null, formularios, candidatos, fuera, pastores, conAcceso, hoy, admin: caps.admin, seesPrivate: caps.seesPrivate,
		yo: { name: yo?.data?.full_name ?? null, title: yo?.data?.title ?? null }, cuenta: user?.email ?? ''
	};
}

const txt = (/** @type {FormDataEntryValue | null} */ v, max = 200) => String(v ?? '').trim().slice(0, max) || null;
const num = (/** @type {FormDataEntryValue | null} */ v) => Number(v);
/** @param {any} r */
const error = (r) => (r.error ? fail(400, { error: r.error.message }) : null);

/** @param {App.Locals} locals @param {number} id */
async function evento(locals, id) {
	const { data } = await locals.supabase.from('assessment_events').select('id, checklist, logistica, seguimiento').eq('id', id).maybeSingle();
	return /** @type {any} */ (data);
}

/** @type {import('./$types').Actions} */
export const actions = {
	guardar: async ({ locals, request }) => {
		const f = await request.formData();
		const country = txt(f.get('country'), 60) ?? '';
		const region_id = COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (country)];
		if (!region_id) return fail(400, { error: tr(locals.lang, 'Elige un país de la red.') });
		const datos = {
			city: txt(f.get('city'), 80), country, region_id,
			start_date: txt(f.get('start_date'), 10), end_date: txt(f.get('end_date'), 10) ?? txt(f.get('start_date'), 10),
			status: ['draft', 'planned', 'done', 'cancelled'].includes(String(f.get('status'))) ? String(f.get('status')) : 'draft',
			venue_type: txt(f.get('venue_type'), 20), venue_name: txt(f.get('venue_name')), venue_address: txt(f.get('venue_address')), notes: txt(f.get('notes'), 2000)
		};
		if (!datos.city || !datos.start_date) return fail(400, { error: tr(locals.lang, 'Faltan la ciudad o la fecha de inicio.') });
		if (/** @type {string} */ (datos.end_date) < datos.start_date) return fail(400, { error: tr(locals.lang, 'La fecha de cierre no puede ser anterior a la de inicio.') });
		if (datos.venue_type && !['church', 'hotel', 'rented', 'retreat_center', 'other'].includes(datos.venue_type)) datos.venue_type = 'other';
		const id = num(f.get('id'));
		if (id) {
			const r = await locals.supabase.from('assessment_events').update(datos).eq('id', id);
			return error(r) ?? { ok: tr(locals.lang, 'Evaluación guardada.') };
		}
		const r = await locals.supabase.from('assessment_events').insert(datos).select('id').single();
		if (r.error) return fail(400, { error: r.error.message });
		redirect(303, `/evaluaciones?id=${r.data.id}`);
	},
	// §9: el asistente crea todo junto: la evaluación como borrador, sus aplicantes, evaluadores
	// (invitados con rol de evaluador si todavía no tienen cuenta) y la logística elegida.
	asistente: async ({ locals, request }) => {
		const db = locals.supabase;
		/** @type {any} */ let d;
		try { d = JSON.parse(String((await request.formData()).get('datos'))); } catch { return fail(400, { error: tr(locals.lang, 'Datos inválidos.') }); }
		const country = String(d.country ?? '');
		const region_id = COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (country)];
		const city = String(d.city ?? '').trim().slice(0, 80);
		const fecha = (/** @type {any} */ v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null);
		const start_date = fecha(d.start_date), end_date = fecha(d.end_date) ?? start_date;
		if (!region_id || !city || !start_date || !end_date) return fail(400, { error: tr(locals.lang, 'Faltan el país, la ciudad o las fechas.') });
		if (end_date < start_date) return fail(400, { error: tr(locals.lang, 'La fecha de cierre no puede ser anterior a la de inicio.') });
		const venue_type = ['church', 'hotel', 'rented', 'retreat_center', 'other'].includes(d.venue_type) ? d.venue_type : null;
		const venue_name = String(d.venue_name ?? '').trim().slice(0, 200) || null;
		const logistica = (Array.isArray(d.logistica) ? d.logistica : []).map((/** @type {any} */ n) => String(n).trim().slice(0, 80)).filter(Boolean).slice(0, 30)
			.map((/** @type {string} */ n) => ({ n, estado: 'pendiente', detalle: '' }));
		const checklist = [['Aplicantes con formularios terminados', false], ['Fecha', true], ['Lugar', false], ['Comunicación con evaluadores', false], ['Comunicación con aplicantes', false], ['Reporte y condiciones', false]]
			.map(([t, hecho]) => ({ t, hecho }));
		const ins = await db.from('assessment_events').insert({
			city, country, region_id, start_date, end_date, status: 'draft', venue_type: venue_name ? venue_type : null, venue_name,
			venue_address: String(d.venue_address ?? '').trim().slice(0, 200) || null, logistica, checklist,
			notes: 'Creada con el asistente.'
		}).select('id').single();
		if (ins.error) return fail(400, { error: ins.error.message });
		const id = ins.data.id;
		try {
			const personas = [...new Set((Array.isArray(d.applicants) ? d.applicants : []).map(Number).filter(Boolean))].slice(0, 60);
			if (personas.length) {
				const r = await db.from('assessment_event_applicants').insert(personas.map((person_id) => ({ event_id: id, person_id })));
				if (r.error) throw r.error;
			}
			const evs = (Array.isArray(d.evaluators) ? d.evaluators : []).slice(0, 20).map((/** @type {any} */ v) => ({
				event_id: id, name: String(v?.name ?? '').trim().slice(0, 120), email: (String(v?.email ?? '').trim().toLowerCase().slice(0, 160)) || null
			})).filter((/** @type {any} */ v) => v.name);
			if (evs.length) {
				const r = await db.from('assessment_event_evaluators').insert(evs);
				if (r.error) throw r.error;
				// §3: los evaluadores necesitan acceso. Quien todavía no tiene cuenta queda invitado:
				// al entrar con ese email recibe el rol de evaluador.
				const emails = evs.map((/** @type {any} */ v) => v.email).filter(Boolean);
				if (emails.length) {
					const { data: ya } = await db.from('profiles').select('email').in('email', emails);
					const conCuenta = new Set((ya ?? []).map((/** @type {any} */ x) => x.email));
					const nuevos = emails.filter((/** @type {string} */ e) => !conCuenta.has(e));
					if (nuevos.length) await db.from('role_invites').upsert(nuevos.map((/** @type {string} */ email) => ({ email, role: 'evaluator' })), { onConflict: 'email,role,region_id', ignoreDuplicates: true });
				}
			}
		} catch (e) {
			await db.from('assessment_events').delete().eq('id', id);
			return fail(400, { error: /** @type {any} */ (e)?.message ?? tr(locals.lang, 'No se pudo completar.') });
		}
		redirect(303, `/evaluaciones?id=${id}`);
	},
	check: async ({ locals, request }) => {
		const f = await request.formData();
		const e = await evento(locals, num(f.get('id')));
		if (!e) return fail(404, { error: tr(locals.lang, 'No encuentro la evaluación.') });
		const i = num(f.get('i'));
		const checklist = e.checklist.map((/** @type {any} */ c, /** @type {number} */ j) => (j === i ? { ...c, hecho: f.get('hecho') === 'true' } : c));
		return error(await locals.supabase.from('assessment_events').update({ checklist }).eq('id', e.id)) ?? { ok: '' };
	},
	logistica: async ({ locals, request }) => {
		const f = await request.formData();
		const e = await evento(locals, num(f.get('id')));
		if (!e) return fail(404, { error: tr(locals.lang, 'No encuentro la evaluación.') });
		/** @type {any[]} */ let items;
		try { items = JSON.parse(String(f.get('items'))); } catch { return fail(400, { error: tr(locals.lang, 'Datos de logística inválidos.') }); }
		const logistica = items.filter((x) => String(x?.n ?? '').trim()).slice(0, 30).map((x) => ({
			n: String(x.n).trim().slice(0, 80), estado: ['pendiente', 'proceso', 'resuelto'].includes(x.estado) ? x.estado : 'pendiente', detalle: String(x.detalle ?? '').trim().slice(0, 300)
		}));
		// §9: la reserva del lugar resuelta tilda «Lugar» en el checklist
		const lugarListo = logistica.some((x) => /lugar/i.test(x.n) && x.estado === 'resuelto');
		const checklist = e.checklist.map((/** @type {any} */ c) => (c.t === 'Lugar' && lugarListo ? { ...c, hecho: true } : c));
		return error(await locals.supabase.from('assessment_events').update({ logistica, checklist }).eq('id', e.id)) ?? { ok: tr(locals.lang, 'Logística guardada.') };
	},
	seguimiento: async ({ locals, request }) => {
		const f = await request.formData();
		const e = await evento(locals, num(f.get('id')));
		if (!e) return fail(404, { error: tr(locals.lang, 'No encuentro la evaluación.') });
		const k = String(f.get('k'));
		if (!['informes', 'comunicadas', 'reporte', 'formulario'].includes(k)) return fail(400, { error: tr(locals.lang, 'Dato inválido.') });
		return error(await locals.supabase.from('assessment_events').update({ seguimiento: { ...e.seguimiento, [k]: f.get('v') === 'true' } }).eq('id', e.id)) ?? { ok: '' };
	},
	// §9: después de abrir los emails en Gmail, el coordinador marca la plantilla como enviada:
	// queda la fecha y se tilda el ítem del checklist que corresponde.
	email: async ({ locals, request }) => {
		const f = await request.formData();
		const e = await evento(locals, num(f.get('id')));
		if (!e) return fail(404, { error: tr(locals.lang, 'No encuentro la evaluación.') });
		const t = PLANTILLAS.find((x) => x.id === String(f.get('tpl')));
		if (!t) return fail(400, { error: tr(locals.lang, 'Plantilla inválida.') });
		const hoy = new Date().toISOString().slice(0, 10);
		const como = ['borradores', 'enviados'].includes(String(f.get('como'))) ? String(f.get('como')) : 'manual';
		const n = Math.max(0, Math.min(200, num(f.get('n')) || 0));
		const seguimiento = { ...e.seguimiento, emails: { ...(e.seguimiento?.emails ?? {}), [t.id]: { fecha: hoy, como, n } }, ...(t.id === 'rep' && como !== 'borradores' ? { reporte: true } : {}) };
		const checklist = e.checklist.map((/** @type {any} */ c) => (c.t === t.check ? { ...c, hecho: true } : c));
		const ok = tr(locals.lang, como === 'borradores' ? 'Quedó registrado: borradores de «{tpl}» creados.' : '«{tpl}» quedó marcado como enviado.', { tpl: tr(locals.lang, t.name) });
		return error(await locals.supabase.from('assessment_events').update({ seguimiento, checklist }).eq('id', e.id)) ?? { ok };
	},
	aplicante: async ({ locals, request }) => {
		const f = await request.formData();
		const ev = num(f.get('id')), p = num(f.get('person'));
		const r = f.get('quitar') ? await locals.supabase.from('assessment_event_applicants').delete().eq('event_id', ev).eq('person_id', p)
			: await locals.supabase.from('assessment_event_applicants').insert({ event_id: ev, person_id: p });
		return error(r) ?? { ok: tr(locals.lang, f.get('quitar') ? 'Aplicante quitado.' : 'Aplicante agregado.') };
	},
	evaluador: async ({ locals, request }) => {
		const f = await request.formData();
		const id = num(f.get('evaluador'));
		if (f.get('quitar')) return error(await locals.supabase.from('assessment_event_evaluators').delete().eq('id', id)) ?? { ok: tr(locals.lang, 'Evaluador quitado.') };
		if (id) {
			const status = String(f.get('status'));
			if (!['invited', 'confirmed', 'declined'].includes(status)) return fail(400, { error: tr(locals.lang, 'Estado inválido.') });
			return error(await locals.supabase.from('assessment_event_evaluators').update({ status }).eq('id', id)) ?? { ok: '' };
		}
		const name = txt(f.get('name'), 120);
		if (!name) return fail(400, { error: tr(locals.lang, 'Escribe el nombre del evaluador.') });
		const email = txt(f.get('email'), 160)?.toLowerCase() ?? null;
		// si se eligió de la lista de pastores, queda unido a su ficha
		const person_id = num(f.get('person_id')) || null;
		return error(await locals.supabase.from('assessment_event_evaluators').insert({ event_id: num(f.get('id')), name, email, person_id })) ?? { ok: tr(locals.lang, 'Evaluador agregado.') };
	},
	recomendacion: async ({ locals, request }) => {
		const f = await request.formData();
		const rec = String(f.get('rec'));
		if (!['recommended', 'recommended_with_conditions', 'not_recommended'].includes(rec)) return fail(400, { error: tr(locals.lang, 'Elige la recomendación.') });
		const r = await locals.supabase.rpc('registrar_recomendacion', {
			p_event: num(f.get('id')), p_person: num(f.get('person')), p_rec: rec,
			p_condiciones: txt(f.get('condiciones'), 2000), p_mover: f.get('mover') === 'on', p_reevaluacion: txt(f.get('reevaluacion'), 10)
		});
		return error(r) ?? { ok: tr(locals.lang, 'Recomendación guardada. Queda en el historial de la ficha.') };
	}
};
