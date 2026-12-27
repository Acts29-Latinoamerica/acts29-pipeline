// §8 recordatorios automáticos y §10 reporte semanal «Trabados y vencidos».
// La corrida diaria la dispara el reloj de Supabase (/api/recordatorios/diario) y también se puede
// probar a mano desde Gestión › Recordatorios. Los emails salen por Resend (API HTTP, sin librerías).
// Idioma: el recordatorio sale en el idioma que el plantador eligió en Mi cuenta (language) y,
// si nunca entró a la app, en español. El reporte, en el idioma elegido en Recordatorios (reporte_idioma).
import { alertasDe, TIPOS, textoAlerta } from '#lib/alertas.js';
import { RG, ST, ASS_STEPS, OWNER } from '#lib/catalog.js';
import { tr, locale, langDe } from '#lib/i18n/core.js';

/** @typedef {import('#lib/i18n/core.js').Lang} Lang */

/** Reglas de los recordatorios al plantador (solo cuando la próxima acción le toca a él). */
export const REGLAS = {
	antes: 'Faltan 3 días o menos para la fecha de su paso',
	vencido: 'Su paso venció (hasta 7 días después)',
	vencido2: 'Sigue vencido una semana después (hasta 30 días)'
};

/** Con la regla de silencio prendida (desde su fecha), los avisos van a los 7 y 14 días, y a los 21 queda en pausa. */
export const REGLAS_SILENCIO = {
	antes: 'Faltan 3 días o menos para la fecha de su paso',
	vencido: 'Venció hace 7 días y no contestó',
	vencido2: 'Venció hace 14 días y no contestó'
};
/** @param {any} aj @param {string} hoy */
export const haySilencio = (aj, hoy) => !!aj?.silencio && !!aj.silencio_desde && hoy >= aj.silencio_desde;
/** @param {any} aj @param {string} hoy */
export const enVacaciones = (aj, hoy) => !!aj?.vacaciones?.desde && !!aj.vacaciones.hasta && hoy >= aj.vacaciones.desde && hoy <= aj.vacaciones.hasta;

