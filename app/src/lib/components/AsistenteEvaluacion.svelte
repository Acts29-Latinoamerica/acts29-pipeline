<script>
	// §9: asistente guiado (tipo chat, sin IA) para organizar una nueva evaluación presencial.
	// En cada paso sugiere atajos, pero siempre se puede escribir la respuesta real. Al final crea
	// la evaluación como borrador, con aplicantes, evaluadores, logística y checklist (acción ?/asistente).
	import { onMount, tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { REGIONS, RG, COUNTRY_REGION, ASS_STEPS } from '#lib/catalog.js';
	import { rangeTxt } from '#lib/format.js';
	import { LUGAR } from '#lib/paquete.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/**
	 * @type {{ hoy: string, nombre: string, candidatos: any[], eventos: any[], conAcceso: string[],
	 *   onCerrar: () => void }}
	 */
	let { hoy, nombre, candidatos, eventos, conAcceso, onCerrar } = $props();

	const REDUCE = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const LOGI = ['Reserva del lugar', 'Alojamiento', 'Comidas', 'Traslados', 'Cuidado de niños', 'Traducción'];
	const D = (/** @type {string} */ s) => new Date(s + 'T12:00:00Z');
	const iso = (/** @type {Date} */ d) => d.toISOString().slice(0, 10);
	const diasA = (/** @type {string} */ s) => Math.round((D(s).getTime() - D(hoy).getTime()) / 864e5);

	/** @typedef {{ who: 'bot'|'you', html?: string, text?: string, wide?: boolean, typing?: boolean }} Msg */
	/** @type {Msg[]} */
	let msgs = $state([]);
	/** @type {''|'region'|'ciudad'|'fechas'|'lugar'|'aplicantes'|'evaluadores'|'logistica'|'resumen'|'creando'} */
	let paso = $state('');
	let err = $state('');

	// borrador
	let region = $state('');
	let pais = $state('');
	let ciudad = $state('');
	let desde = $state('');
	let hasta = $state('');
	let lugarTipo = $state('church');
	let lugarNombre = $state('');
	let lugarDir = $state('');
	let sinLugar = $state(false);
	/** @type {number[]} */ let aplicantes = $state([]);
	/** @type {{ name: string, email: string }[]} */ let evaluadores = $state([]);
	let otroNombre = $state('');
	let otroEmail = $state('');
	/** @type {string[]} */ let logistica = $state([]);
	let otraNecesidad = $state('');
	/** @type {string[]} */ let extras = $state([]);

	/** @type {HTMLElement | undefined} */ let caja = $state();
	/** @type {HTMLElement | undefined} */ let opciones = $state();
	/** @type {HTMLFormElement | undefined} */ let formCrear = $state();
	/** @type {Element | null} */ let foco = null;

	const esc = (/** @type {string} */ s) => String(s).replace(/[&<>"]/g, (c) => /** @type {any} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
	const bajar = () => tick().then(() => caja?.scrollTo({ top: caja.scrollHeight, behavior: REDUCE ? 'auto' : 'smooth' }));
	const enfocar = () => tick().then(() => /** @type {HTMLElement | null | undefined} */ (opciones?.querySelector('input:not([type=checkbox]), button, select'))?.focus({ preventScroll: true }));

	/** @param {string} html @param {boolean} [wide] */
	async function di(html, wide = false) {
		msgs.push({ who: 'bot', typing: true });
		bajar();
		await new Promise((r) => setTimeout(r, REDUCE ? 0 : 480));
		msgs[msgs.length - 1] = { who: 'bot', html, wide };
		bajar();
	}
	/** @param {string} text */
	function yo(text) { msgs.push({ who: 'you', text }); bajar(); }
	/** @param {''|'region'|'ciudad'|'fechas'|'lugar'|'aplicantes'|'evaluadores'|'logistica'|'resumen'|'creando'} p */
	function preguntar(p) { err = ''; paso = p; bajar(); enfocar(); }

	onMount(() => {
		foco = document.activeElement;
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); cerrar(); } };
		addEventListener('keydown', esc, true);
		empezar();
		return () => removeEventListener('keydown', esc, true);
	});
	function cerrar() { onCerrar(); /** @type {HTMLElement | null} */ (foco)?.focus?.({ preventScroll: true }); }

	async function empezar() {
		msgs = []; paso = ''; region = ''; pais = ''; ciudad = ''; desde = ''; hasta = ''; lugarNombre = ''; lugarDir = ''; sinLugar = false;
		aplicantes = []; evaluadores = []; logistica = LOGI.filter((l) => l !== 'Traducción'); extras = [];
		await di(`${nombre ? t('Hola, {nombre}.', { nombre: esc(nombre) }) : t('Hola.')} ${t('Vamos a organizar una nueva <b>evaluación presencial</b>. Te hago unas preguntas cortas; en cada una puedes elegir una sugerencia o <b>escribir lo que corresponda</b>. Al final la dejo creada como borrador, con su cronograma, checklist, aplicantes, evaluadores y logística.')}`);
		await di(t('¿En qué subregión será?'));
		preguntar('region');
	}

	// ---------- 1. región ----------
	/** @param {string} id */
	async function elegirRegion(id) {
		region = id; yo(t(RG[id].name)); paso = '';
		pais = paisesDe(id)[0];
		await di(t('¿En qué ciudad? Elige una sugerencia de {region} o escribe cualquier ciudad, con su país.', { region: t(RG[id].name) }));
		preguntar('ciudad');
	}
	const paisesDe = (/** @type {string} */ r) => Object.entries(COUNTRY_REGION).filter(([, x]) => x === r).map(([c]) => c);
	/** sugerencias: las ciudades donde ya hubo evaluaciones en la región y las del catálogo */
	const sugCiudades = $derived.by(() => {
		if (!region) return [];
		/** @type {Map<string, { ci: string, co: string }>} */
		const m = new Map();
		for (const e of eventos) if (e.region_id === region) m.set(`${e.city}|${e.country}`, { ci: e.city, co: e.country });
		for (const [co, cs] of Object.entries(RG[region].cities)) for (const ci of Object.keys(cs)) m.set(`${ci}|${co}`, { ci, co });
		return [...m.values()].slice(0, 8);
	});
	/** @param {string} ci @param {string} co */
	async function elegirCiudad(ci, co) {
		ci = ci.trim();
		if (!ci) { err = t('Escribe la ciudad o elige una de arriba.'); return; }
		ciudad = ci; pais = co; yo(`${ci}, ${t(co)}`); paso = '';
		await di(t('¿Qué fechas? Puedes usar una sugerencia o elegir las fechas exactas en el calendario. Lo ideal es planificarla con unos <b>6 meses</b> de anticipación, y suele durar <b>2 días</b>.'));
		preguntar('fechas');
	}

	// ---------- 2. fechas ----------
	/** jueves y viernes a 5, 6 y 7 meses */
	const sugFechas = $derived([5, 6, 7].map((m) => {
		const d = D(hoy); d.setUTCMonth(d.getUTCMonth() + m);
		while (d.getUTCDay() !== 4) d.setUTCDate(d.getUTCDate() + 1);
		const f = new Date(d); f.setUTCDate(f.getUTCDate() + 1);
		return { a: iso(d), b: iso(f), m };
	}));
	function alCambiarDesde() { if (desde && (!hasta || hasta < desde)) { const n = D(desde); n.setUTCDate(n.getUTCDate() + 1); hasta = iso(n); } }
	/** @param {string} a @param {string} b */
	async function elegirFechas(a, b) {
		if (!a) { err = t('Elige la fecha de inicio.'); return; }
		b ||= a;
		if (b < a) { err = t('La fecha de fin no puede ser anterior a la de inicio.'); return; }
		if (a < hoy) { err = t('La fecha de inicio ya pasó.'); return; }
		desde = a; hasta = b; yo(rangeTxt(a, b)); paso = '';
		const n = diasA(a);
		if (n < 120) await di(t('Ojo: faltan <b>{n} días</b>. Con menos de 4 meses el cronograma queda apretado; lo marco en el resumen.', { n }));
		await di(t('¿Ya tienes el lugar? Puede ser una <b>iglesia</b>, un <b>hotel</b>, un <b>local alquilado</b>, un <b>centro de retiros</b> u otro. Elige el tipo y escribe el nombre y la dirección, o sigue sin él y lo completas después.'));
		preguntar('lugar');
	}

	// ---------- 3. lugar ----------
	/** @param {boolean} saltar */
	async function elegirLugar(saltar) {
		if (!saltar && !lugarNombre.trim()) { err = t('Escribe el nombre del lugar, o elige «Todavía no».'); return; }
		sinLugar = saltar;
		yo(saltar ? t('Todavía no') : `${t(LUGAR[/** @type {keyof typeof LUGAR} */ (lugarTipo)])} · ${lugarNombre.trim()}${lugarDir.trim() ? `, ${lugarDir.trim()}` : ''}`);
		paso = '';
		const listos = enAss.filter((p) => p.assessment_step === 3);
		const faltan = enAss.length - listos.length;
		aplicantes = listos.map((p) => p.id);
		await di(`${t(listos.length === 1 ? 'Encontré <b>{n}</b> aplicante en «Pronto para evaluación presencial»' : 'Encontré <b>{n}</b> aplicantes en «Pronto para evaluación presencial»', { n: listos.length })} ${t(faltan === 1 ? 'y <b>{n}</b> que todavía está completando formularios.' : 'y <b>{n}</b> que todavía están completando formularios.', { n: faltan })} ${t('Marqué los que ya están listos y puse primero los de {region}. ¿A quiénes invitamos?', { region: t(RG[region].name) })}`);
		preguntar('aplicantes');
	}

	// ---------- 4. aplicantes ----------
	const enAss = $derived(candidatos.filter((p) => p.stage === 'ass')
		.sort((a, b) => Number(b.region_id === region) - Number(a.region_id === region) || (b.assessment_step ?? 0) - (a.assessment_step ?? 0) || a.last_name.localeCompare(b.last_name)));
	async function confirmarAplicantes() {
		const nombres = enAss.filter((p) => aplicantes.includes(p.id)).map((p) => p.first_name);
		yo(nombres.length ? nombres.join(', ') : t('Ninguno por ahora'));
		paso = '';
		await di(t('¿Quiénes serán los evaluadores? Recomiendo <b>al menos 3</b>. Son pastores miembros activos de la red; los que todavía no tienen acceso a la app quedan invitados (entran con ese email). Si falta alguno en la lista, agrégalo abajo.'));
		preguntar('evaluadores');
	}

	// ---------- 5. evaluadores ----------
	/** quienes ya fueron evaluadores en otras evaluaciones (el email más reciente) */
	const conocidos = $derived.by(() => {
		/** @type {Map<string, { name: string, email: string, veces: number }>} */
		const m = new Map();
		for (const e of [...eventos].sort((a, b) => a.start_date.localeCompare(b.start_date)))
			for (const v of e.evaluators ?? []) {
				const k = v.name.trim().toLowerCase();
				const x = m.get(k) ?? { name: v.name.trim(), email: '', veces: 0 };
				x.veces++; if (v.email) x.email = v.email; m.set(k, x);
			}
		return [...m.values()].sort((a, b) => b.veces - a.veces || a.name.localeCompare(b.name));
	});
	const tieneAcceso = (/** @type {string} */ email) => !!email && conAcceso.includes(email.toLowerCase());
	const elegido = (/** @type {string} */ n) => evaluadores.some((v) => v.name.toLowerCase() === n.toLowerCase());
	/** @param {{ name: string, email: string }} v */
	function alternar(v) { evaluadores = elegido(v.name) ? evaluadores.filter((x) => x.name.toLowerCase() !== v.name.toLowerCase()) : [...evaluadores, { name: v.name, email: v.email }]; }
	function agregarOtro() {
		const n = otroNombre.trim(), e = otroEmail.trim().toLowerCase();
		if (!n) { err = t('Escribe el nombre del evaluador.'); return; }
		if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { err = t('Revisa el email: parece incompleto.'); return; }
		if (!elegido(n)) evaluadores = [...evaluadores, { name: n, email: e }];
		otroNombre = ''; otroEmail = ''; err = '';
	}
	const otros = $derived(evaluadores.filter((v) => !conocidos.some((c) => c.name.toLowerCase() === v.name.toLowerCase())));
	async function confirmarEvaluadores() {
		if (otroNombre.trim()) agregarOtro();
		yo(evaluadores.length ? evaluadores.map((v) => v.name.replace(/^Pr\.?\s+/i, '')).join(', ') : t('Ninguno por ahora'));
		paso = '';
		await di(t('¿Qué tienes que resolver de logística? Agrega abajo lo que no esté en la lista (por ejemplo, visas).'));
		preguntar('logistica');
	}

	// ---------- 6. logística ----------
	function agregarNecesidad() {
		const n = otraNecesidad.trim();
		if (n && !logistica.includes(n)) { extras = [...extras, n]; logistica = [...logistica, n]; }
		otraNecesidad = '';
	}
	async function verResumen() {
		if (otraNecesidad.trim()) agregarNecesidad();
		yo(logistica.length ? logistica.map((x) => t(x)).join(', ') : t('Nada por ahora'));
		paso = '';
		await di(resumenHtml(), true);
		preguntar('resumen');
	}

	/** §9: cronograma hacia atrás (el mismo que muestra el detalle) */
	function mover(/** @type {string} */ s, /** @type {number} */ meses, dias = 0) { const d = D(s); d.setUTCMonth(d.getUTCMonth() + meses); d.setUTCDate(d.getUTCDate() + dias); return iso(d); }
	const fCorta = (/** @type {Date} */ d) => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
	const avisos = $derived.by(() => {
		const w = [];
		if (desde && diasA(desde) < 120) w.push(t('Faltan menos de 4 meses: algunos pasos del cronograma ya quedaron atrasados.'));
		if (evaluadores.length < 3) w.push(t(evaluadores.length === 0 ? 'Hay ningún evaluador: se recomiendan al menos 3.' : evaluadores.length === 1 ? 'Hay solo 1 evaluador: se recomiendan al menos 3.' : 'Hay solo {n} evaluadores: se recomiendan al menos 3.', { n: evaluadores.length }));
		const sin = evaluadores.filter((v) => !tieneAcceso(v.email));
		if (sin.length) w.push(`${t('Sin acceso a la app todavía: {nombres}.', { nombres: sin.map((v) => v.name).join(', ') })} ${sin.some((v) => !v.email) ? t('A quienes no tienen email cargado hay que invitarlos a mano.') : t('Quedan invitados con su email.')}`);
		if (!aplicantes.length) w.push(t('Todavía no hay aplicantes.'));
		if (sinLugar) w.push(t('Falta definir el lugar.'));
		return w;
	});
	function resumenHtml() {
		const hitos = [[mover(desde, -6), t('Selección de aplicantes')], [mover(desde, -2), t('Formularios, entrevista e invitación a aplicantes')], [mover(desde, -1), t('Email a aplicantes y paquete para evaluadores')], [mover(desde, 0, -14), t('Recordatorio semanas antes')], [desde, t('Evaluación presencial')], [mover(hasta, 0, 14), t('Informe, recomendación y condiciones')], [mover(hasta, 1), t('Email «Reporte» a un mes')]];
		const prox = hitos.filter(([d]) => d >= hoy);
		return `<div class="sum"><div class="eyebrow">${t('Resumen · borrador')}</div><h4>${esc(ciudad)}, ${esc(t(pais))} · ${rangeTxt(desde, hasta)}</h4>
			<div class="k">${t('Lugar')}</div><ul><li>${sinLugar ? t('A definir') : `${t(LUGAR[/** @type {keyof typeof LUGAR} */ (lugarTipo)])} · ${esc(lugarNombre.trim())}${lugarDir.trim() ? `, ${esc(lugarDir.trim())}` : ''}`}</li></ul>
			<div class="k">${t('Personas')}</div><ul><li>${t(aplicantes.length === 1 ? '1 aplicante' : '{n} aplicantes', { n: aplicantes.length })} · ${t(evaluadores.length === 1 ? '1 evaluador' : '{n} evaluadores', { n: evaluadores.length })}</li></ul>
			<div class="k">${t('Cronograma')}</div><ul>${prox.map(([d, h]) => `<li>${fCorta(D(d))} · ${h}</li>`).join('')}</ul>
			<div class="k">${t('Logística a resolver')}</div><ul>${logistica.length ? logistica.map((x) => `<li>${esc(t(x))}</li>`).join('') : `<li>${t('Nada por ahora')}</li>`}</ul>
			${avisos.length ? `<div class="k" style="color:var(--danger)">${t('A tener en cuenta')}</div><ul>${avisos.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</div>`;
	}

	const datos = $derived(JSON.stringify({
		country: pais, city: ciudad, start_date: desde, end_date: hasta,
		venue_type: sinLugar ? null : lugarTipo, venue_name: sinLugar ? null : lugarNombre.trim(), venue_address: sinLugar ? null : lugarDir.trim() || null,
		applicants: aplicantes, evaluators: evaluadores, logistica
	}));
	function crear() { yo(t('Crear evaluación presencial')); paso = 'creando'; formCrear?.requestSubmit(); }
	const alEnviar = () => async (/** @type {any} */ { result, update }) => {
		if (result.type === 'redirect') { await update(); onCerrar(); return; }
		paso = 'resumen';
		await di(t('No pude crearla: {e}. Revisa y vuelve a intentar.', { e: esc(result.data?.error ?? t('error desconocido')) }));
	};
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div id="bot" class="open" aria-hidden="false" onclick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
	<div class="bot-card" role="dialog" aria-modal="true" aria-labelledby="bot-title">
		<div class="bot-head">
			<span class="bot-av" aria-hidden="true"></span>
			<div style="flex:1"><div id="bot-title" style="font-weight:700">{t('Asistente de evaluaciones presenciales')}</div><div style="font-size:12px;color:var(--muted)">{t('Te guía paso a paso · no usa IA')}</div></div>
			<button class="close" aria-label={t('Cerrar asistente')} onclick={cerrar}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
		</div>

		<div class="bot-msgs" bind:this={caja} aria-live="polite">
			{#each msgs as m, i (i)}
				{#if m.typing}<div class="msg bot typing" aria-label={t('Escribiendo')}><i></i><i></i><i></i></div>
				{:else if m.who === 'bot'}<div class="msg bot" class:wide={m.wide}>{@html m.html}</div>
				{:else}<div class="msg you">{m.text}</div>{/if}
			{/each}
		</div>

		{#if paso}
			<div class="bot-opts" bind:this={opciones}>
				{#if paso === 'region'}
					{#each REGIONS as r (r.id)}<button type="button" class="opt" onclick={() => elegirRegion(r.id)}>{t(r.name)}</button>{/each}

				{:else if paso === 'ciudad'}
					<div class="bot-sugg">{#each sugCiudades as s (s.ci + s.co)}<button type="button" class="opt" onclick={() => elegirCiudad(s.ci, s.co)}>{s.ci}, {t(s.co)}</button>{/each}</div>
					<form class="bot-form" onsubmit={(e) => { e.preventDefault(); elegirCiudad(ciudad, pais); }}>
						<select class="field" aria-label={t('País')} bind:value={pais}>{#each paisesDe(region) as c (c)}<option value={c}>{t(c)}</option>{/each}</select>
						<input class="field" placeholder={t('O escribe cualquier otra ciudad')} aria-label={t('Ciudad')} autocomplete="off" bind:value={ciudad} />
						<button class="opt primary" type="submit">{t('Continuar')}</button>
					</form>

				{:else if paso === 'fechas'}
					<div class="bot-sugg">{#each sugFechas as s (s.a)}<button type="button" class="opt" onclick={() => elegirFechas(s.a, s.b)}>{rangeTxt(s.a, s.b)} · {t('en {n} meses', { n: s.m })}</button>{/each}</div>
					<form class="bot-form" onsubmit={(e) => { e.preventDefault(); elegirFechas(desde, hasta); }}>
						<label class="bot-date">{t('Desde')}<input class="field" type="date" min={hoy} bind:value={desde} onchange={alCambiarDesde} /></label>
						<label class="bot-date">{t('Hasta')}<input class="field" type="date" min={desde || hoy} bind:value={hasta} /></label>
						<button class="opt primary" type="submit">{t('Continuar')}</button>
					</form>

				{:else if paso === 'lugar'}
					<div class="bot-sugg" role="group" aria-label={t('Tipo de lugar')}>
						{#each Object.entries(LUGAR) as [k, nm] (k)}<button type="button" class="opt" class:primary={lugarTipo === k} aria-pressed={lugarTipo === k} onclick={() => (lugarTipo = k)}>{t(nm)}</button>{/each}
					</div>
					<form class="bot-form" onsubmit={(e) => { e.preventDefault(); elegirLugar(false); }}>
						<input class="field" placeholder={t('Nombre del lugar')} aria-label={t('Nombre del lugar')} autocomplete="off" bind:value={lugarNombre} />
						<input class="field" placeholder={t('Dirección (opcional)')} aria-label={t('Dirección')} autocomplete="off" bind:value={lugarDir} />
						<button class="opt primary" type="submit">{t('Continuar')}</button>
						<button class="opt" type="button" onclick={() => elegirLugar(true)}>{t('Todavía no')}</button>
					</form>

				{:else if paso === 'aplicantes'}
					<div class="pick">
						{#each enAss as p (p.id)}
							<label><input type="checkbox" value={p.id} bind:group={aplicantes} /><span>{p.first_name} {p.last_name}</span>
								<small>{p.city}{p.region_id !== region ? ` · ${RG[p.region_id]?.name ? t(RG[p.region_id].name) : ''}` : ''} · {p.assessment_step === 3 ? t('listo') : t(ASS_STEPS[(p.assessment_step ?? 1) - 1]).toLowerCase()}</small></label>
						{:else}<p class="empty-note">{t('No hay nadie en Assessment ahora. Puedes agregarlos después desde la evaluación.')}</p>{/each}
					</div>
					<button type="button" class="opt primary" onclick={confirmarAplicantes}>{aplicantes.length ? t('Continuar con {n}', { n: aplicantes.length }) : t('Continuar')}</button>

				{:else if paso === 'evaluadores'}
					<div class="pick">
						{#each conocidos as v (v.name)}
							<label><input type="checkbox" checked={elegido(v.name)} onchange={() => alternar(v)} /><span>{v.name}</span>
								<small>{tieneAcceso(v.email) ? t('Con acceso a la app') : v.email ? t('Sin acceso todavía') : t('Falta su email')} · {t(v.veces === 1 ? '1 evaluación' : '{n} evaluaciones', { n: v.veces })}</small></label>
						{/each}
						{#each otros as v (v.name)}
							<label><input type="checkbox" checked onchange={() => alternar(v)} /><span>{v.name}</span><small>{v.email || t('sin email')} · {t('nuevo')}</small></label>
						{/each}
					</div>
					<form class="bot-form" onsubmit={(e) => { e.preventDefault(); agregarOtro(); }}>
						<input class="field" placeholder={t('Otro evaluador: nombre')} aria-label={t('Nombre de otro evaluador')} autocomplete="off" bind:value={otroNombre} />
						<input class="field" type="email" placeholder={t('Su email (para darle acceso)')} aria-label={t('Email de otro evaluador')} autocomplete="off" bind:value={otroEmail} />
						<button class="opt" type="submit">{t('Agregar')}</button>
					</form>
					<button type="button" class="opt primary" onclick={confirmarEvaluadores}>{evaluadores.length ? t('Continuar con {n}', { n: evaluadores.length }) : t('Continuar')}</button>

				{:else if paso === 'logistica'}
					<div class="pick">
						{#each [...LOGI, ...extras] as l (l)}<label><input type="checkbox" value={l} bind:group={logistica} /><span>{t(l)}</span></label>{/each}
					</div>
					<form class="bot-form" onsubmit={(e) => { e.preventDefault(); agregarNecesidad(); }}>
						<input class="field" placeholder={t('Otra necesidad (opcional)')} aria-label={t('Otra necesidad')} autocomplete="off" bind:value={otraNecesidad} />
						<button class="opt" type="submit">{t('Agregar')}</button>
					</form>
					<button type="button" class="opt primary" onclick={verResumen}>{t('Ver resumen')}</button>

				{:else if paso === 'resumen'}
					<button type="button" class="opt primary" onclick={crear}>{t('Crear evaluación presencial')}</button>
					<button type="button" class="opt" onclick={empezar}>{t('Empezar de nuevo')}</button>

				{:else if paso === 'creando'}
					<p class="empty-note" role="status">{t('Creando la evaluación…')}</p>
				{/if}
				{#if err}<p class="bot-err" role="alert">{err}</p>{/if}
			</div>
		{/if}
		<form method="POST" action="?/asistente" bind:this={formCrear} use:enhance={alEnviar} hidden><input type="hidden" name="datos" value={datos} /></form>
	</div>
</div>

<style>
	.bot-av { background-image: url(/marca/Circle-Barley.png) !important; }
	.bot-opts > .opt.primary { margin-top: 4px; }
	.bot-opts :global(.pick) { max-height: 260px; overflow-y: auto; }
	.opt { min-height: 40px; }
	.bot-form :global(.field) { font-size: 16px; }
</style>
