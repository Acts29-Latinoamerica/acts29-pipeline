<script>
	import { enhance } from '$app/forms';
	import { ST, COUNTRY_REGION, ASS_STEPS } from '#lib/catalog.js';
	import { rangeTxt, initials, shortName, today, norm } from '#lib/format.js';
	import { openFicha, toast } from '#lib/ui.svelte.js';
	import { copiarTexto } from '#lib/copiar.js';
	import { sb } from '#lib/supabase-browser.js';
	import { downloadPDF, buildPDF } from '#lib/pdf.js';
	import { prepararGoogle, permisoGmail, armarEmail, crearBorrador, enviarEmail, linkBorradores } from '#lib/gmail.js';
	import { armarPaquete, PROGRAMA, LUGAR } from '#lib/paquete.js';
	import { PLANTILLAS, sugerida, primerNombre, linkGmail } from '#lib/emails.js';
	import { firmaLang } from '#lib/emails-ficha.js';
	import AsistenteEvaluacion from '#lib/components/AsistenteEvaluacion.svelte';
	import Buscador from '#lib/components/Buscador.svelte';
	import { t, loc, lang as appLang } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	const ESTADO = { draft: ['Borrador', 'draft'], planned: ['Planificada', 'plan'], done: ['Realizada', 'done'], cancelled: ['Cancelada', ''] };
	const REC = { recommended: 'Recomendado', recommended_with_conditions: 'Recomendado con condiciones', not_recommended: 'No recomendado' };
	const LOG_EST = { pendiente: 'Pendiente', proceso: 'En proceso', resuelto: 'Resuelto' };

	const hoy = $derived(data.hoy);
	const ev = $derived(data.eventos.find((e) => e.id === data.elegida) ?? null);
	const proximas = $derived(data.eventos.filter((e) => e.status === 'draft' || e.status === 'planned').sort((a, b) => a.start_date.localeCompare(b.start_date)));
	const pasadas = $derived(data.eventos.filter((e) => e.status === 'done' || e.status === 'cancelled'));

	/** @param {string} iso @param {number} meses @param {number} [dias] */
	function mover(iso, meses, dias = 0) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + meses); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); }
	const f = (/** @type {string} */ iso) => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
	/** §9: cronograma hacia atrás desde la fecha de la evaluación */
	const hitos = $derived(ev ? [
		[mover(ev.start_date, -6), t('Selección de aplicantes')],
		[mover(ev.start_date, -2), t('Formularios y tareas en línea completos')],
		[mover(ev.start_date, -2), t('Entrevista telefónica con cada aplicante')],
		[mover(ev.start_date, -2), t('Email «Invitación · 2 meses antes» a aplicantes')],
		[mover(ev.start_date, -1), t('Email «Aplicantes · 1 mes antes»')],
		[mover(ev.start_date, -1), t('Paquete y email «Evaluadores · 1 mes antes»')],
		[mover(ev.start_date, 0, -14), t('Email «Recordatorio · semanas antes»')],
		[ev.start_date, t('Evaluación presencial')],
		[mover(ev.end_date, 0, 14), t('Informe, recomendación y condiciones')],
		[mover(ev.end_date, 1), t('Email «Reporte» a un mes')]
	] : []);
	const siguiente = $derived(hitos.findIndex(([d]) => d >= hoy));
	const dias = $derived(ev ? Math.max(0, Math.round((new Date(ev.start_date + 'T12:00:00Z').getTime() - new Date(hoy + 'T12:00:00Z').getTime()) / 864e5)) : 0);
	const yaPaso = $derived(!!ev && ev.start_date <= hoy);
	const enLista = $derived(new Set((ev?.applicants ?? []).map((/** @type {any} */ a) => a.person_id)));
	// para una próxima: quienes están en Assessment; para una realizada, también Cohort 1 y 2 (ya pudieron avanzar)
	const sumables = $derived(data.candidatos.filter((p) => !enLista.has(p.id) && (ev?.status === 'done' || p.stage === 'ass')));
	// quienes salieron del pipeline (no recomendados, en pausa): se registran sin volver a entrar
	const sumablesFuera = $derived(data.fuera.filter((p) => !enLista.has(p.id)));
	// opciones del buscador de aplicantes, en dos grupos
	const opcionesAp = $derived([
		...sumables.map((p) => ({ id: p.id, label: shortName(p), grupo: t('En el pipeline'), buscar: p.country,
			sub: [p.city, p.stage === 'ass' ? `${t('paso {n}', { n: p.assessment_step ?? 1 })}${p.assessment_step === 3 ? ` ${t('(pronto)')}` : ''}` : t(ST[p.stage]?.name ?? '')].filter(Boolean).join(' · ') })),
		...sumablesFuera.map((p) => ({ id: p.id, label: shortName(p), grupo: t('Salieron del pipeline (Archivo o en pausa)'), buscar: p.country,
			sub: [p.city, p.pipeline_status === 'paused' ? t('En pausa') : t('Archivo')].filter(Boolean).join(' · ') }))
	]);
	let apElegido = $state(/** @type {{ id: string | number } | null} */ (null));
	$effect(() => { ev?.id; ev?.applicants.length; apElegido = null; });

	// evaluadores: se buscan entre los pastores de la red (quedan unidos a su ficha) o entre quienes
	// ya evaluaron antes; si no está en ninguna lista, se escribe el nombre a mano
	const opcionesEv = $derived.by(() => {
		if (!ev) return [];
		const yaIds = new Set(ev.evaluators.map((/** @type {any} */ v) => v.person_id).filter(Boolean));
		const yaEmails = new Set(ev.evaluators.map((/** @type {any} */ v) => String(v.email ?? '').toLowerCase()).filter(Boolean));
		const yaNombres = new Set(ev.evaluators.map((/** @type {any} */ v) => norm(v.name)));
		const pastores = data.pastores
			.filter((p) => !yaIds.has(p.id) && !(p.email && yaEmails.has(p.email.toLowerCase())))
			.map((p) => ({ id: `p${p.id}`, label: `${p.first_name} ${p.last_name}`, grupo: t('Pastores de la red'), buscar: `${p.country} ${p.email ?? ''}`,
				sub: [/** @type {any} */ (p).church?.name, p.city].filter(Boolean).join(' · '),
				nombre: `Pr. ${p.first_name} ${p.last_name}`, email: p.email ?? '', persona: p.id }));
		const conocidos = new Set(data.pastores.map((p) => String(p.email ?? '').toLowerCase()).filter(Boolean));
		/** @type {Map<string, any>} */ const antes = new Map();
		for (const e of data.eventos) for (const v of e.evaluators) {
			const em = String(v.email ?? '').toLowerCase();
			const k = em || norm(v.name);
			if (v.person_id || (em && (conocidos.has(em) || yaEmails.has(em))) || yaNombres.has(norm(v.name)) || antes.has(k)) continue;
			antes.set(k, { id: `e${k}`, label: v.name, grupo: t('Evaluaron antes'), sub: v.email ?? t('sin email'), nombre: v.name, email: v.email ?? '', persona: null });
		}
		return [...pastores, ...[...antes.values()].sort((a, b) => a.label.localeCompare(b.label))];
	});
	let evNombre = $state(''), evEmail = $state(''), evPersona = $state(/** @type {number | null} */ (null));
	$effect(() => { ev?.id; ev?.evaluators.length; evNombre = ''; evEmail = ''; evPersona = null; });

	let modo = $state(/** @type {''|'editar'|'nueva'|'logistica'|'email'} */ (''));
	let asistente = $state(false);
	/** @type {{ n: string, estado: string, detalle: string }[]} */
	let logi = $state([]);
	$effect(() => { if (modo === 'logistica' && ev) logi = ev.logistica.map((/** @type {any} */ x) => ({ ...x })); });
	$effect(() => { data.elegida; modo = ''; });
	let ocupado = $state(false);
	const enviar = () => { ocupado = true; return async (/** @type {any} */ { update }) => { await update({ reset: false, invalidateAll: true }); ocupado = false; if (!form?.error) modo = ''; }; };
	/** @param {Event} e */
	const auto = (e) => /** @type {HTMLFormElement} */ (/** @type {HTMLElement} */ (e.currentTarget).closest('form')).requestSubmit();
	let recAbierta = $state(/** @type {number | null} */ (null));
	let recElegida = $state('recommended');
	const accesoEv = (/** @type {any} */ v) => !!v.user_id || (!!v.email && data.conAcceso.includes(v.email.toLowerCase()));

	// ---------- Emails tipo (§9): borradores en Gmail (o envío directo) con la cuenta de quien usa la app ----------
	let tplId = $state('inv2');
	let lang = $state(/** @type {'es'|'en'} */ ('es'));
	let asunto = $state('');
	let cuerpo = $state('');
	let abiertos = $state(/** @type {string[]} */ ([]));
	let elegidos = $state(/** @type {string[]} */ ([]));
	let adjPaquete = $state(true);
	let gmailOcupado = $state(/** @type {''|'borradores'|'enviados'} */ (''));
	/** @type {Record<string, string>} key → 'ok' o el error */
	let resultado = $state({});
	let avisoGmail = $state(/** @type {{ texto: string, link: string } | null} */ (null));
	$effect(() => { data.elegida; avisoGmail = null; });
	/** @type {HTMLFormElement | undefined} */
	let formMarcar = $state();
	let marcarComo = $state('manual');
	let marcarN = $state(0);
	const tpl = $derived(PLANTILLAS.find((t) => t.id === tplId) ?? PLANTILLAS[0]);
	const enviados = $derived(/** @type {Record<string, any>} */ (ev?.seguimiento?.emails ?? {}));
	/** El registro puede ser solo la fecha (primeras pruebas) o { fecha, como, n } */
	const marcaDe = (/** @type {any} */ v) => (typeof v === 'string' ? { fecha: v, como: 'manual', n: 0 } : v);
	const COMO = { borradores: 'borradores creados en Gmail', enviados: 'enviado desde la app', manual: 'marcado como enviado' };
	const sug = $derived(ev ? sugerida(hitos.map(([d]) => d), enviados, hoy) : 'inv2');
	/** @param {string} id @param {'es'|'en'} [l] */
	function cargar(id, l = lang) {
		const t = PLANTILLAS.find((x) => x.id === id) ?? PLANTILLAS[0];
		tplId = t.id; lang = l;
		asunto = l === 'en' ? t.en.subj(ev) : t.subj(ev);
		cuerpo = (l === 'en' ? t.en.body(ev) : t.body(ev)) + firmaLang(data.yo, l); abiertos = []; resultado = {};
		queueMicrotask(() => { elegidos = dest.filter((d) => d.to.length).map((d) => d.key); });
	}
	function abrirEmails() { cargar(sug); modo = 'email'; prepararGoogle().catch(() => {}); }

	/** Bytes del paquete para adjuntarlo al email de los evaluadores, en el idioma del email. @param {any} e @param {'es'|'en'} l */
	async function bytesPaquete(e, l) {
		const k = await datosPaquete(e, l);
		return k ? { nombre: k.file, tipo: 'application/pdf', bytes: buildPDF(k.title, k.sub, k.blocks, k.brand, k.footer, k.pagina, k.de) } : null;
	}
	/** @param {'borradores'|'enviados'} como */
	async function gmail(como) {
		if (!ev || !marcados.length) { toast(t('Elige al menos una persona con email.')); return; }
		const n = marcados.length;
		gmailOcupado = como; resultado = {};
		try {
			// primero el permiso: la ventana de Google tiene que abrirse justo después del clic
			const tk = await permisoGmail(data.cuenta);
			if (como === 'enviados' && !confirm(t(n === 1 ? '¿Enviar ahora 1 email de «{tpl}» desde {cuenta}? Una vez enviados no se pueden deshacer.' : '¿Enviar ahora {n} emails de «{tpl}» desde {cuenta}? Una vez enviados no se pueden deshacer.', { n, tpl: t(tpl.name), cuenta: data.cuenta }))) return;
			const adjuntos = [];
			if (tpl.id === 'ev1' && adjPaquete && data.seesPrivate && ev.applicants.length) {
				const p = await bytesPaquete(ev, lang);
				if (!p) throw new Error(t('No se pudo armar el paquete para adjuntarlo.'));
				adjuntos.push(p);
			}
			let ok = 0;
			for (const d of marcados) {
				try {
					const raw = armarEmail({ to: d.to, cc: d.cc, asunto: asunto.replaceAll('{nombre}', d.first), cuerpo: cuerpo.replaceAll('{nombre}', d.first), adjuntos });
					await (como === 'borradores' ? crearBorrador(tk, raw) : enviarEmail(tk, raw));
					resultado[d.key] = 'ok'; ok++;
				} catch (err) { resultado[d.key] = /** @type {Error} */ (err).message; if (/API de Gmail|permiso|venció/.test(resultado[d.key])) break; }
			}
			if (ok) {
				avisoGmail = como === 'borradores'
					? { texto: t(ok === 1 ? 'Listo: 1 borrador creado de «{tpl}» en {cuenta}. Revísalos en Gmail y envíalos desde ahí.' : 'Listo: {n} borradores creados de «{tpl}» en {cuenta}. Revísalos en Gmail y envíalos desde ahí.', { n: ok, tpl: t(tpl.name), cuenta: data.cuenta }), link: linkBorradores(data.cuenta) }
					: { texto: t(ok === 1 ? 'Listo: 1 email enviado de «{tpl}» desde {cuenta}.' : 'Listo: {n} emails enviados de «{tpl}» desde {cuenta}.', { n: ok, tpl: t(tpl.name), cuenta: data.cuenta }), link: '' };
				marcarComo = como; marcarN = ok;
				await Promise.resolve(); formMarcar?.requestSubmit();
			}
			if (ok < n) toast(t(como === 'borradores'
				? (n - ok === 1 ? '1 no se pudo crear: mira el detalle en cada persona.' : '{n} no se pudieron crear: mira el detalle en cada persona.')
				: (n - ok === 1 ? '1 no se pudo enviar: mira el detalle en cada persona.' : '{n} no se pudieron enviar: mira el detalle en cada persona.'), { n: n - ok }));
		} catch (err) { toast(/** @type {Error} */ (err).message); }
		finally { gmailOcupado = ''; }
	}
	const evActivos = $derived((ev?.evaluators ?? []).filter((/** @type {any} */ v) => v.status !== 'declined'));
	/** @type {{ key: string, name: string, first: string, to: string[], cc: string[] }[]} */
	const dest = $derived(!ev ? [] : tpl.to === 'ev'
		? evActivos.map((/** @type {any} */ v) => ({ key: 'v' + v.id, name: v.name, first: primerNombre(v.name), to: v.email ? [v.email] : [], cc: [] }))
		: ev.applicants.map((/** @type {any} */ a) => ({
			key: 'p' + a.person_id, name: `${a.person.first_name} ${a.person.last_name}`, first: primerNombre(a.person.first_name),
			to: a.person.email ? [a.person.email] : [],
			// el reporte va con copia a la esposa y a los evaluadores (plantilla de Notion «Email - Reporte»)
			cc: tpl.id === 'rep' ? [a.person.spouse_email, ...evActivos.map((/** @type {any} */ v) => v.email)].filter(Boolean) : []
		})));
	const marcados = $derived(dest.filter((d) => elegidos.includes(d.key) && d.to.length));
	/** @param {{ first: string, to: string[], cc: string[] }} d */
	const linkDe =(d) => linkGmail({ cuenta: data.cuenta, to: d.to, cc: d.cc, asunto: asunto.replaceAll('{nombre}', d.first), cuerpo: cuerpo.replaceAll('{nombre}', d.first) });
	async function copiar() {
		toast((await copiarTexto(`${asunto}\n\n${cuerpo}`)) ? t('Texto copiado.') : t('No se pudo copiar: selecciona el texto y cópialo a mano.'));
	}

	let armando = $state(false);
	/** Idioma del paquete: arranca en el de la app y se cambia con ES/EN junto al botón. */
	let paqLang = $state(/** @type {'es'|'en'} */ (appLang() === 'en' ? 'en' : 'es'));
	/**
	 * §9: paquete para evaluadores (PDF). Se arma en el navegador con los datos «solo equipo»
	 * de cada aplicante; no pasa por ningún servicio externo. Mismo armado que la maqueta aprobada.
	 * @param {any} e
	 */
	async function descargarPaquete(e) {
		if (!e.applicants.length) { toast(t('Agrega aplicantes antes de descargar el paquete.')); return; }
		armando = true;
		const k = await datosPaquete(e, paqLang);
		armando = false;
		if (!k) return;
		downloadPDF(k.file, k.title, k.sub, k.blocks, k.brand, k.footer, k.pagina, k.de);
		toast(t(paqLang === 'en' ? 'Se descargó el paquete para evaluadores en PDF, en inglés.' : 'Se descargó el paquete para evaluadores en PDF.'));
	}
	/** Lee las fichas y los datos «solo equipo» de los aplicantes y arma el contenido del paquete. @param {any} e @param {'es'|'en'} l */
	async function datosPaquete(e, l) {
		const ids = e.applicants.map((/** @type {any} */ a) => a.person_id);
		const [pr, pv] = await Promise.all([
			sb().from('people').select('id, first_name, last_name, city, country, birth_date, spouse_name, church_name, is_example').in('id', ids),
			sb().from('person_private').select('person_id, bio_summary, form_highlights, strengths, growth_areas, questions_eval').in('person_id', ids)
		]);
		if (pr.error || pv.error) { toast(t('No se pudo armar el paquete: {e}', { e: String((pr.error ?? pv.error)?.message) })); return null; }
		return armarPaquete(e, pr.data ?? [], pv.data ?? [], today(), l);
	}