const D = (/** @type {string} */ s) => new Date(s + 'T12:00:00Z');
const dif = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((D(a).getTime() - D(b).getTime()) / 864e5);
/** Fecha larga en el idioma del email: «jueves 11 de diciembre» o «Thursday, December 11». @param {Lang} lang @param {Date} d */
const fLarga = (lang, d) => new Intl.DateTimeFormat(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
const esc = (/** @type {string} */ s) => String(s ?? '').replace(/[&<>"]/g, (c) => /** @type {any} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const primer = (/** @type {string} */ n) => String(n ?? '').replace(/^(pr|pastor|pra|rev)\.?\s+/i, '').trim().split(/\s+/)[0] ?? '';

/**
 * Qué recordatorio le toca hoy a cada plantador (si alguno).
 * @param {any} estado resultado de recordatorios_estado
 * @param {string} hoy ISO
 */
export function planificar(estado, hoy) {
	const ya = new Set((estado.enviados ?? []).map((/** @type {any} */ e) => `${e.person_id}|${e.kind}|${e.due_date}`));
	/** @type {{ p: any, kind: 'antes'|'vencido'|'vencido2', dias: number }[]} */
	const out = [];
	const [v1, v2] = haySilencio(estado.ajustes, hoy) ? [7, 14] : [1, 8];
	for (const p of estado.personas ?? []) {
		if (p.is_example || p.action_owner !== 'planter' || !p.next_action || !p.due_date || !p.email) continue;
		const d = dif(p.due_date, hoy); // días que faltan (negativo: vencido)
		const kind = d >= 0 && d <= 3 ? 'antes' : d <= -v1 && d > -v2 ? 'vencido' : d <= -v2 && d >= -30 ? 'vencido2' : null;
		if (!kind || ya.has(`${p.id}|${kind}|${p.due_date}`)) continue;
		// si ya le llegó el aviso de «vencido», el de «antes» no tiene sentido (y viceversa)
		if (kind === 'antes' && (ya.has(`${p.id}|vencido|${p.due_date}`))) continue;
		out.push({ p, kind, dias: d });
	}
	return out;
}

/** Textos del recordatorio al plantador, de «tú» según la guía de voz. */
const TXT = {
	es: {
		asuntoHoy: 'Tu próximo paso vence hoy · Acts 29',
		asuntoFecha: (/** @type {string} */ f) => `Tu próximo paso vence el ${f} · Acts 29`,
		asunto: 'Tu próximo paso en el proceso de Acts 29',
		introHoy: 'Te recuerdo que hoy vence tu próximo paso en el proceso de Acts 29:',
		introFecha: (/** @type {string} */ f) => `Te recuerdo que el ${f} vence tu próximo paso en el proceso de Acts 29:`,
		vencido: (/** @type {string} */ f) => `Te escribo porque el ${f} venció tu próximo paso en el proceso de Acts 29:`,
		vencido2: 'Te vuelvo a escribir por tu próximo paso en el proceso de Acts 29, que todavía figura pendiente:',
		cierreAntes: 'Si ya lo hiciste, ¡gracias! Puedes ignorar este mensaje.',
		cierre: 'Sabemos que plantar trae muchas cosas a la vez. Si algo te está trabando o necesitas más tiempo, respóndeme este email o escríbeme desde la app y lo vemos juntos. Si ya lo hiciste, avísame así lo actualizo.',
		hola: 'Hola',
		ver: 'Puedes ver tu proceso y escribirme aquí:',
		boton: 'Ver mi proceso',
		abrazo: 'Un abrazo,',
		cargo: 'Coordinador de Evaluaciones · Acts 29 América Latina'
	},
	en: {
		asuntoHoy: 'Your next step is due today · Acts 29',
		asuntoFecha: (/** @type {string} */ f) => `Your next step is due on ${f} · Acts 29`,
		asunto: 'Your next step in the Acts 29 process',
		introHoy: 'Just a reminder that your next step in the Acts 29 process is due today:',
		introFecha: (/** @type {string} */ f) => `Just a reminder that your next step in the Acts 29 process is due on ${f}:`,
		vencido: (/** @type {string} */ f) => `I’m writing because your next step in the Acts 29 process was due on ${f}:`,
		vencido2: 'I’m writing again about your next step in the Acts 29 process, which still shows as pending:',
		cierreAntes: 'If you’ve already done it, thank you! You can ignore this message.',
		cierre: 'We know church planting brings a lot at once. If something is holding you back or you need more time, reply to this email or message me from the app and we’ll work it out together. If you’ve already done it, let me know so I can update it.',
		hola: 'Hi',
		ver: 'You can see your process and message me here:',
		boton: 'See my process',
		abrazo: 'Blessings,',
		cargo: 'Assessment Coordinator · Acts 29 Latin America'
	}
};

/**
 * Texto del recordatorio al plantador, en su idioma (p.language) o en español.
 * La próxima acción va como la cargó el equipo.
 * @param {{ p: any, kind: string, dias: number }} r @param {string} app dirección de la app @param {Lang} [forzar] idioma a usar en lugar del del plantador
 */
export function emailRecordatorio(r, app, forzar) {
	const { p, kind, dias } = r;
	const lang = forzar ?? langDe(p.language);
	const x = TXT[lang];
	const n = primer(p.first_name);
	const fecha = fLarga(lang, D(p.due_date));
	const asunto = kind === 'antes' ? (dias === 0 ? x.asuntoHoy : x.asuntoFecha(fecha)) : x.asunto;
	const intro = kind === 'antes' ? (dias === 0 ? x.introHoy : x.introFecha(fecha)) : kind === 'vencido' ? x.vencido(fecha) : x.vencido2;
	const cierre = kind === 'antes' ? x.cierreAntes : x.cierre;
	const [ab, cie] = lang === 'en' ? ['“', '”'] : ['«', '»'];
	const texto = `${x.hola}, ${n}:\n\n${intro}\n\n${ab}${p.next_action}${cie}\n\n${cierre}\n\n${x.ver} ${app}/plantador\n\n${x.abrazo}\nFacundo Luzardo\n${x.cargo}`;
	const html = marco(`<p>${x.hola}, ${esc(n)}:</p><p>${esc(intro)}</p>
		<p style="margin:18px 0;padding:14px 16px;border-left:3px solid #BD9555;background:#F6F3EA;font-weight:700;color:#00263B">${esc(p.next_action)}</p>
		<p>${esc(cierre)}</p>
		<p><a href="${app}/plantador" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#BD9555;color:#00263B;font-weight:700;text-decoration:none">${x.boton}</a></p>
		<p style="margin-top:22px">${x.abrazo}<br>Facundo Luzardo<br><span style="color:#5a6b75">${x.cargo}</span></p>`, lang);
	return { asunto, texto, html, lang };
}

/**
 * Reporte semanal para el equipo: quién está frenado, hace cuánto y a quién le toca.
 * Los nombres y las próximas acciones van como se cargaron; el resto, en el idioma pedido.
 * @param {any} estado @param {string} hoy @param {string} app @param {Lang} [lang]
 */
export function emailReporte(estado, hoy, app, lang = 'es') {
	/** @param {string} es @param {Record<string, string | number>} [vars] */
	const T = (es, vars) => tr(lang, es, vars);
	const fecha = D(hoy);
	/** @type {{ p: any, a: import('#lib/alertas.js').Alerta[] }[]} */
	const filas = (estado.personas ?? [])
		.filter((/** @type {any} */ p) => !p.is_example)
		.map((/** @type {any} */ p) => ({ p, a: alertasDe(p, fecha, estado.ajustes?.vacaciones) }))
		.filter((/** @type {any} */ x) => x.a.length)
		.sort((/** @type {any} */ x, /** @type {any} */ y) => y.a.length - x.a.length || x.p.region_id.localeCompare(y.p.region_id));
	const quien = (/** @type {any} */ p) => { const o = OWNER[/** @type {keyof typeof OWNER} */ (p.action_owner)]?.t; return T(o === 'Te toca a ti' ? 'Le toca al coordinador' : o ?? 'Sin responsable'); };
	const etapa = (/** @type {any} */ p) => `${T(ST[p.stage]?.name ?? '')}${p.stage === 'ass' && p.assessment_step ? ` · ${T(ASS_STEPS[p.assessment_step - 1])}` : ''}`;
	const region = (/** @type {any} */ p) => T(RG[p.region_id]?.name ?? '');
	const alerta = (/** @type {import('#lib/alertas.js').Alerta} */ x) => `${T(TIPOS[x.tipo])}: ${textoAlerta(x, T)}`;
	const cuenta = Object.fromEntries(Object.keys(TIPOS).map((t) => [t, filas.filter((x) => x.a.some((a) => a.tipo === t)).length]));
	const activos = (estado.personas ?? []).filter((/** @type {any} */ p) => !p.is_example).length;
	const dia = new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(fecha);
	const asunto = T('Trabados y vencidos · semana del {fecha}', { fecha: dia });
	const resumen = T('{n} de {total} personas activas tienen alguna alerta: {vencida} con la próxima acción vencida, {etapa} trabadas en su etapa, {contacto} sin contacto reciente y {pipeline} con más de 18 meses en el pipeline.',
		{ n: filas.length, total: activos, vencida: cuenta.vencida, etapa: cuenta.etapa, contacto: cuenta.contacto, pipeline: cuenta.pipeline });
	const prox = T('Próxima acción');
	const texto = `${T('Reporte semanal · Trabados y vencidos')}\n\n${resumen}\n\n` + filas.map(({ p, a }) =>
		`• ${p.first_name} ${p.last_name} (${region(p)} · ${etapa(p)}) — ${quien(p)}\n  ${a.map(alerta).join('\n  ')}${p.next_action ? `\n  ${prox}: ${p.next_action}` : ''}`).join('\n\n')
		+ `\n\n${T('Ver en la app:')} ${app}/personas`;
	const html = marco(`<h1 style="font-family:Arial Narrow,Arial,sans-serif;font-size:26px;letter-spacing:.02em;text-transform:uppercase;color:#00263B;margin:0 0 8px">${esc(T('Trabados y vencidos'))}</h1>
		<p style="color:#5a6b75;margin:0 0 18px">${esc(resumen)}</p>
		${filas.length ? `<table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">${filas.map(({ p, a }) => `<tr><td style="padding:12px 0;border-top:1px solid #e4dfd2">
			<b style="color:#00263B">${esc(p.first_name)} ${esc(p.last_name)}</b> <span style="color:#5a6b75">· ${esc(region(p))} · ${esc(etapa(p))}</span><br>
			<span style="display:inline-block;margin:4px 0;padding:2px 8px;border-radius:999px;background:#F6F3EA;color:#7a5c2a;font-size:12px;font-weight:700">${esc(quien(p))}</span><br>
			${a.map((x) => `<span style="color:#b4483b;font-weight:700">${esc(T(TIPOS[x.tipo]))}:</span> ${esc(textoAlerta(x, T))}`).join('<br>')}
			${p.next_action ? `<br><span style="color:#5a6b75">${esc(prox)}: ${esc(p.next_action)}</span>` : ''}</td></tr>`).join('')}</table>` : `<p>${esc(T('Nadie trabado esta semana.'))} 🌱</p>`}
		<p style="margin-top:20px"><a href="${app}/personas" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#BD9555;color:#00263B;font-weight:700;text-decoration:none">${esc(T('Abrir Personas'))}</a></p>
		<p style="color:#8a969d;font-size:12px">${esc(T('Uso interno del equipo de Acts 29 América Latina. Lo manda la app cada lunes.'))}</p>`, lang);
	return { asunto, texto, html, n: filas.length };
}

/**
 * Resumen a la vuelta de las vacaciones: qué se hizo, qué espera una decisión y quién escribió.
 * @param {any} v resultado de resumen_vuelta @param {any} estado @param {string} hoy @param {string} app
 */
export function emailVuelta(v, estado, hoy, app) {
	const f = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });
	const vencidas = (estado.personas ?? []).filter((/** @type {any} */ p) => !p.is_example && p.action_owner === 'coordinator' && p.due_date && p.due_date <= hoy);
	const urgentes = v.decisiones.filter((/** @type {any} */ d) => d.urgente).length;
	/** @type {[string, string[]][]} */
	const partes = [
		[`Esperan tu decisión (${v.decisiones.length}${urgentes ? `, ${urgentes} urgente${urgentes > 1 ? 's' : ''}` : ''})`, v.decisiones.map((/** @type {any} */ d) => `${d.urgente ? 'Urgente · ' : ''}${d.nombre ? d.nombre + ': ' : ''}${d.titulo}`)],
		[`Te escribieron por la app (${v.mensajes.length})`, v.mensajes],
		[`Te tocan a ti desde hoy (${vencidas.length})`, vencidas.map((/** @type {any} */ p) => `${p.first_name} ${p.last_name}: ${p.next_action}`)],
		[`Se hizo sin ti (${v.hechos.length})`, v.hechos.map((/** @type {any} */ h) => `${h.nombre ? h.nombre + ': ' : ''}${h.detalle}`)]
	];
	const asunto = 'Tu vuelta: qué pasó y qué te espera · Acts 29';
	const intro = `Del ${f.format(D(v.desde))} al ${f.format(D(v.hasta))} salieron ${v.recordatorios} recordatorios a los plantadores. Esto es lo que quedó:`;
	const texto = `${intro}\n\n` + partes.map(([t, l]) => `${t}\n${l.length ? l.map((x) => '• ' + x).join('\n') : 'Nada.'}`).join('\n\n') + `\n\nEmpieza por aquí: ${app}/decisiones`;
	const html = marco(`<h1 style="font-family:Arial Narrow,Arial,sans-serif;font-size:26px;letter-spacing:.02em;text-transform:uppercase;color:#00263B;margin:0 0 8px">Tu vuelta</h1>
		<p style="color:#5a6b75;margin:0 0 6px">${esc(intro)}</p>
		${partes.map(([t, l]) => `<h2 style="font-size:15px;color:#00263B;margin:20px 0 6px">${esc(t)}</h2>${l.length ? `<ul style="margin:0;padding-left:18px;font-size:14px">${l.map((x) => `<li style="margin:4px 0">${esc(x)}</li>`).join('')}</ul>` : '<p style="margin:0;color:#5a6b75;font-size:14px">Nada.</p>'}`).join('')}
		<p style="margin-top:22px"><a href="${app}/decisiones" style="display:inline-block;padding:11px 18px;border-radius:999px;background:#BD9555;color:#00263B;font-weight:700;text-decoration:none">Ver decisiones</a></p>`);
	return { asunto, texto, html };
}

/** Envoltura con la marca, legible en cualquier cliente de correo. @param {string} cuerpo @param {Lang} [lang] */
function marco(cuerpo, lang = 'es') {
	return `<!doctype html><html lang="${lang}"><body style="margin:0;background:#F0F0E8;padding:24px 12px;font-family:Montserrat,Arial,sans-serif;color:#333;line-height:1.55">
	<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e4dfd2">
	<div style="background:#00263B;padding:16px 22px;color:#BD9555;font-weight:800;letter-spacing:.12em;font-size:13px">${lang === 'en' ? 'ACTS 29 · LATIN AMERICA' : 'ACTS 29 · AMÉRICA LATINA'}</div>
	<div style="padding:22px">${cuerpo}</div></div></body></html>`;
}

/**
 * Envía un email con Resend. Devuelve el id o lanza un error con el motivo.
 * @param {{ clave: string, from: string, replyTo?: string, to: string[], asunto: string, texto: string, html: string }} m
 * @param {typeof fetch} [f]
 */
export async function enviarResend({ clave, from, replyTo, to, asunto, texto, html }, f = fetch) {
	const res = await f('https://api.resend.com/emails', {
		method: 'POST',
		headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ from, to, subject: asunto, text: texto, html, ...(replyTo ? { reply_to: replyTo } : {}) })
	});
	const j = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(j?.message || `Resend respondió ${res.status}`);
	return /** @type {string} */ (j.id ?? '');
}

/**
 * Corrida completa. Con `ensayo` no envía nada: devuelve lo que saldría.
 * @param {import('@supabase/supabase-js').SupabaseClient} db
 * @param {{ token?: string | null, clave?: string, from: string, replyTo?: string, app: string, hoy?: string, ensayo?: boolean, forzarReporte?: boolean }} o
 */
export async function correr(db, o) {
	return correrCon(db, o);
}

/** El reporte semanal va solo a quien coordina (decisión de Facundo, 30 nov 2026), no a todos los administradores. */
export const REPORTE_PARA_DEFECTO = ['americalatina@acts29.com'];

/** Idioma del reporte semanal (Gestión › Recordatorios); por defecto, español. @param {any} estado @returns {Lang} */
export const idiomaReporte = (estado) => langDe(estado?.ajustes?.reporte_idioma);

/** @param {any} estado @returns {string[]} */
export function destinatariosReporte(estado) {
	const para = /** @type {unknown} */ (estado?.ajustes?.reporte_para);
	const lista = Array.isArray(para) ? para.filter((x) => typeof x === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) : [];
	return lista.length ? lista : REPORTE_PARA_DEFECTO;
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} db
 * @param {{ token?: string | null, clave?: string, from: string, replyTo?: string, app: string, hoy?: string, ensayo?: boolean, forzarReporte?: boolean }} o
 */
async function correrCon(db, o) {
	const hoy = o.hoy ?? new Date().toISOString().slice(0, 10);
	const { data: estado, error } = await db.rpc('recordatorios_estado', { p_token: o.token ?? null });
	if (error) throw new Error(error.message);
	const ajustes = estado.ajustes ?? {};
	const plan = planificar(estado, hoy);
	const esLunes = D(hoy).getUTCDay() === 1;
	const vacaciones = enVacaciones(ajustes, hoy);
	// a la vuelta, un solo email con todo (dentro de la semana siguiente); ese día no sale el reporte
	const tocaVuelta = !!ajustes.vacaciones?.hasta && hoy > ajustes.vacaciones.hasta && dif(hoy, ajustes.vacaciones.hasta) <= 7;
	const vuelta = tocaVuelta ? (await db.rpc('resumen_vuelta', { p_token: o.token ?? null })).data : null;
	const saleVuelta = !!vuelta && !vuelta.enviado;
	const tocaReporte = o.forzarReporte || (esLunes && ajustes.reporte !== false && !estado.reporte_hecho && !vacaciones && !saleVuelta);
	const resumen = { hoy, activos: !!ajustes.activos, reporteActivo: ajustes.reporte !== false, recordatorios: plan.length, enviados: 0, errores: /** @type {string[]} */ ([]), reporte: /** @type {null | { a: number, personas: number }} */ (null),
		vacaciones, silencio: haySilencio(ajustes, hoy), pausadas: 0,
		plan: plan.map((r) => ({ id: r.p.id, nombre: `${r.p.first_name} ${r.p.last_name}`, kind: r.kind, due: r.p.due_date, accion: r.p.next_action, lang: langDe(r.p.language) })) };
	if (o.ensayo) return resumen;
	if (!o.clave) { resumen.errores.push('Falta configurar Resend (RESEND_API_KEY).'); return resumen; }

	/** @param {any} pid @param {string} kind @param {any} due @param {string} to @param {string} status @param {string} detail */
	const registrar = (pid, kind, due, to, status, detail) => db.rpc('recordatorio_registrar', { p_token: o.token ?? null, p_person: pid, p_kind: kind, p_due: due, p_to: to, p_status: status, p_detail: detail });

	if (ajustes.activos) {
		for (const r of plan) {
			const e = emailRecordatorio(r, o.app);
			try {
				const id = await enviarResend({ clave: o.clave, from: o.from, replyTo: o.replyTo, to: [r.p.email], ...e });
				await registrar(r.p.id, r.kind, r.p.due_date, r.p.email, 'enviado', id);
				resumen.enviados++;
			} catch (err) {
				const m = /** @type {Error} */ (err).message;
				resumen.errores.push(`${r.p.first_name} ${r.p.last_name}: ${m}`);
				await registrar(r.p.id, r.kind, r.p.due_date, r.p.email, 'error', m);
			}
		}
	}
	// a los 21 días sin respuesta, en pausa. Solo desde el reloj; las condiciones las revisa la base
	if (o.token && resumen.silencio && !vacaciones) {
		const { data: n, error: e } = await db.rpc('silencio_pausar', { p_token: o.token });
		if (e) resumen.errores.push('Regla de silencio: ' + e.message); else resumen.pausadas = n ?? 0;
	}
	if (saleVuelta) {
		const to = destinatariosReporte(estado);
		try {
			const id = await enviarResend({ clave: o.clave, from: o.from, replyTo: o.replyTo, to, ...emailVuelta(vuelta, estado, hoy, o.app) });
			await registrar(null, 'vuelta', vuelta.hasta, to.join(', '), 'enviado', id);
		} catch (err) {
			const m = /** @type {Error} */ (err).message;
			resumen.errores.push('Resumen de vuelta: ' + m);
			await registrar(null, 'vuelta', vuelta.hasta, to.join(', '), 'error', m);
		}
	}
	if (tocaReporte) {
		const e = emailReporte(estado, hoy, o.app, idiomaReporte(estado));
		const to = destinatariosReporte(estado);
		try {
			const id = await enviarResend({ clave: o.clave, from: o.from, replyTo: o.replyTo, to, ...e });
			await registrar(null, 'reporte', hoy, to.join(', '), 'enviado', `${e.n} personas · ${id}`);
			resumen.reporte = { a: to.length, personas: e.n };
		} catch (err) {
			const m = /** @type {Error} */ (err).message;
			resumen.errores.push('Reporte semanal: ' + m);
			await registrar(null, 'reporte', hoy, to.join(', '), 'error', m);
		}
	}
	return resumen;
}
