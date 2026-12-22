<script>
	import { onMount, tick } from 'svelte';
	import { sb } from '#lib/supabase-browser.js';
	import { STAGES, ST, RG, ASS_STEPS, OWNER, FORM_LBL, FORM_CLS } from '#lib/catalog.js';
	import { D, dueChip, fmt, fmtYear, initials, shortName, today, rangeTxt, daysTo } from '#lib/format.js';
	import { closeFicha, openFicha, openIglesia, toast } from '#lib/ui.svelte.js';
	import { downloadPDF } from '#lib/pdf.js';
	import FichaAcciones from './FichaAcciones.svelte';
	import FichaEmail from './FichaEmail.svelte';
	import FichaDocumentos from './FichaDocumentos.svelte';
	import Conversacion from './Conversacion.svelte';
	import { LINKS } from '#lib/emails-ficha.js';
	import { linkWhatsApp } from '#lib/whatsapp.js';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { alertasDe, TIPOS, textoAlerta } from '#lib/alertas.js';
	import { t, lang } from '#lib/i18n.svelte.js';

	/** @type {{ id: number, caps: { seesPrivate: boolean, admin: boolean, team: boolean, seguimiento?: boolean } }} */
	let { id, caps } = $props();

	/** @type {any} */ let p = $state(null);
	/** @type {any} */ let priv = $state(null);
	// Confidencial: solo el administrador (la base lo vuelve a revisar). Una nota por línea al editar
	/** @type {string[]} */ let conf = $state([]);
	let confEditando = $state(false);
	let confTexto = $state('');
	/** @type {any[]} */ let forms = $state([]);
	/** @type {any[]} */ let events = $state([]);
	/** @type {any[]} */ let co = $state([]);
	/** @type {any[]} */ let peers = $state([]);
	/** @type {any} */ let evalInfo = $state(null);
	let err = $state('');
	let qtab = $state('call');
	let open = $state(false);

	/** @type {HTMLElement | undefined} */ let card = $state();
	/** @type {Element | null} */ let lastFocus = null;

	const REC = { recommended: 'Recomendado', recommended_with_conditions: 'Recomendado con condiciones', not_recommended: 'No recomendado' };
	const ASS_TYPE = { planter: 'Plantador', existing_church: 'Iglesia existente', cross_cultural: 'Plantador transcultural', established_church: 'Iglesia establecida' };
	const QTABS = [{ id: 'call', name: 'Próxima llamada', k: 'questions_call' }, { id: 'forms', name: 'Formularios de aclaración', k: 'questions_forms' }, { id: 'eval', name: 'Evaluación presencial', k: 'questions_eval' }];

	async function load(/** @type {number} */ pid) {
		p = null; priv = null; conf = []; confEditando = false; err = '';
		const c = sb();
		const { data, error } = await c.from('people')
			.select('*, church:churches(id, name, kind, autos, member_on, address_text, address_lat, phone, website, social, launch_date, member_since), cohort:cohorts(name, year, mentor_name)')
			.eq('id', pid).maybeSingle();
		if (error || !data) { err = t('No encontramos esta ficha o no tienes acceso a ella.'); return; }
		p = data;
		const [f, e, pr, cp, pe, ev, cf] = await Promise.all([
			c.from('person_forms').select('form, status').eq('person_id', pid),
			c.from('person_events').select('occurred_on, kind, summary').eq('person_id', pid).order('occurred_on', { ascending: false }).limit(12),
			caps.seesPrivate ? c.from('person_private').select('*').eq('person_id', pid).maybeSingle() : Promise.resolve({ data: null }),
			data.church_id ? c.from('people').select('id, first_name, last_name').eq('church_id', data.church_id).neq('id', pid).not('stage', 'is', null) : Promise.resolve({ data: [] }),
			data.cohort_id ? c.from('people').select('id, first_name, last_name, stage').eq('cohort_id', data.cohort_id).neq('id', pid).limit(5) : Promise.resolve({ data: [] }),
			c.from('assessment_event_applicants').select('recommendation, event:assessment_events(city, country, start_date, end_date, status)').eq('person_id', pid),
			caps.seguimiento ? c.from('person_confidential').select('notas').eq('person_id', pid).maybeSingle() : Promise.resolve({ data: null })
		]);
		forms = f.data ?? []; events = e.data ?? []; priv = pr.data; conf = cf.data?.notas ?? []; co = cp.data ?? []; peers = pe.data ?? [];
		const evs = (ev.data ?? []).filter((x) => x.event).sort((a, b) => /** @type {any} */ (b.event).start_date.localeCompare(/** @type {any} */ (a.event).start_date));
		evalInfo = evs[0] ?? null;
	}

	onMount(() => {
		lastFocus = document.activeElement;
		requestAnimationFrame(() => (open = true));
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
		addEventListener('keydown', esc, true);
		return () => removeEventListener('keydown', esc, true);
	});
	$effect(() => { load(id).then(() => tick()).then(() => /** @type {HTMLElement | null | undefined} */ (card?.querySelector('.close'))?.focus({ preventScroll: true })); });

	function close() {
		open = false;
		setTimeout(() => { closeFicha(); /** @type {HTMLElement | null} */ (lastFocus)?.focus?.({ preventScroll: true }); }, 250);
	}

	// Focus dentro de la ficha mientras está abierta
	/** @param {KeyboardEvent} e */
	function trap(e) {
		if (e.key !== 'Tab' || !card) return;
		const f = [...card.querySelectorAll('button, a[href], [tabindex="0"]')].filter((x) => !(/** @type {HTMLElement} */ (x).hidden));
		if (!f.length) return;
		const first = /** @type {HTMLElement} */ (f[0]), last = /** @type {HTMLElement} */ (f.at(-1));
		if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
		else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
	}

	const s = $derived(p?.stage ? ST[p.stage] : null);
	// seguimiento del coordinador (próxima acción, alertas, último contacto): solo el administrador (PRODUCT.md §3)
	const seg = $derived(!!caps.seguimiento);
	const alertas = $derived(p && seg ? alertasDe(p, new Date(), page.data.vacaciones) : []);
	const idx = $derived(p?.stage ? STAGES.findIndex((x) => x.id === p.stage) : -1);
	const o = $derived(p ? OWNER[/** @type {keyof typeof OWNER} */ (p.action_owner)] : null);
	const due = $derived(dueChip(p?.due_date));
	const age = $derived(p?.birth_date ? Math.floor((today().getTime() - /** @type {Date} */ (D(p.birth_date)).getTime()) / (365.25 * 864e5)) : null);
	const launch = $derived(p?.church?.launch_date ?? null);
	const hasForms = $derived(forms.some((f) => f.status === 'approved'));
	const wa = $derived(linkWhatsApp(p?.whatsapp, p?.country));
	const lastContact = $derived(p?.last_contact_on ? -(/** @type {number} */ (daysTo(p.last_contact_on))) : null);

	/** @param {string | null} d */
	function anniv(d) {
		const x = D(d); const hoy = today();
		if (!x || x > hoy) return '—';
		const next = new Date(x); next.setUTCFullYear(hoy.getUTCFullYear());
		if (next < hoy) next.setUTCFullYear(hoy.getUTCFullYear() + 1);
		const yrs = next.getUTCFullYear() - x.getUTCFullYear();
		return yrs === 1 ? t('1 año el {d}', { d: fmt.format(next) }) : t('{n} años el {d}', { n: yrs, d: fmt.format(next) });
	}
	/** @param {Record<string,string>} o */
	const links = (o) => Object.entries(o ?? {}).filter(([, v]) => v);
	const NET = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', youtube: 'YouTube', web: 'Web', tiktok: 'TikTok', x: 'X' };

	function soon() { toast(t('Esta acción llega en una próxima entrega.')); }

	// ---------- Pipeline Dashboard y salidas (solo admin; la base lo vuelve a revisar) ----------
	const DASH = { si: 'Va al Pipeline Dashboard', todavia: 'Todavía no está en el Pipeline Dashboard', anciano: 'Anciano de su iglesia · no va al Dashboard' };
	const DASH_CORTO = { si: 'Va al Dashboard', todavia: 'Todavía no', anciano: 'Anciano de su iglesia' };
	const SALIDA = { paused: 'en pausa', not_recommended: 'no recomendado', former_member: 'transición / ex pastor', archived: 'abandonó el pipeline' };
	const MOTIVOS = { abandono: 'Abandonó el pipeline', transicion: 'Transición / ex pastor', establecida: 'Pasó a miembro de iglesia establecida', pausa: 'En pausa', no_recomendado: 'No recomendado' };
	let guardando = $state(false);
	let emailAbierto = $state(false);
	let chatAbierto = $state(false);
	let invitando = $state(false);
	async function invitar() {
		invitando = true;
		const { data: r, error } = await sb().rpc('invitar_plantador', { p_person: p.id });
		invitando = false;
		if (error) { toast(error.message); return; }
		toast(r === 'vinculada' ? t('Listo: ya tiene acceso con su cuenta.') : t('Invitación creada para {email}. Mándale el email «Tu acceso a la app».', { email: p.email }));
		await load(p.id);
	}
	async function guardarConf() {
		const notas = confTexto.split('\n').map((x) => x.trim()).filter(Boolean);
		guardando = true;
		const { error } = await sb().from('person_confidential').upsert({ person_id: p.id, notas, updated_at: new Date().toISOString() });
		guardando = false;
		if (error) { toast(t('No se pudo guardar: {e}', { e: error.message })); return; }
		conf = notas; confEditando = false; toast(t('Guardado.'));
	}
	let cuenta = $state('');
	$effect(() => { id; emailAbierto = false; chatAbierto = false; });
	onMount(() => { sb().auth.getUser().then(({ data: u }) => (cuenta = u.user?.email ?? '')); });
	/** @type {''|'accion'|'etapa'|'datos'} */
	let modo = $state('');
	/** Abre o cierra un formulario de Acciones y cierra los paneles de email y mensajes */
	/** @param {'accion'|'etapa'|'datos'} m */
	function abrirForm(m) {
		modo = modo === m ? '' : m;
		if (modo) { emailAbierto = false; chatAbierto = false; }
	}
	let salidaAbierta = $state(false);
	let motivo = $state('abandono');
	let fechaSalida = $state(new Date().toISOString().slice(0, 10));
	let nota = $state('');
	let etapaVuelta = $state('rec');
	$effect(() => { if (p) { etapaVuelta = p.stage ?? 'rec'; motivo = p.stage ? 'abandono' : 'transicion'; } });

	/** @param {string} v */
	async function setDashboard(v) {
		guardando = true;
		const { error } = await sb().from('people').update({ dashboard: v }).eq('id', p.id);
		guardando = false;
		if (error) { toast(t('No se pudo guardar: {e}', { e: error.message })); return; }
		p = { ...p, dashboard: v };
		toast(v === 'si' ? t('Va al Dashboard: en la próxima sincronización aparece para agregar al Sheet.') : t('Guardado.'));
	}
	// ---------- las 3 autos (PRODUCT.md §4.1) ----------
	const AUTOS = [['sustentable', 'Autosustentable'], ['gobernada', 'Autogobernada'], ['replicante', 'Autorreplicante']];
	let autoAbierta = $state('');
	let autoNota = $state('');
	const autos = $derived(/** @type {Record<string, { fecha: string, nota: string | null }>} */ (p?.church?.autos ?? {}));
	const verAutos = $derived(!!p?.church && (p.stage === 'c2' || (p.church.kind === 'established' && Object.keys(autos).length > 0)));
	/** @param {string} k @param {boolean} cumplida */
	async function marcarAuto(k, cumplida) {
		guardando = true;
		const { data: r, error } = await sb().rpc('marcar_auto', { p_church: p.church.id, p_auto: k, p_cumplida: cumplida, p_nota: cumplida ? autoNota.trim() || null : null });
		guardando = false;
		if (error) { toast(error.message); return; }
		autoAbierta = ''; autoNota = '';
		toast(r === 'establecida' ? t('¡Cumplió las 3 autos! La iglesia pasó a establecida y sus pastores salieron del pipeline.')
			: r === 'cohort2' ? t('Se desmarcó: la iglesia volvió a Cohort 2.') : t('Guardado.'));
		await load(p.id);
		if (r !== 'ok') await invalidateAll();
	}

	// ---------- fecha de membresía de la iglesia (Notion «Fecha miembro A29») ----------
	let editFecha = $state(false);
	let fechaMiembro = $state('');
	async function guardarFechaMiembro() {
		guardando = true;
		const { error } = await sb().rpc('fijar_fecha_miembro', { p_church: p.church.id, p_fecha: fechaMiembro });
		guardando = false;
		if (error) { toast(error.message); return; }
		editFecha = false;
		toast(t('Fecha de membresía guardada. Llega a Notion en la próxima sincronización.'));
		await load(p.id);
		await invalidateAll();
	}

	/** @param {string} m */
	async function salida(m) {
		guardando = true;
		const { error } = await sb().rpc('registrar_salida', { p_person: p.id, p_motivo: m, p_fecha: m === 'volver' ? new Date().toISOString().slice(0, 10) : fechaSalida, p_nota: m === 'volver' ? null : nota.trim() || null, p_etapa: m === 'volver' ? etapaVuelta : null });
		guardando = false;
		if (error) { toast(error.message); return; }
		salidaAbierta = false; nota = '';
		toast(m === 'volver' ? t('Volvió al pipeline.') : m === 'establecida' ? t('Pasó a miembro de iglesia establecida.') : t('Salida guardada. Queda en el Archivo.'));
		await load(p.id);
	}

	function downloadSummary() {
		if (!p || !priv) return;
		/** @type {import('#lib/pdf.js').Block[]} */
		const B = [{ t: 'meta', s: `${p.city}, ${t(p.country)} · ${s ? t(s.name) : t('Fuera del pipeline')} · ${t('generado el {d}', { d: fmtYear.format(today()) })}` }];
		if (priv.bio_summary) B.push({ t: 'h2', s: t('Resumen biográfico') }, { t: 'p', s: priv.bio_summary });
		const list = (/** @type {string} */ h, /** @type {string[]} */ a) => { if (a?.length) B.push({ t: 'h2', s: h }, ...a.map((x) => /** @type {const} */ ({ t: 'li', s: x }))); };
		list(t('Lo más relevante de sus formularios'), priv.form_highlights);
		list(t('Fortalezas'), priv.strengths);
		list(t('Áreas de crecimiento'), priv.growth_areas);
		for (const q of QTABS) if (priv[q.k]?.length) B.push({ t: 'h2', s: t('Preguntas · {tab}', { tab: t(q.name) }) }, ...priv[q.k].map((/** @type {string} */ x, /** @type {number} */ i) => /** @type {const} */ ({ t: 'ol', s: x, n: i + 1 })));
		const name = `${p.first_name} ${p.last_name}`;
		downloadPDF(`${lang() === 'en' ? 'summary' : 'resumen'}-${name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')}.pdf`, name, t('Resumen confidencial · solo equipo'), B,
			t('ACTS 29 AMÉRICA LATINA'), p.is_example ? t('Confidencial · uso interno de Acts 29 América Latina · datos de ejemplo') : t('Confidencial · uso interno de Acts 29 América Latina'), t('Página'), t('de'));
		toast(t('Se descargó el resumen en PDF.'));
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div id="ficha" class:open aria-hidden="false" onclick={(e) => { if (e.target === e.currentTarget) close(); }} onkeydown={trap}>
	<div class="f-card" role="dialog" aria-modal="true" aria-labelledby="f-name" bind:this={card}>
		{#if err}
			<div class="ficha-loading"><p>{err}</p><button class="btn ghost close" style="margin-top:16px" onclick={close}>{t('Cerrar')}</button></div>
		{:else if !p}
			<div class="ficha-loading" role="status">{t('Cargando la ficha…')}<button class="close" aria-label={t('Cerrar ficha')} onclick={close} style="position:absolute;top:14px;right:14px"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div>
		{:else}
			<div class="f-hero">
				<span class="av" style="background:{s?.hex ?? '#BD9555'}"><span style="color:var(--deep)">{initials(p)}</span></span>
				<div>
					<div class="eyebrow">{RG[p.region_id] ? t(RG[p.region_id].name) : ''} · {s ? t(s.name) : (p.church?.kind ? t('Pastor de iglesia miembro') : t('Fuera del pipeline'))}</div>
					<h2 class="bebas" id="f-name">{p.first_name} {p.last_name}</h2>
					<div class="meta">{p.city}, {t(p.country)}{age ? ' · ' + t('{n} años', { n: age }) : ''}{p.spouse_name ? ' · ' + t('esposa: {name}', { name: p.spouse_name }) : ''}</div>
					{#if p.is_example}<span class="tag">{t('Ficha de ejemplo · datos inventados')}</span>{/if}
				</div>
				<button class="close" aria-label={t('Cerrar ficha')} onclick={close}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
			</div>

			{#if s}
				<div class="track">
					<ol>
						<span class="fill" style="width:{idx * 20}%"></span>
						{#each STAGES as x, i (x.id)}
							<li class={i < idx ? 'done' : i === idx ? 'now' : ''} style="--c:{x.hex}" aria-current={i === idx ? 'step' : undefined}>
								<span class="node">{#if i < idx}<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#001a29" stroke-width="3.2" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>{/if}</span>
								<span>{t(x.name)}</span>
							</li>
						{/each}
					</ol>
				</div>
				{#if seg}
				<div class="next">
					<div><div class="lbl">{t('Próxima acción')}</div><div class="act">{p.next_action ?? t('Sin próxima acción')}</div></div>
					<span class="spacer"></span>
					{#if o}<span class="chip {'cls' in o ? o.cls : ''}">{t(o.t)}</span>{/if}<span class="chip {due.cls}">{due.text}</span>
					<button class="btn" onclick={() => (modo = 'accion')}>{p.next_action ? t('Marcar hecho') : t('Cargar próxima acción')}</button>
				</div>
				{/if}
				{#if alertas.length}
					<ul class="f-alertas" aria-label={t('Alertas')}>{#each alertas as a (a.tipo)}<li><b>{t(TIPOS[a.tipo])}.</b> {textoAlerta(a, t)}</li>{/each}</ul>
				{/if}
			{/if}

			<div class="f-grid">
				{#if caps.admin}
					<div class="box span2 acc-box"><h5>{t('Acciones')}</h5>
						<div class="acc-grupos">
							<!-- 1. Avanzar el proceso -->
							<section class="acc-grupo" aria-labelledby="acc-seg">
								<h6 id="acc-seg">{t('Seguimiento')}</h6>
								<div class="acc-btns">
									{#if seg}<button class="btn" class:ghost={modo !== 'accion'} disabled={p.pipeline_status !== 'active'} onclick={() => abrirForm('accion')}>{p.next_action ? t('Marcar hecho') : t('Cargar próxima acción')}</button>{/if}
									<button class="btn" class:ghost={modo !== 'etapa'} disabled={p.pipeline_status !== 'active'} onclick={() => abrirForm('etapa')}>{t('Mover de etapa')}</button>
								</div>
								{#if p.pipeline_status !== 'active'}<p class="acc-nota">{t('Está fuera del pipeline: para cambiar su etapa o su próxima acción, primero devuélvela al pipeline (recuadro «Pipeline Dashboard y salida», más abajo).')}</p>{/if}
							</section>
							<!-- 2. Hablar con la persona -->
							<section class="acc-grupo" aria-labelledby="acc-com">
								<h6 id="acc-com">{t('Comunicación')}</h6>
								<div class="acc-btns">
									{#if p.stage}<button class="btn" class:ghost={!chatAbierto} onclick={() => { chatAbierto = !chatAbierto; if (chatAbierto) { modo = ''; emailAbierto = false; } }}>{t('Escribirle')}</button>{/if}
									<button class="btn" class:ghost={!emailAbierto} onclick={() => { emailAbierto = !emailAbierto; if (emailAbierto) { modo = ''; chatAbierto = false; } }}>{t('Email')}</button>
									{#if wa}<a class="btn ghost acc-link" href={wa} target="_blank" rel="noopener">WhatsApp<span aria-hidden="true">↗</span></a>{/if}
									<a class="btn ghost acc-link" href={LINKS.agenda} target="_blank" rel="noopener">{t('Agenda de llamadas')}<span aria-hidden="true">↗</span></a>
								</div>
							</section>
							<!-- 3. La ficha y su acceso a la app -->
							<section class="acc-grupo" aria-labelledby="acc-ficha">
								<h6 id="acc-ficha">{t('Ficha y acceso')}</h6>
								<div class="acc-btns">
									<button class="btn" class:ghost={modo !== 'datos'} onclick={() => abrirForm('datos')}>{t('Editar datos')}</button>
									{#if p.stage}<a class="btn ghost acc-link" href="/plantador?id={p.id}">{t('Lo que ve en la app')}<span aria-hidden="true">→</span></a>{/if}
									{#if p.user_id}<span class="chip apg">{t('Tiene acceso a la app')}</span>
									{:else if p.email}<button class="btn ghost" disabled={invitando} onclick={invitar}>{invitando ? t('Invitando…') : t('Invitar a la app')}</button>{/if}
								</div>
								{#if !p.user_id}<p class="acc-nota">{p.email ? `${!p.stage || p.stage === 'c2' ? t('Entra a «Mi perfil» para actualizar sus datos y los de su iglesia.') : t('Entra a su vista de plantador.')} ${t('Después mándale el email «Tu acceso a la app».')}` : t('Sin email: no se lo puede invitar a la app.')}</p>{/if}
							</section>
						</div>
						<FichaAcciones {p} bind:modo botones={false} onCambio={() => load(p.id).then(() => invalidateAll())} />
						{#if emailAbierto}<FichaEmail {p} onCambio={() => load(p.id)} onCerrar={() => (emailAbierto = false)} />{/if}
						{#if chatAbierto}
							<div class="chat">
								{#if !p.user_id}<p class="empty-note">{t('Todavía no tiene acceso a la app: verá los mensajes cuando entre. Invítalo desde «Lo que ve en la app».')}</p>{/if}
								<Conversacion personId={p.id} equipo plantador={{ first_name: p.first_name, email: p.email }} cuenta={cuenta} onLeido={() => invalidateAll()} />
							</div>
						{/if}</div>
				{/if}

				<div class="box"><h5>{t('Contacto')}</h5><dl>
					<dt>{t('Email')}</dt><dd>{p.email ?? '—'}</dd>
					<dt>WhatsApp</dt><dd>{#if wa}<a class="wa-link" href={wa} target="_blank" rel="noopener" aria-label={t('Escribirle por WhatsApp al {n}', { n: p.whatsapp })}>{p.whatsapp}</a>{:else}{p.whatsapp ?? '—'}{/if}</dd>
					<dt>{t('Nacimiento')}</dt><dd>{p.birth_date ? fmtYear.format(/** @type {Date} */ (D(p.birth_date))) : '—'}</dd>
					{#if seg && lastContact !== null}<dt>{t('Último contacto')}</dt><dd>{lastContact === 0 ? t('hoy') : t('hace {n} días', { n: lastContact })}</dd>{/if}
				</dl></div>

				<div class="box"><h5>{t('Familia')}</h5><dl>
					<dt>{t('Esposa')}</dt><dd>{p.spouse_name ?? '—'}</dd>
					{#if p.spouse_email}<dt>{t('Email')}</dt><dd>{p.spouse_email}</dd>{/if}
					{#if p.spouse_phone}<dt>{t('Teléfono')}</dt><dd>{p.spouse_phone}</dd>{/if}
					<dt>{t('Hijos')}</dt><dd>{p.children?.length ? '' : '—'}</dd>
				</dl>
					{#if p.children?.length}<div class="kids" style="margin-top:8px">{#each p.children as k}<span>{k.name} · {k.age === 1 ? t('1 año') : t('{n} años', { n: k.age })}</span>{/each}</div>{/if}
				</div>

				<div class="box"><h5>{t('Iglesia y plantación')}</h5><dl>
					<dt>{t('Iglesia')}</dt><dd>{p.church?.name ?? p.church_name ?? '—'}{#if p.church?.id && caps.team} <button type="button" class="chip fp" onclick={() => openIglesia(p.church.id)}>{t('Ficha de la iglesia')}</button>{/if}</dd>
					{#if co.length}<dt>{t('Planta con')}</dt><dd>{#each co as x (x.id)}<button type="button" class="chip fp" onclick={() => openFicha(x.id)}>{shortName(x)}</button> {/each}</dd>{/if}
					{#if p.sending_church}<dt>{t('Envía')}</dt><dd>{p.sending_church}</dd>{/if}
					<dt>{t('Lanzamiento')}</dt><dd>{launch ? fmtYear.format(/** @type {Date} */ (D(launch))) + (/** @type {Date} */ (D(launch)) < today() ? '' : ' ' + t('(previsto)')) : t('Sin fecha')}</dd>
					<dt>{t('Aniversario')}</dt><dd>{anniv(launch)}</dd>
					<dt>{t('Dirección')}</dt><dd>
						{#if !p.church?.address_text}<span style="color:var(--muted)">{t('Sin lugar de reunión todavía')}</span>
						{:else if p.church.address_lat != null}{p.church.address_text} <span style="color:var(--ok)">{t('✓ en el mapa')}</span>
						{:else}{p.church.address_text} <span style="color:var(--gold-2)">{t('⚠ sin ubicar')}</span>{/if}
					</dd>
					{#if p.church?.kind === 'plantation'}<dt>{t('En la red')}</dt><dd style="color:var(--gold-2)">{t('Plantación · miembro de pacto')}</dd>
					{:else if p.church?.kind === 'established'}<dt>{t('En la red')}</dt><dd style="color:var(--gold-2)">{t('Establecida · miembro de pacto')}</dd>{/if}
					{#if p.church?.kind}
						<dt>{t('Miembro de A29 desde')}</dt>
						<dd>
							{#if editFecha}
								<span class="fm-edit"><input class="field" type="date" aria-label={t('Miembro de A29 desde')} bind:value={fechaMiembro} /><button class="btn" disabled={guardando || !fechaMiembro} onclick={guardarFechaMiembro}>{t('Guardar')}</button><button class="btn ghost" onclick={() => (editFecha = false)}>{t('Cancelar')}</button></span>
							{:else}
								{p.church.member_on ? fmtYear.format(/** @type {Date} */ (D(p.church.member_on))) : (p.church.member_since ?? t('Sin fecha'))}
								{#if caps.admin}<button type="button" class="chip fp" onclick={() => { fechaMiembro = p.church.member_on ?? ''; editFecha = true; }}>{t('Cambiar fecha')}</button>{/if}
							{/if}
						</dd>
					{/if}
				</dl></div>

				<div class="box"><h5>{t('Redes')}</h5>
					<div class="links-lbl">{t('Personales')}</div>
					<div class="links">{#each links(p.social) as [k, v]}<span class="lnk" title={t('Enlace de ejemplo')}>{NET[/** @type {keyof typeof NET} */ (k)] ?? k} <b>{v}</b></span>{:else}<span class="empty-note">{t('Sin redes cargadas')}</span>{/each}</div>
					<div class="links-lbl">{t('De la iglesia')}</div>
					<div class="links">{#each [...links(p.church?.social), ...(p.church?.website ? [['web', p.church.website]] : [])] as [k, v]}<span class="lnk">{NET[/** @type {keyof typeof NET} */ (k)] ?? k} <b>{v}</b></span>{:else}<span class="empty-note">{t('Sin redes cargadas')}</span>{/each}</div>
				</div>

				{#if s}
					<div class="box"><h5>{t('Proceso')}</h5>
						{#if p.stage === 'ent'}
							<dl><dt>{t('Programas')}</dt><dd>{p.programs?.join(', ') || '—'}</dd><dt>Mentor</dt><dd>{p.mentor_name ?? t('Sin asignar')}</dd></dl>
						{:else if p.stage === 'rec'}
							<dl><dt>{t('Origen')}</dt><dd>{p.origin ?? '—'}</dd>{#if p.stage_since}<dt>{t('En la etapa')}</dt><dd>{t('{n} días', { n: -(/** @type {number} */ (daysTo(p.stage_since))) })}</dd>{/if}</dl>
						{:else}
							<div class="forms">{#each forms as f (f.form)}<span class="chip {FORM_CLS[/** @type {keyof typeof FORM_CLS} */ (f.status)]}">{t(f.form)} · {t(FORM_LBL[/** @type {keyof typeof FORM_LBL} */ (f.status)])}</span>{/each}</div>
							<dl style="margin-top:12px">
								{#if p.stage === 'ass'}<dt>{t('Paso')}</dt><dd>{t('{n} de 3', { n: p.assessment_step })} · {t(ASS_STEPS[(p.assessment_step ?? 1) - 1])}</dd>{/if}
								{#if p.assessment_type}<dt>{t('Tipo')}</dt><dd>{t(ASS_TYPE[/** @type {keyof typeof ASS_TYPE} */ (p.assessment_type)])}</dd>{/if}
								<dt>{t('Evaluación presencial')}</dt><dd>{evalInfo ? `${evalInfo.event.city} · ${rangeTxt(evalInfo.event.start_date, evalInfo.event.end_date)}${evalInfo.event.status === 'done' ? '' : ' ' + t('(propuesta)')}` : t('Sin asignar')}</dd>
								{#if p.recommendation}<dt>{t('Recomendación')}</dt><dd style="color:{p.recommendation === 'not_recommended' ? 'var(--danger)' : 'var(--ok)'}">{t(REC[/** @type {keyof typeof REC} */ (p.recommendation)])}</dd>{/if}
							</dl>
							{#if p.stage === 'c1' && p.recommendation_conditions}<p class="g-note" style="margin-top:12px">{t('Condiciones: {c}', { c: p.recommendation_conditions })}</p>{/if}
							{#if p.stage === 'c2' && !p.church}<p class="g-note" style="margin-top:12px">{t('Plantación en Cohort 2: sigue trabajando para ser autosustentable, autogobernada y autorreplicante.')}</p>{/if}
						{/if}
					</div>

					<div class="box"><h5>{t('Mentor y cohort')}</h5>
						<dl><dt>Mentor</dt><dd>{p.mentor_name ?? t('Sin asignar')}</dd><dt>{t('Grupo')}</dt><dd>{p.cohort ? `${p.cohort.name}` : '—'}</dd></dl>
						{#if peers.length}<div class="peers">{#each peers as q (q.id)}<button type="button" class="av" title={shortName(q)} aria-label={t('Ficha de {name}', { name: shortName(q) })} style="background:{ST[q.stage]?.hex ?? '#BD9555'}" onclick={() => openFicha(q.id)}><span style="color:var(--deep)">{initials(q)}</span></button>{/each}</div>{/if}
					</div>
				{/if}

				{#if verAutos}
					<div class="box span2 autos-box"><h5>{t('Las 3 autos')} <span class="autos-n">{Object.keys(autos).length} / 3</span></h5>
						<p class="g-note" style="margin:0 0 10px">{p.church.kind === 'established'
							? t('Cumplió las 3 autos: es iglesia establecida. Si desmarcas una, vuelve a Cohort 2.')
							: t('Cuando la plantación cumpla las tres, pasa sola a iglesia establecida y sus pastores salen del pipeline.')}</p>
						<ul class="autos">
							{#each AUTOS as [k, nombre] (k)}
								{@const a = autos[k]}
								<li class:ok={!!a}>
									<span class="autos-ico" aria-hidden="true">{a ? '✓' : ''}</span>
									<div class="autos-txt">
										<b>{t(nombre)}</b>
										{#if a}<small>{t('Cumplida el {d}', { d: fmt.format(/** @type {Date} */ (D(a.fecha))) })}{a.nota ? ' · ' + a.nota : ''}</small>
										{:else}<small>{t('Todavía no')}</small>{/if}
										{#if autoAbierta === k}
											<div class="autos-form">
												<input class="field" type="text" placeholder={t('¿Por qué se considera cumplida? (opcional)')} aria-label={t('Nota')} bind:value={autoNota} />
												<button class="btn" disabled={guardando} onclick={() => marcarAuto(k, true)}>{t('Marcar cumplida')}</button>
												<button class="btn ghost" onclick={() => (autoAbierta = '')}>{t('Cancelar')}</button>
											</div>
										{/if}
									</div>
									{#if caps.admin && autoAbierta !== k}
										{#if a}<button class="btn ghost" disabled={guardando} onclick={() => marcarAuto(k, false)}>{t('Desmarcar')}</button>
										{:else}<button class="btn ghost" onclick={() => { autoAbierta = k; autoNota = ''; }}>{t('Marcar')}</button>{/if}
									{/if}
								</li>
							{/each}
						</ul>
					</div>
				{/if}

				<div class="box"><h5>{t('Historial')}</h5>
					{#if events.length}<ul class="tl">{#each events as ev}<li>{ev.summary}<small>{fmt.format(/** @type {Date} */ (D(ev.occurred_on)))}</small></li>{/each}</ul>
					{:else}<p class="empty-note">{t('Sin movimientos registrados.')}</p>{/if}
				</div>

				<div class="box"><h5>{t('Pipeline Dashboard y salida')}</h5>
					{#if p.pipeline_status !== 'active'}
						<p class="dash-st out">{t('Fuera del pipeline')} · {SALIDA[/** @type {keyof typeof SALIDA} */ (p.pipeline_status)] ? t(SALIDA[/** @type {keyof typeof SALIDA} */ (p.pipeline_status)]) : p.pipeline_status}{p.left_on ? ' · ' + t('desde el {d}', { d: fmt.format(/** @type {Date} */ (D(p.left_on))) }) : ''}</p>
						{#if p.left_note}<p class="empty-note">{p.left_note}</p>{/if}
						{#if caps.admin}
							<div class="dash-row">
								<select class="field" aria-label={t('Etapa al volver')} bind:value={etapaVuelta}>{#each STAGES as x (x.id)}<option value={x.id}>{t(x.name)}</option>{/each}</select>
								<button class="btn ghost" disabled={guardando} onclick={() => salida('volver')}>{t('Volver al pipeline')}</button>
							</div>
						{/if}
					{:else if !p.stage}
						<p class="dash-st">{t('Miembro de iglesia establecida · no va al Dashboard')}</p>
					{:else}
						<p class="dash-st">{DASH[/** @type {keyof typeof DASH} */ (p.dashboard)] ? t(DASH[/** @type {keyof typeof DASH} */ (p.dashboard)]) : '—'}</p>
						{#if caps.admin}
							<div class="dash-row" role="group" aria-label={t('¿Va al Pipeline Dashboard?')}>
								{#each Object.entries(DASH_CORTO) as [k, txt] (k)}<button type="button" class="chip-t dash-op" aria-pressed={p.dashboard === k} disabled={guardando} onclick={() => setDashboard(k)}>{t(txt)}</button>{/each}
							</div>
						{/if}
					{/if}
					{#if caps.admin && p.pipeline_status === 'active'}
						{#if !salidaAbierta}
							<button class="btn ghost" style="margin-top:12px" onclick={() => (salidaAbierta = true)}>{t('Registrar salida del pipeline')}</button>
						{:else}
							<div class="dash-form">
								<label>{t('Motivo')}<select class="field" bind:value={motivo}>
									{#if p.stage}{#each Object.entries(MOTIVOS) as [k, txt] (k)}<option value={k}>{t(txt)}</option>{/each}{:else}<option value="transicion">{t(MOTIVOS.transicion)}</option>{/if}
								</select></label>
								<label>{t('Fecha')}<input class="field" type="date" bind:value={fechaSalida} /></label>
								<label>{t('Nota (opcional)')}<input class="field" type="text" placeholder={t('Ej.: renunció en octubre')} bind:value={nota} /></label>
								<p class="empty-note">{t('La ficha no se borra: sale del pipeline y queda en Pipeline › Archivo (si pasó a iglesia establecida, sigue en el mapa con su iglesia). Si está en el Sheet, aparece en Sincronización › «Para sacar del Sheet».')}</p>
								<div class="dash-row"><button class="btn" disabled={guardando} onclick={() => salida(motivo)}>{t('Guardar salida')}</button><button class="btn ghost" onclick={() => (salidaAbierta = false)}>{t('Cancelar')}</button></div>
							</div>
						{/if}
					{/if}
				</div>


				{#if caps.seesPrivate && priv}
					<section class="team span2" aria-label={t('Solo equipo')}>
						<div class="t-head"><h5><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>{t('Solo equipo')}</h5><small>{t('El plantador nunca ve esta sección.')}</small>{#if priv.ai_prepared}<span class="ai">{t('Preparado con IA · revisar antes de usar')}</span>{/if}</div>
						<div class="team-grid">
							<div><h6>{t('Resumen biográfico')}</h6>{#if priv.bio_summary}<p>{priv.bio_summary}</p>{:else}<p class="empty">{t('Todavía sin resumen.')}</p>{/if}</div>
							<div><h6>{t('Lo más relevante de sus formularios')}</h6>{#if priv.form_highlights?.length}<ul>{#each priv.form_highlights as h}<li>{h}</li>{/each}</ul>{:else}<p class="empty">{hasForms ? t('Sin resumen todavía.') : t('Todavía no tiene formularios aprobados.')}</p>{/if}</div>
							<div><h6>{t('Fortalezas')}</h6>{#if priv.strengths?.length}<ul class="plus">{#each priv.strengths as h}<li>{h}</li>{/each}</ul>{:else}<p class="empty">{t('Se completa con los formularios.')}</p>{/if}</div>
							<div><h6>{t('Áreas de crecimiento')}</h6>{#if priv.growth_areas?.length}<ul class="minus">{#each priv.growth_areas as h}<li>{h}</li>{/each}</ul>{:else}<p class="empty">{t('Se completa con los formularios.')}</p>{/if}</div>
						</div>
						<div class="qs"><h6>{t('Preguntas sugeridas')}</h6>
							<div class="tabs" role="tablist">{#each QTABS as q (q.id)}<button role="tab" aria-selected={qtab === q.id} onclick={() => (qtab = q.id)}>{t(q.name)}</button>{/each}</div>
							{#key qtab}<ol class="qlist">{#each priv[QTABS.find((x) => x.id === qtab)?.k ?? 'questions_call'] ?? [] as q, i}<li style="animation-delay:{i * 60}ms">{q}</li>{:else}<li class="empty">{t('Sin preguntas todavía.')}</li>{/each}</ol>{/key}
						</div>
						<FichaDocumentos personId={p.id} admin={caps.admin} />
						<div class="t-actions">
							{#if priv.red_flags?.length || priv.internal_notes}
								<div class="locked"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>
									<span>{#if priv.red_flags?.length}<b>Red flags:</b> {priv.red_flags.join(' · ')}{/if}{#if priv.internal_notes}{priv.red_flags?.length ? ' — ' : ''}{priv.internal_notes}{/if}</span></div>
							{:else}<div class="locked" style="border-color:var(--line)">{t('Sin notas internas')}</div>{/if}
							<button class="btn" onclick={downloadSummary}>{t('Descargar resumen (PDF)')}</button>
						</div>
					</section>
				{/if}

				{#if caps.seguimiento}
					<section class="team span2" aria-label={t('Confidencial')}>
						<div class="t-head"><h5><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>{t('Confidencial')}</h5><small>{t('Solo tú ves esta sección. No sale en el resumen en PDF.')}</small></div>
						{#if confEditando}
							<div class="dash-form" style="margin-top:0">
								<label>{t('Una nota por línea')}<textarea class="field conf-tx" rows="8" bind:value={confTexto}></textarea></label>
								<div class="dash-row"><button class="btn" disabled={guardando} onclick={guardarConf}>{t('Guardar')}</button><button class="btn ghost" onclick={() => (confEditando = false)}>{t('Cancelar')}</button></div>
							</div>
						{:else}
							{#if conf.length}<ul>{#each conf as n, i (i)}<li>{n}</li>{/each}</ul>{:else}<p class="empty">{t('Sin notas confidenciales.')}</p>{/if}
							<div class="dash-row"><button class="btn ghost" onclick={() => { confTexto = conf.join('\n'); confEditando = true; }}>{conf.length ? t('Editar') : t('Agregar nota confidencial')}</button></div>
						{/if}
					</section>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.lnk { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--line); }
	.lnk b { color: var(--gold-2); font-weight: 700; }
	.peers button.av { cursor: pointer; }
	.ficha-loading { position: relative; }
	.fm-edit { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
	.fm-edit .field { max-width: 170px; }
	.autos-n { float: right; font-weight: 700; color: var(--gold-2); }
	.autos { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
	.autos li { display: flex; align-items: flex-start; gap: 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, .08); background: rgba(255, 255, 255, .02); }
	.autos li.ok { border-color: rgba(122, 200, 150, .35); background: rgba(122, 200, 150, .07); }
	.autos-ico { flex: none; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; border: 1.5px solid rgba(255, 255, 255, .25); font-weight: 800; font-size: 13px; color: var(--deep); }
	.autos li.ok .autos-ico { background: var(--ok); border-color: var(--ok); }
	.autos-txt { flex: 1; min-width: 0; display: grid; gap: 2px; }
	.autos-txt small { color: var(--muted); font-size: 12.5px; }
	.autos-form { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
	.autos-form .field { flex: 1 1 220px; }
	.f-alertas { list-style: none; margin: 10px 0 0; padding: 10px 14px; border-radius: 12px; border: 1px solid rgba(240, 122, 107, .35); background: rgba(240, 122, 107, .08); display: grid; gap: 4px; font-size: 13px; }
	.f-alertas b { color: var(--danger); }
	.dash-st { font-size: 14px; font-weight: 700; color: var(--gold-2); }
	.dash-st.out { color: var(--muted); }
	.dash-op[aria-pressed='true'] { background: var(--gold); color: var(--deep); border-color: var(--gold); }
	.dash-op:not([aria-pressed='true']) { opacity: .8; }
	.dash-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px; }
	.dash-form { display: grid; gap: 10px; margin-top: 12px; }
	.conf-tx { width: 100%; min-width: 0; font-size: 16px; line-height: 1.5; resize: vertical; }
	.dash-form label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	/* Acciones en tres bloques: Seguimiento · Comunicación · Ficha y acceso */
	.acc-grupos { display: grid; gap: 14px; }
	.acc-grupo + .acc-grupo { border-top: 1px solid var(--line); padding-top: 14px; }
	/* A todo el ancho: en pantallas anchas, los tres bloques lado a lado */
	@media (min-width: 900px) {
		.acc-grupos { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; }
		.acc-grupo { padding: 0 20px; }
		.acc-grupo:first-child { padding-left: 0; }
		.acc-grupo:last-child { padding-right: 0; }
		.acc-grupo + .acc-grupo { border-top: 0; border-left: 1px solid var(--line); padding-top: 0; }
	}
	.acc-grupo h6 { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin: 0 0 8px; }
	.acc-btns { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
	.acc-btns .btn:disabled { opacity: .45; cursor: default; }
	.acc-link { display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
	.acc-link span { font-size: 14px; line-height: 1; }
	.acc-nota { font-size: 12px; color: var(--muted); margin: 8px 0 0; line-height: 1.45; }
	.chat { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); display: grid; gap: 8px; }
</style>