</script>

<svelte:head><title>{t('Evaluaciones presenciales · Pipeline A29')}</title></svelte:head>

{#if asistente}
	<AsistenteEvaluacion hoy={data.hoy} nombre={(data.yo.name ?? '').split(' ')[0]} candidatos={data.candidatos} eventos={data.eventos} conAcceso={data.conAcceso} onCerrar={() => (asistente = false)} />
{/if}

<section class="view active ev-view">
	<div class="ev">
		<div class="ev-list">
			<div class="eyebrow">{t('Assessment')}</div>
			<h1 class="bebas">{t('Evaluaciones presenciales')}</h1>
			{#if data.admin}
				<button class="btn new-eval" type="button" onclick={() => (asistente = true)}>＋ {t('Organizar nueva evaluación presencial')}</button>
				<button class="link chico cargar-mano" type="button" onclick={() => (modo = 'nueva')}>{t('O cargarla a mano (por ejemplo, una ya realizada)')}</button>
			{/if}
			<div class="ev-group">{t('Próximas')}</div>
			{#each proximas as e (e.id)}{@render tarjeta(e)}{:else}<p class="p-sub">{t('No hay evaluaciones planificadas.')}</p>{/each}
			<div class="ev-group">{t('Realizadas')}</div>
			{#each pasadas as e (e.id)}{@render tarjeta(e)}{:else}<p class="p-sub">{t('Todavía no hay evaluaciones realizadas.')}</p>{/each}
		</div>

		<div class="ev-detail">
			{#if form?.error}<p class="ev-aviso mal" role="alert">{form.error}</p>
			{:else if avisoGmail}<p class="ev-aviso" role="status">{avisoGmail.texto}{#if avisoGmail.link} <a href={avisoGmail.link} target="_blank" rel="noopener noreferrer">{t('Abrir Borradores de Gmail')}</a>{/if}</p>
			{:else if form?.ok}<p class="ev-aviso" role="status">{form.ok}</p>{/if}

			{#if modo === 'nueva' || (modo === 'editar' && ev)}
				{@const x = modo === 'editar' ? ev : null}
				<form class="box ev-form" method="POST" action="?/guardar" use:enhance={enviar}>
					<h5>{x ? t('Editar evaluación presencial') : t('Nueva evaluación presencial')}</h5>
					{#if x}<input type="hidden" name="id" value={x.id} />{/if}
					<div class="dos">
						<label>{t('País')}<select class="field" name="country" value={x?.country ?? ''} required><option value="" disabled>{t('Elige…')}</option>{#each Object.keys(COUNTRY_REGION) as c (c)}<option value={c}>{t(c)}</option>{/each}</select></label>
						<label>{t('Ciudad')}<input class="field" name="city" value={x?.city ?? ''} required /></label>
						<label>{t('Desde')}<input class="field" type="date" name="start_date" value={x?.start_date ?? ''} required /></label>
						<label>{t('Hasta')}<input class="field" type="date" name="end_date" value={x?.end_date ?? ''} /></label>
						<label>{t('Tipo de lugar')}<select class="field" name="venue_type" value={x?.venue_type ?? ''}><option value="">{t('Todavía no')}</option>{#each Object.entries(LUGAR) as [k, nm] (k)}<option value={k}>{t(nm)}</option>{/each}</select></label>
						<label>{t('Nombre del lugar')}<input class="field" name="venue_name" value={x?.venue_name ?? ''} /></label>
						<label class="ancho">{t('Dirección')}<input class="field" name="venue_address" value={x?.venue_address ?? ''} /></label>
						<label>{t('Estado')}<select class="field" name="status" value={x?.status ?? 'draft'}>{#each Object.entries(ESTADO) as [k, [nm]] (k)}<option value={k}>{t(nm)}</option>{/each}</select></label>
						<label class="ancho">{t('Notas')}<textarea class="field" name="notes" rows="2">{x?.notes ?? ''}</textarea></label>
					</div>
					{#if !x}<p class="empty-note">{t('Conviene planificarla con unos 6 meses de anticipación. Después de crearla agregas los aplicantes, los evaluadores y la logística.')}</p>{/if}
					<div class="fila"><button class="btn" disabled={ocupado}>{x ? t('Guardar') : t('Crear evaluación')}</button><button type="button" class="btn ghost" onclick={() => (modo = '')}>{t('Cancelar')}</button></div>
				</form>
			{:else if !ev}
				<p class="p-sub">{t('Elige una evaluación de la lista.')}</p>
			{:else}
				{@const [estT, estC] = ESTADO[/** @type {keyof typeof ESTADO} */ (ev.status)]}
				<div class="ev-hero">
					<div>
						<div class="eyebrow">{t('Evaluación presencial')} · <span class="pillst {estC}">{t(estT)}</span></div>
						<h2 class="bebas">{ev.city}, {t(ev.country)}</h2>
						<div class="meta">{rangeTxt(ev.start_date, ev.end_date)} · {ev.venue_name ? `${ev.venue_type ? t(LUGAR[/** @type {keyof typeof LUGAR} */ (ev.venue_type)]) + ': ' : ''}${ev.venue_name}` : t('Lugar a definir')}</div>
					</div>
					{#if !yaPaso && ev.status !== 'cancelled'}<div class="count"><b>{dias}</b><span>{t('días para la evaluación')}</span></div>{/if}
				</div>

				{#if data.admin || data.seesPrivate}
					<div class="ev-actions">
						{#if data.seesPrivate && ev.status !== 'cancelled'}<span class="paq"><button class="btn" onclick={() => descargarPaquete(ev)} disabled={armando}>{armando ? t('Armando el paquete…') : t('Descargar paquete para evaluadores (PDF)')}</button><span class="seg" role="group" aria-label={t('Idioma del paquete')}><button type="button" aria-pressed={paqLang === 'es'} onclick={() => (paqLang = 'es')}>ES</button><button type="button" aria-pressed={paqLang === 'en'} onclick={() => (paqLang = 'en')}>EN</button></span></span>{/if}
						{#if data.admin}
							<button class="btn ghost" onclick={() => (modo = 'editar')}>{t('Editar datos')}</button>
							{#if ev.status !== 'done'}<button class="btn ghost" onclick={() => (modo = modo === 'logistica' ? '' : 'logistica')}>{t('Editar logística')}</button>{/if}
							{#if ev.status !== 'cancelled'}<button class="btn ghost" onclick={() => (modo === 'email' ? (modo = '') : abrirEmails())} aria-expanded={modo === 'email'}>{t('Emails tipo')}</button>{/if}
						{/if}
					</div>
				{/if}

				{#if modo === 'logistica'}
					<form class="box ev-form" method="POST" action="?/logistica" use:enhance={enviar}>
						<h5>{t('Logística')}</h5>
						<input type="hidden" name="id" value={ev.id} /><input type="hidden" name="items" value={JSON.stringify(logi)} />
						{#each logi as l, i (i)}
							<div class="logi-fila">
								<input class="field" bind:value={l.n} aria-label={t('Necesidad')} />
								<select class="field" bind:value={l.estado} aria-label={t('Estado')}>{#each Object.entries(LOG_EST) as [k, nm] (k)}<option value={k}>{t(nm)}</option>{/each}</select>
								<input class="field" bind:value={l.detalle} placeholder={t('Proveedor, costo, contacto…')} aria-label={t('Detalle')} />
								<button type="button" class="link chico" onclick={() => logi.splice(i, 1)}>{t('Quitar')}</button>
							</div>
						{/each}
						<button type="button" class="link" onclick={() => logi.push({ n: '', estado: 'pendiente', detalle: '' })}>＋ {t('Agregar otra necesidad (por ejemplo, visas)')}</button>
						<div class="fila"><button class="btn" disabled={ocupado}>{t('Guardar logística')}</button><button type="button" class="btn ghost" onclick={() => (modo = '')}>{t('Cancelar')}</button></div>
					</form>
				{/if}

				{#if modo === 'email'}
					<div class="box ev-form">
						<h5>{t('Emails tipo')}</h5>
						<div class="tpls" role="group" aria-label={t('Plantilla')}>
							{#each PLANTILLAS as pl (pl.id)}
								<button type="button" class="tpl" aria-pressed={pl.id === tplId} onclick={() => cargar(pl.id)}>{t(pl.name)}{enviados[pl.id] ? ' ✓' : ''}{pl.id === sug ? ` · ${t('sugerida')}` : ''}</button>
							{/each}
						</div>
						<div class="tpls" role="group" aria-label={t('Idioma del email')}>
							{#each [['es', 'Español'], ['en', 'Inglés']] as [k, n] (k)}<button type="button" class="tpl" aria-pressed={lang === k} onclick={() => cargar(tplId, /** @type {'es'|'en'} */ (k))}>{t(n)}</button>{/each}
						</div>
						{#if enviados[tplId]}{@const m = marcaDe(enviados[tplId])}<p class="empty-note">{t('Ya hecho el {fecha}: {como}{n}.', { fecha: f(m.fecha), como: t(COMO[/** @type {keyof typeof COMO} */ (m.como)] ?? 'marcado como enviado'), n: m.n ? ` (${m.n})` : '' })}</p>{/if}
						<label>{t('Asunto')}<input class="field" bind:value={asunto} /></label>
						<label><span>{t('Mensaje')} <span class="nota">· {t('{nombre} se reemplaza por el nombre de cada persona')}</span></span><textarea class="field" rows="16" bind:value={cuerpo}></textarea></label>
						{#if tpl.id === 'ev1' && data.seesPrivate}
							<label class="chk"><input type="checkbox" bind:checked={adjPaquete} /> {t('Adjuntar el paquete para evaluadores (PDF)')}{lang === 'en' ? ` · ${t('en inglés')}` : ''}{ev.applicants.length ? '' : ` · ${t('todavía no hay aplicantes')}`}</label>
						{:else if tpl.adjunto}<p class="adj"><b>{t('Adjunto:')}</b> {t(tpl.adjunto)}</p>{/if}
						<div>
							<div class="lbl">{t('Para')} · {tpl.to === 'ev' ? t('evaluadores') : t('aplicantes')}</div>
							{#each dest as d (d.key)}
								{@const r = resultado[d.key]}
								<div class="dest">
									<input type="checkbox" value={d.key} bind:group={elegidos} disabled={!d.to.length || !!gmailOcupado} aria-label={t('Incluir a {nombre}', { nombre: d.name })} />
									<span><b>{d.name}</b><small>{d.to[0] ?? t('Sin email: complétalo en la ficha')}{d.cc.length ? ` · ${t('con copia a {cc}', { cc: d.cc.join(', ') })}` : ''}</small>
										{#if r}<small class={r === 'ok' ? 'r-ok' : 'r-mal'}>{r === 'ok' ? (gmailOcupado === 'enviados' || marcarComo === 'enviados' ? t('Enviado ✓') : t('Borrador creado ✓')) : r}</small>{/if}</span>
									<a class="link chico" href={linkDe(d)} target="_blank" rel="noopener noreferrer" onclick={() => { if (!abiertos.includes(d.key)) abiertos.push(d.key); }}>{abiertos.includes(d.key) ? t('Abierto en Gmail ✓') : t('Abrir en Gmail')}</a>
								</div>
							{:else}<p class="empty-note">{tpl.to === 'ev' ? t('Todavía no hay evaluadores en esta evaluación.') : t('Todavía no hay aplicantes en esta evaluación.')}</p>{/each}
						</div>
						<p class="empty-note"><b>{t('Crear borradores')}</b> {t('deja un borrador por persona en el Gmail de {cuenta}, con todo completo: lo revisas y lo envías desde Gmail.', { cuenta: data.cuenta || t('tu cuenta') })} <b>{t('Enviar ahora')}</b> {t('lo envía directo desde la app, sin pasar por borradores. La primera vez Google te pide permiso para usar tu Gmail. En los dos casos queda registrado y se tilda «{check}» en el checklist.', { check: t(tpl.check) })}</p>
						<div class="fila">
							<button type="button" class="btn" disabled={!!gmailOcupado || !marcados.length} onclick={() => gmail('borradores')}>{gmailOcupado === 'borradores' ? t('Creando borradores…') : marcados.length === 1 ? t('Crear borrador en Gmail') : t('Crear {n} borradores en Gmail', { n: marcados.length })}</button>
							<button type="button" class="btn ghost" disabled={!!gmailOcupado || !marcados.length || tpl.id === 'rep'} title={tpl.id === 'rep' ? t('El reporte lleva un PDF por aplicante: créalo como borrador y adjúntalo en Gmail') : undefined} onclick={() => gmail('enviados')}>{gmailOcupado === 'enviados' ? t('Enviando…') : t('Enviar ahora')}</button>
							<button type="button" class="btn ghost" onclick={copiar}>{t('Copiar texto')}</button>
							<button type="button" class="btn ghost" onclick={() => (modo = '')}>{t('Cerrar')}</button>
						</div>
						<!-- registra lo hecho en Gmail sin cerrar el panel (así se ve el resultado de cada persona) -->
						<form bind:this={formMarcar} method="POST" action="?/email" use:enhance={() => async ({ update }) => { await update({ reset: false, invalidateAll: true }); }} hidden>
							<input type="hidden" name="id" value={ev.id} /><input type="hidden" name="tpl" value={tplId} /><input type="hidden" name="como" value={marcarComo} /><input type="hidden" name="n" value={marcarN} />
						</form>
						<details class="manual"><summary>{t('¿Lo enviaste por otro lado?')}</summary>
							<form method="POST" action="?/email" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="tpl" value={tplId} /><input type="hidden" name="como" value="manual" /><button class="link chico">{t('Marcar «{tpl}» como enviado', { tpl: t(tpl.name) })}</button></form>
						</details>
					</div>
				{/if}

				<div class="ev-grid">
					{#if ev.status === 'done'}
						{@const recs = ev.applicants.filter((/** @type {any} */ a) => a.recommendation)}
						<div class="box span2"><h5>{t('Resultado')}</h5>
							<div class="stat3">
								<div><b>{ev.applicants.length}</b>{t('Aplicantes')}</div>
								<div><b style="color:var(--ok)">{recs.filter((/** @type {any} */ a) => a.recommendation !== 'not_recommended').length}</b>{t('Recomendados')}</div>
								<div><b style="color:var(--s-c1)">{recs.filter((/** @type {any} */ a) => a.recommendation === 'not_recommended').length}</b>{t('No recomendados')}</div>
							</div>
							{#if !ev.applicants.length}<p class="empty-note" style="margin-top:8px">{t('Todavía no se cargó quiénes participaron.')} {data.admin ? t('Agrégalos abajo, en Aplicantes.') : ''}</p>{/if}
						</div>
						<div class="box"><h5>{t('Seguimiento')}</h5><div class="checks">
							{#each [['informes', 'Informes subidos a Drive'], ['comunicadas', 'Recomendaciones comunicadas'], ['reporte', 'Email «Reporte» a un mes enviado'], ['formulario', 'Formulario de evaluación del evento']] as [k, nm] (k)}
								<form method="POST" action="?/seguimiento" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="k" value={k} /><input type="hidden" name="v" value={String(!ev.seguimiento?.[k])} />
									<label><input type="checkbox" checked={!!ev.seguimiento?.[k]} disabled={!data.admin} onchange={auto} /><span>{t(nm)}</span></label></form>
							{/each}
						</div></div>
					{:else}
						<div class="box"><h5>{t('Cronograma')}</h5><ul class="tl">
							{#each hitos as [d, h], i (i)}
								<li class={i < siguiente || siguiente < 0 ? 'done' : i === siguiente ? 'nx' : ''}>{#if i === siguiente}<b>{h}</b>{:else}{h}{/if}<small>{f(d)}{i === siguiente ? ` · ${t('próximo paso')}` : ''}</small></li>
							{/each}
						</ul></div>
						<div class="box"><h5>{t('Checklist')}</h5><div class="checks">
							{#each ev.checklist as c, i (i)}
								<form method="POST" action="?/check" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="i" value={i} /><input type="hidden" name="hecho" value={String(!c.hecho)} />
									<label><input type="checkbox" checked={c.hecho} disabled={!data.admin} onchange={auto} /><span>{t(c.t)}</span></label></form>
							{/each}
						</div></div>
					{/if}

					<div class="box"><h5>{t('Aplicantes')} · {ev.applicants.length}</h5><div class="mini">
						{#each ev.applicants as a (a.person_id)}
							{@const p = a.person}
							{@const fm = data.formularios[a.person_id]}
							<div class="ap">
								<button type="button" onclick={() => openFicha(p.id)}>
									<span class="av" style="background:{ST[p.stage]?.hex ?? 'var(--dim)'}"><span style="color:var(--deep)">{initials(p)}</span></span>
									<span style="flex:1"><b>{shortName(p)}</b><small>{p.city ? `${p.city}, ` : ''}{t(p.country)}{fm ? ` · ${t('{a}/{b} formularios', { a: fm.aprobados, b: fm.total })}` : ''}{p.stage === 'ass' && p.assessment_step ? ` · ${t(ASS_STEPS[p.assessment_step - 1])}` : ''}</small></span>
									{#if a.recommendation}<span class="chip {a.recommendation === 'not_recommended' ? '' : 'ok'}">{t(REC[/** @type {keyof typeof REC} */ (a.recommendation)])}</span>
									{:else if fm}<span class="chip {fm.aprobados === fm.total ? 'ok' : 'soon'}">{fm.aprobados === fm.total ? t('Listo') : t('Faltan formularios')}</span>{/if}
								</button>
								{#if data.admin}
									<div class="ap-acc">
										{#if yaPaso}<button type="button" class="link chico" onclick={() => { recAbierta = recAbierta === p.id ? null : p.id; recElegida = a.recommendation ?? 'recommended'; }}>{a.recommendation ? t('Cambiar recomendación') : t('Registrar recomendación')}</button>{/if}
										<form method="POST" action="?/aplicante" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="person" value={p.id} /><input type="hidden" name="quitar" value="1" /><button class="link chico">{t('Quitar')}</button></form>
									</div>
									{#if recAbierta === p.id}
										<form class="rec" method="POST" action="?/recomendacion" use:enhance={enviar}>
											<input type="hidden" name="id" value={ev.id} /><input type="hidden" name="person" value={p.id} />
											<select class="field" name="rec" bind:value={recElegida}>{#each Object.entries(REC) as [k, nm] (k)}<option value={k}>{t(nm)}</option>{/each}</select>
											{#if recElegida === 'recommended_with_conditions'}<textarea class="field" name="condiciones" rows="2" placeholder={t('Condiciones')}>{p.recommendation_conditions ?? ''}</textarea>{/if}
											{#if recElegida === 'not_recommended'}<label>{t('Fecha posible de reevaluación (opcional)')}<input class="field" type="date" name="reevaluacion" /></label>{/if}
											{#if p.pipeline_status === 'active'}
												<label class="chk"><input type="checkbox" name="mover" checked /> {recElegida === 'not_recommended' ? t('Sacarlo del pipeline como «no recomendado» (queda en el Archivo)') : p.stage === 'c1' || p.stage === 'c2' ? t('Ya está en Cohort') : t('Pasarlo a Cohort 1')}</label>
											{/if}
											<div class="fila"><button class="btn" disabled={ocupado}>{t('Guardar recomendación')}</button><button type="button" class="btn ghost" onclick={() => (recAbierta = null)}>{t('Cancelar')}</button></div>
										</form>
									{/if}
								{/if}
							</div>
						{:else}<p class="empty-note">{t('Todavía sin aplicantes.')}</p>{/each}
						{#if data.admin && (sumables.length || sumablesFuera.length)}
							<form class="sumar" method="POST" action="?/aplicante" use:enhance={enviar}>
								<input type="hidden" name="id" value={ev.id} />
								<input type="hidden" name="person" value={apElegido?.id ?? ''} />
								{#key ev.id + ':' + ev.applicants.length}
									<Buscador opciones={opcionesAp} etiqueta={t('Aplicante para agregar')}
										placeholder={ev.status === 'done' ? t('Buscar quién participó…') : t('Buscar aplicante en Assessment…')}
										onElegir={(o) => (apElegido = o)} />
								{/key}
								<button class="btn ghost" disabled={ocupado || !apElegido}>{t('Agregar')}</button>
							</form>
						{/if}
					</div></div>

					<div class="box"><h5>{t('Evaluadores')} · {ev.evaluators.length}</h5><div class="mini">
						{#each ev.evaluators as v (v.id)}
							<div class="ap">
								<div class="evr">
									<span class="av" style="background:var(--navy-3);color:var(--ink)">{v.name.replace(/^Pr\.?\s*/i, '').split(' ').slice(0, 2).map((/** @type {string} */ w) => w[0]).join('')}</span>
									<span style="flex:1">{#if v.person_id}<button type="button" class="ev-ficha" onclick={() => openFicha(v.person_id)} title={t('Ver su ficha')}><b>{v.name}</b></button>{:else}<b>{v.name}</b>{/if}<small>{#if accesoEv(v)}{t('Con acceso a la app')}{:else}<span style="color:var(--gold-2)">{t('Sin acceso a la app')}{v.email ? '' : ` · ${t('falta su email')}`}</span>{/if}</small></span>
									{#if data.admin}
										<form method="POST" action="?/evaluador" use:enhance={enviar}><input type="hidden" name="evaluador" value={v.id} />
											<select class="field mini-sel" name="status" value={v.status} onchange={auto} aria-label={t('Confirmación')}><option value="invited">{t('Invitado')}</option><option value="confirmed">{t('Confirmado')}</option><option value="declined">{t('No puede')}</option></select></form>
										<form method="POST" action="?/evaluador" use:enhance={enviar}><input type="hidden" name="evaluador" value={v.id} /><input type="hidden" name="quitar" value="1" /><button class="link chico" aria-label={t('Quitar a {nombre}', { nombre: v.name })}>{t('Quitar')}</button></form>
									{:else}<span class="chip {v.status === 'confirmed' ? 'ok' : 'soon'}">{t({ invited: 'Invitado', confirmed: 'Confirmado', declined: 'No puede' }[/** @type {'invited'} */ (v.status)])}</span>{/if}
								</div>
							</div>
						{:else}<p class="empty-note">{t('Todavía sin evaluadores. Se recomiendan al menos 3.')}</p>{/each}
						{#if data.admin}
							<form class="sumar" method="POST" action="?/evaluador" use:enhance={enviar}>
								<input type="hidden" name="id" value={ev.id} />
								<input type="hidden" name="name" value={evNombre} />
								<input type="hidden" name="person_id" value={evPersona ?? ''} />
								{#key ev.id + ':' + ev.evaluators.length}
									<Buscador opciones={opcionesEv} etiqueta={t('Evaluador para agregar')} placeholder={t('Buscar pastor o escribir el nombre…')} libre
										onEscribir={(x) => { evNombre = x; evPersona = null; }}
										onElegir={(o) => { if (!o) return; const x = /** @type {any} */ (o); evNombre = x.nombre; evEmail = x.email; evPersona = x.persona; }} />
								{/key}
								<input class="field" name="email" type="email" bind:value={evEmail} placeholder={t('Email (para darle acceso)')} aria-label={t('Email del evaluador')} />
								<button class="btn ghost" disabled={ocupado || !evNombre.trim()}>{t('Agregar')}</button>
							</form>
							{#if evPersona}<p class="empty-note">{t('Queda unido a su ficha de pastor.')}</p>{/if}
							{#if ev.evaluators.length && ev.evaluators.length < 3}<p class="empty-note">{t('Se recomiendan al menos 3 evaluadores.')}</p>{/if}
						{/if}
					</div></div>

					<div class="box"><h5>{t('Programa · 2 días')}</h5><table class="prog"><tbody>{#each PROGRAMA as [nm, d], i (i)}<tr><td>{i + 1}</td><td>{t(nm)}</td><td>{d}</td></tr>{/each}</tbody></table></div>

					{#if ev.status !== 'done'}
						<div class="box"><h5>{t('Logística')}</h5><dl>
							<dt>{t('Lugar')}</dt><dd>{ev.venue_name ?? t('A definir')}{ev.venue_address ? ` · ${ev.venue_address}` : ''}</dd>
							{#each ev.logistica as l (l.n)}<dt>{t(l.n)}</dt><dd>{l.detalle ? l.detalle + ' ' : ''}<span class="chip {l.estado === 'resuelto' ? 'apg' : l.estado === 'proceso' ? 'soon' : ''}">{LOG_EST[/** @type {keyof typeof LOG_EST} */ (l.estado)] ? t(LOG_EST[/** @type {keyof typeof LOG_EST} */ (l.estado)]) : l.estado}</span></dd>{/each}
						</dl></div>
					{/if}
					{#if ev.notes}<div class="box"><h5>{t('Notas')}</h5><p class="p-sub" style="white-space:pre-line">{ev.notes}</p></div>{/if}
				</div>
			{/if}
		</div>
	</div>
</section>

{#snippet tarjeta(/** @type {any} */ e)}
	{@const [et, c] = ESTADO[/** @type {keyof typeof ESTADO} */ (e.status)]}
	<a class="ev-card" href="?id={e.id}" data-sveltekit-noscroll aria-current={e.id === data.elegida}
		onclick={() => { if (innerWidth <= 900) setTimeout(() => document.querySelector('.ev-detail')?.scrollIntoView({ behavior: 'smooth' }), 350); }}>
		<div class="t">{e.city}, {t(e.country)}</div>
		<div class="m"><span class="pillst {c}">{t(et)}</span>{rangeTxt(e.start_date, e.end_date)} · {t('{n} aplicantes', { n: e.applicants.length })} · {t('{n} evaluadores', { n: e.evaluators.length })}</div>
	</a>
{/snippet}

<style>
	.paq { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
	.paq .seg { margin-left: 0; }
	.paq .seg button { min-height: 36px; padding: 6px 12px; }
	/* En escritorio la lista y el detalle se desplazan cada uno por su lado: para eso la vista
	   tiene que ocupar todo el alto de <main> (sin esto, el detalle se corta abajo y no baja). */
	.ev-view { height: 100%; }
	.ev-card { color: inherit; text-decoration: none; }
	.ev-aviso { margin-bottom: 14px; padding: 10px 14px; border-radius: 10px; font-size: 13.5px; background: rgba(115, 201, 160, .12); color: var(--ok); }
	.ev-aviso.mal { background: rgba(240, 122, 107, .12); color: var(--danger); }
	.ev-aviso:empty { display: none; }
	.ev-form { display: grid; gap: 10px; margin-bottom: 18px; }
	.ev-form label, .rec label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.dos { display: grid; grid-template-columns: 1fr; gap: 10px; }
	.ancho { grid-column: 1 / -1; }
	.fila { display: flex; flex-wrap: wrap; gap: 8px; }
	.field { width: 100%; }
	.logi-fila { display: grid; grid-template-columns: 1fr; gap: 6px; padding: 8px 0; border-bottom: 1px solid var(--line); }
	.ap { display: grid; gap: 6px; }
	.ap > button, .evr { display: flex; align-items: center; gap: 10px; text-align: left; padding: 8px 10px; border-radius: 12px; border: 1px solid var(--line); }
	.ap-acc { display: flex; gap: 12px; padding-left: 10px; }
	.rec { display: grid; gap: 8px; padding: 10px; border-radius: 12px; background: rgba(0, 26, 41, .45); }
	.chk { display: flex !important; align-items: center; gap: 8px; color: var(--ink) !important; font-size: 13px !important; }
	.sumar { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
	.sumar .field { flex: 1 1 180px; }
	.ev-ficha { background: none; border: 0; padding: 0; color: inherit; font: inherit; cursor: pointer; text-align: left; text-decoration: underline; text-decoration-color: var(--line-2); text-underline-offset: 3px; }
	.ev-ficha:hover { text-decoration-color: var(--gold-2); }
	.mini-sel { width: auto; padding: 6px 8px; font-size: 12px; }
	.link { color: var(--gold-2); text-decoration: underline; text-underline-offset: 3px; font: inherit; }
	.link.chico { font-size: 12.5px; color: var(--muted); }
	.cargar-mano { display: block; margin: -12px 0 18px; min-height: 34px; text-decoration: underline; }
	.span2 { grid-column: 1 / -1; }
	.checks form { display: contents; }
	.tpls { display: flex; flex-wrap: wrap; gap: 6px; }
	.tpl { padding: 7px 12px; border-radius: 999px; border: 1px solid var(--line); font-size: 12.5px; font-weight: 600; color: var(--muted); min-height: 36px; }
	.tpl[aria-pressed='true'] { background: var(--gold); color: var(--deep); border-color: var(--gold); }
	.nota { color: var(--dim); }
	.lbl { font-size: 12px; color: var(--muted); }
	.adj { font-size: 13px; color: var(--gold-2); }
	.dest { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; margin-top: 6px; }
	.dest span { flex: 1; min-width: 0; }
	.dest b { display: block; font-size: 13.5px; }
	.dest small { display: block; font-size: 12px; color: var(--muted); overflow-wrap: anywhere; }
	.dest .link { flex: none; }
	.dest input[type='checkbox'] { width: 18px; height: 18px; accent-color: var(--gold); flex: none; }
	.r-ok { color: var(--ok) !important; }
	.r-mal { color: var(--danger) !important; }
	.manual summary { cursor: pointer; font-size: 12.5px; color: var(--muted); }
	.manual form { margin-top: 6px; }
	@media (min-width: 640px) { .dos { grid-template-columns: 1fr 1fr; } .logi-fila { grid-template-columns: 1.2fr .8fr 1.6fr auto; align-items: center; } }
</style>
