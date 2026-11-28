<script>
	import { enhance } from '$app/forms';
	import { ST, COUNTRY_REGION, ASS_STEPS } from '#lib/catalog.js';
	import { rangeTxt, initials, shortName, today } from '#lib/format.js';
	import { openFicha, toast } from '#lib/ui.svelte.js';
	import { copiarTexto } from '#lib/copiar.js';
	import { sb } from '#lib/supabase-browser.js';
	import { downloadPDF, buildPDF } from '#lib/pdf.js';
	import { prepararGoogle, permisoGmail, armarEmail, crearBorrador, enviarEmail, linkBorradores } from '#lib/gmail.js';
	import { armarPaquete, PROGRAMA, LUGAR } from '#lib/paquete.js';
	import { PLANTILLAS, sugerida, primerNombre, linkGmail } from '#lib/emails.js';
	import { firmaLang } from '#lib/emails-ficha.js';
	import AsistenteEvaluacion from '#lib/components/AsistenteEvaluacion.svelte';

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
	const fecha = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
	const f = (/** @type {string} */ iso) => fecha.format(new Date(iso + 'T12:00:00Z'));
	/** §9: cronograma hacia atrás desde la fecha de la evaluación */
	const hitos = $derived(ev ? [
		[mover(ev.start_date, -6), 'Selección de aplicantes'],
		[mover(ev.start_date, -2), 'Formularios y tareas en línea completos'],
		[mover(ev.start_date, -2), 'Entrevista telefónica con cada aplicante'],
		[mover(ev.start_date, -2), 'Email «Invitación · 2 meses antes» a aplicantes'],
		[mover(ev.start_date, -1), 'Email «Aplicantes · 1 mes antes»'],
		[mover(ev.start_date, -1), 'Paquete y email «Evaluadores · 1 mes antes»'],
		[mover(ev.start_date, 0, -14), 'Email «Recordatorio · semanas antes»'],
		[ev.start_date, 'Evaluación presencial'],
		[mover(ev.end_date, 0, 14), 'Informe, recomendación y condiciones'],
		[mover(ev.end_date, 1), 'Email «Reporte» a un mes']
	] : []);
	const siguiente = $derived(hitos.findIndex(([d]) => d >= hoy));
	const dias = $derived(ev ? Math.max(0, Math.round((new Date(ev.start_date + 'T12:00:00Z').getTime() - new Date(hoy + 'T12:00:00Z').getTime()) / 864e5)) : 0);
	const yaPaso = $derived(!!ev && ev.start_date <= hoy);
	const enLista = $derived(new Set((ev?.applicants ?? []).map((/** @type {any} */ a) => a.person_id)));
	// para una próxima: quienes están en Assessment; para una realizada, también Cohort 1 y 2 (ya pudieron avanzar)
	const sumables = $derived(data.candidatos.filter((p) => !enLista.has(p.id) && (ev?.status === 'done' || p.stage === 'ass')));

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

	/** Bytes del paquete para adjuntarlo al email de los evaluadores. @param {any} e */
	async function bytesPaquete(e) {
		const k = await datosPaquete(e);
		return k ? { nombre: k.file, tipo: 'application/pdf', bytes: buildPDF(k.title, k.sub, k.blocks, undefined, k.footer) } : null;
	}
	/** @param {'borradores'|'enviados'} como */
	async function gmail(como) {
		if (!ev || !marcados.length) { toast('Elige al menos una persona con email.'); return; }
		const n = marcados.length;
		gmailOcupado = como; resultado = {};
		try {
			// primero el permiso: la ventana de Google tiene que abrirse justo después del clic
			const tk = await permisoGmail(data.cuenta);
			if (como === 'enviados' && !confirm(`¿Enviar ahora ${n} ${n === 1 ? 'email' : 'emails'} de «${tpl.name}» desde ${data.cuenta}? Una vez enviados no se pueden deshacer.`)) return;
			const adjuntos = [];
			if (tpl.id === 'ev1' && adjPaquete && data.seesPrivate && ev.applicants.length) {
				const p = await bytesPaquete(ev);
				if (!p) throw new Error('No se pudo armar el paquete para adjuntarlo.');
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
					? { texto: `Listo: ${ok} ${ok === 1 ? 'borrador creado' : 'borradores creados'} de «${tpl.name}» en ${data.cuenta}. Revísalos en Gmail y envíalos desde ahí.`, link: linkBorradores(data.cuenta) }
					: { texto: `Listo: ${ok} ${ok === 1 ? 'email enviado' : 'emails enviados'} de «${tpl.name}» desde ${data.cuenta}.`, link: '' };
				marcarComo = como; marcarN = ok;
				await Promise.resolve(); formMarcar?.requestSubmit();
			}
			if (ok < n) toast(`${n - ok} no ${n - ok === 1 ? 'se pudo' : 'se pudieron'} ${como === 'borradores' ? 'crear' : 'enviar'}: mira el detalle en cada persona.`);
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
		toast((await copiarTexto(`${asunto}\n\n${cuerpo}`)) ? 'Texto copiado.' : 'No se pudo copiar: selecciona el texto y cópialo a mano.');
	}

	let armando = $state(false);
	/**
	 * §9: paquete para evaluadores (PDF). Se arma en el navegador con los datos «solo equipo»
	 * de cada aplicante; no pasa por ningún servicio externo. Mismo armado que la maqueta aprobada.
	 * @param {any} e
	 */
	async function descargarPaquete(e) {
		if (!e.applicants.length) { toast('Agrega aplicantes antes de descargar el paquete.'); return; }
		armando = true;
		const k = await datosPaquete(e);
		armando = false;
		if (!k) return;
		downloadPDF(k.file, k.title, k.sub, k.blocks, undefined, k.footer);
		toast('Se descargó el paquete para evaluadores en PDF.');
	}
	/** Lee las fichas y los datos «solo equipo» de los aplicantes y arma el contenido del paquete. @param {any} e */
	async function datosPaquete(e) {
		const ids = e.applicants.map((/** @type {any} */ a) => a.person_id);
		const [pr, pv] = await Promise.all([
			sb().from('people').select('id, first_name, last_name, city, country, birth_date, spouse_name, church_name, is_example').in('id', ids),
			sb().from('person_private').select('person_id, bio_summary, form_highlights, strengths, growth_areas, questions_eval').in('person_id', ids)
		]);
		if (pr.error || pv.error) { toast('No se pudo armar el paquete: ' + (pr.error ?? pv.error)?.message); return null; }
		return armarPaquete(e, pr.data ?? [], pv.data ?? [], today());
	}
</script>

<svelte:head><title>Evaluaciones presenciales · Pipeline A29</title></svelte:head>

{#if asistente}
	<AsistenteEvaluacion hoy={data.hoy} nombre={(data.yo.name ?? '').split(' ')[0]} candidatos={data.candidatos} eventos={data.eventos} conAcceso={data.conAcceso} onCerrar={() => (asistente = false)} />
{/if}

<section class="view active ev-view">
	<div class="ev">
		<div class="ev-list">
			<div class="eyebrow">Assessment</div>
			<h1 class="bebas">Evaluaciones presenciales</h1>
			{#if data.admin}
				<button class="btn new-eval" type="button" onclick={() => (asistente = true)}>＋ Organizar nueva evaluación presencial</button>
				<button class="link chico cargar-mano" type="button" onclick={() => (modo = 'nueva')}>O cargarla a mano (por ejemplo, una ya realizada)</button>
			{/if}
			<div class="ev-group">Próximas</div>
			{#each proximas as e (e.id)}{@render tarjeta(e)}{:else}<p class="p-sub">No hay evaluaciones planificadas.</p>{/each}
			<div class="ev-group">Realizadas</div>
			{#each pasadas as e (e.id)}{@render tarjeta(e)}{:else}<p class="p-sub">Todavía no hay evaluaciones realizadas.</p>{/each}
		</div>

		<div class="ev-detail">
			{#if form?.error}<p class="ev-aviso mal" role="alert">{form.error}</p>
			{:else if avisoGmail}<p class="ev-aviso" role="status">{avisoGmail.texto}{#if avisoGmail.link} <a href={avisoGmail.link} target="_blank" rel="noopener noreferrer">Abrir Borradores de Gmail</a>{/if}</p>
			{:else if form?.ok}<p class="ev-aviso" role="status">{form.ok}</p>{/if}

			{#if modo === 'nueva' || (modo === 'editar' && ev)}
				{@const x = modo === 'editar' ? ev : null}
				<form class="box ev-form" method="POST" action="?/guardar" use:enhance={enviar}>
					<h5>{x ? 'Editar evaluación presencial' : 'Nueva evaluación presencial'}</h5>
					{#if x}<input type="hidden" name="id" value={x.id} />{/if}
					<div class="dos">
						<label>País<select class="field" name="country" value={x?.country ?? ''} required><option value="" disabled>Elige…</option>{#each Object.keys(COUNTRY_REGION) as c (c)}<option value={c}>{c}</option>{/each}</select></label>
						<label>Ciudad<input class="field" name="city" value={x?.city ?? ''} required /></label>
						<label>Desde<input class="field" type="date" name="start_date" value={x?.start_date ?? ''} required /></label>
						<label>Hasta<input class="field" type="date" name="end_date" value={x?.end_date ?? ''} /></label>
						<label>Tipo de lugar<select class="field" name="venue_type" value={x?.venue_type ?? ''}><option value="">Todavía no</option>{#each Object.entries(LUGAR) as [k, t] (k)}<option value={k}>{t}</option>{/each}</select></label>
						<label>Nombre del lugar<input class="field" name="venue_name" value={x?.venue_name ?? ''} /></label>
						<label class="ancho">Dirección<input class="field" name="venue_address" value={x?.venue_address ?? ''} /></label>
						<label>Estado<select class="field" name="status" value={x?.status ?? 'draft'}>{#each Object.entries(ESTADO) as [k, [t]] (k)}<option value={k}>{t}</option>{/each}</select></label>
						<label class="ancho">Notas<textarea class="field" name="notes" rows="2">{x?.notes ?? ''}</textarea></label>
					</div>
					{#if !x}<p class="empty-note">Conviene planificarla con unos 6 meses de anticipación. Después de crearla agregas los aplicantes, los evaluadores y la logística.</p>{/if}
					<div class="fila"><button class="btn" disabled={ocupado}>{x ? 'Guardar' : 'Crear evaluación'}</button><button type="button" class="btn ghost" onclick={() => (modo = '')}>Cancelar</button></div>
				</form>
			{:else if !ev}
				<p class="p-sub">Elige una evaluación de la lista.</p>
			{:else}
				{@const [estT, estC] = ESTADO[/** @type {keyof typeof ESTADO} */ (ev.status)]}
				<div class="ev-hero">
					<div>
						<div class="eyebrow">Evaluación presencial · <span class="pillst {estC}">{estT}</span></div>
						<h2 class="bebas">{ev.city}, {ev.country}</h2>
						<div class="meta">{rangeTxt(ev.start_date, ev.end_date)} · {ev.venue_name ? `${ev.venue_type ? LUGAR[/** @type {keyof typeof LUGAR} */ (ev.venue_type)] + ': ' : ''}${ev.venue_name}` : 'Lugar a definir'}</div>
					</div>
					{#if !yaPaso && ev.status !== 'cancelled'}<div class="count"><b>{dias}</b><span>días para la evaluación</span></div>{/if}
				</div>

				{#if data.admin || data.seesPrivate}
					<div class="ev-actions">
						{#if data.seesPrivate && ev.status !== 'cancelled'}<button class="btn" onclick={() => descargarPaquete(ev)} disabled={armando}>{armando ? 'Armando el paquete…' : 'Descargar paquete para evaluadores (PDF)'}</button>{/if}
						{#if data.admin}
							<button class="btn ghost" onclick={() => (modo = 'editar')}>Editar datos</button>
							{#if ev.status !== 'done'}<button class="btn ghost" onclick={() => (modo = modo === 'logistica' ? '' : 'logistica')}>Editar logística</button>{/if}
							{#if ev.status !== 'cancelled'}<button class="btn ghost" onclick={() => (modo === 'email' ? (modo = '') : abrirEmails())} aria-expanded={modo === 'email'}>Emails tipo</button>{/if}
						{/if}
					</div>
				{/if}

				{#if modo === 'logistica'}
					<form class="box ev-form" method="POST" action="?/logistica" use:enhance={enviar}>
						<h5>Logística</h5>
						<input type="hidden" name="id" value={ev.id} /><input type="hidden" name="items" value={JSON.stringify(logi)} />
						{#each logi as l, i (i)}
							<div class="logi-fila">
								<input class="field" bind:value={l.n} aria-label="Necesidad" />
								<select class="field" bind:value={l.estado} aria-label="Estado">{#each Object.entries(LOG_EST) as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
								<input class="field" bind:value={l.detalle} placeholder="Proveedor, costo, contacto…" aria-label="Detalle" />
								<button type="button" class="link chico" onclick={() => logi.splice(i, 1)}>Quitar</button>
							</div>
						{/each}
						<button type="button" class="link" onclick={() => logi.push({ n: '', estado: 'pendiente', detalle: '' })}>＋ Agregar otra necesidad (por ejemplo, visas)</button>
						<div class="fila"><button class="btn" disabled={ocupado}>Guardar logística</button><button type="button" class="btn ghost" onclick={() => (modo = '')}>Cancelar</button></div>
					</form>
				{/if}

				{#if modo === 'email'}
					<div class="box ev-form">
						<h5>Emails tipo</h5>
						<div class="tpls" role="group" aria-label="Plantilla">
							{#each PLANTILLAS as t (t.id)}
								<button type="button" class="tpl" aria-pressed={t.id === tplId} onclick={() => cargar(t.id)}>{t.name}{enviados[t.id] ? ' ✓' : ''}{t.id === sug ? ' · sugerida' : ''}</button>
							{/each}
						</div>
						<div class="tpls" role="group" aria-label="Idioma del email">
							{#each [['es', 'Español'], ['en', 'Inglés']] as [k, n] (k)}<button type="button" class="tpl" aria-pressed={lang === k} onclick={() => cargar(tplId, /** @type {'es'|'en'} */ (k))}>{n}</button>{/each}
						</div>
						{#if enviados[tplId]}{@const m = marcaDe(enviados[tplId])}<p class="empty-note">Ya hecho el {f(m.fecha)}: {COMO[/** @type {keyof typeof COMO} */ (m.como)] ?? 'marcado como enviado'}{m.n ? ` (${m.n})` : ''}.</p>{/if}
						<label>Asunto<input class="field" bind:value={asunto} /></label>
						<label><span>Mensaje <span class="nota">· {'{nombre}'} se reemplaza por el nombre de cada persona</span></span><textarea class="field" rows="16" bind:value={cuerpo}></textarea></label>
						{#if tpl.id === 'ev1' && data.seesPrivate}
							<label class="chk"><input type="checkbox" bind:checked={adjPaquete} /> Adjuntar el paquete para evaluadores (PDF){ev.applicants.length ? '' : ' · todavía no hay aplicantes'}</label>
						{:else if tpl.adjunto}<p class="adj"><b>Adjunto:</b> {tpl.adjunto}</p>{/if}
						<div>
							<div class="lbl">Para · {tpl.to === 'ev' ? 'evaluadores' : 'aplicantes'}</div>
							{#each dest as d (d.key)}
								{@const r = resultado[d.key]}
								<div class="dest">
									<input type="checkbox" value={d.key} bind:group={elegidos} disabled={!d.to.length || !!gmailOcupado} aria-label="Incluir a {d.name}" />
									<span><b>{d.name}</b><small>{d.to[0] ?? 'Sin email: complétalo en la ficha'}{d.cc.length ? ` · con copia a ${d.cc.join(', ')}` : ''}</small>
										{#if r}<small class={r === 'ok' ? 'r-ok' : 'r-mal'}>{r === 'ok' ? (gmailOcupado === 'enviados' || marcarComo === 'enviados' ? 'Enviado ✓' : 'Borrador creado ✓') : r}</small>{/if}</span>
									<a class="link chico" href={linkDe(d)} target="_blank" rel="noopener noreferrer" onclick={() => { if (!abiertos.includes(d.key)) abiertos.push(d.key); }}>{abiertos.includes(d.key) ? 'Abierto en Gmail ✓' : 'Abrir en Gmail'}</a>
								</div>
							{:else}<p class="empty-note">Todavía no hay {tpl.to === 'ev' ? 'evaluadores' : 'aplicantes'} en esta evaluación.</p>{/each}
						</div>
						<p class="empty-note"><b>Crear borradores</b> deja un borrador por persona en el Gmail de {data.cuenta || 'tu cuenta'}, con todo completo: lo revisas y lo envías desde Gmail. <b>Enviar ahora</b> lo envía directo desde la app, sin pasar por borradores. La primera vez Google te pide permiso para usar tu Gmail. En los dos casos queda registrado y se tilda «{tpl.check}» en el checklist.</p>
						<div class="fila">
							<button type="button" class="btn" disabled={!!gmailOcupado || !marcados.length} onclick={() => gmail('borradores')}>{gmailOcupado === 'borradores' ? 'Creando borradores…' : `Crear ${marcados.length === 1 ? 'borrador' : `${marcados.length} borradores`} en Gmail`}</button>
							<button type="button" class="btn ghost" disabled={!!gmailOcupado || !marcados.length || tpl.id === 'rep'} title={tpl.id === 'rep' ? 'El reporte lleva un PDF por aplicante: créalo como borrador y adjúntalo en Gmail' : undefined} onclick={() => gmail('enviados')}>{gmailOcupado === 'enviados' ? 'Enviando…' : 'Enviar ahora'}</button>
							<button type="button" class="btn ghost" onclick={copiar}>Copiar texto</button>
							<button type="button" class="btn ghost" onclick={() => (modo = '')}>Cerrar</button>
						</div>
						<!-- registra lo hecho en Gmail sin cerrar el panel (así se ve el resultado de cada persona) -->
						<form bind:this={formMarcar} method="POST" action="?/email" use:enhance={() => async ({ update }) => { await update({ reset: false, invalidateAll: true }); }} hidden>
							<input type="hidden" name="id" value={ev.id} /><input type="hidden" name="tpl" value={tplId} /><input type="hidden" name="como" value={marcarComo} /><input type="hidden" name="n" value={marcarN} />
						</form>
						<details class="manual"><summary>¿Lo enviaste por otro lado?</summary>
							<form method="POST" action="?/email" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="tpl" value={tplId} /><input type="hidden" name="como" value="manual" /><button class="link chico">Marcar «{tpl.name}» como enviado</button></form>
						</details>
					</div>
				{/if}

				<div class="ev-grid">
					{#if ev.status === 'done'}
						{@const recs = ev.applicants.filter((/** @type {any} */ a) => a.recommendation)}
						<div class="box span2"><h5>Resultado</h5>
							<div class="stat3">
								<div><b>{ev.applicants.length}</b>Aplicantes</div>
								<div><b style="color:var(--ok)">{recs.filter((/** @type {any} */ a) => a.recommendation !== 'not_recommended').length}</b>Recomendados</div>
								<div><b style="color:var(--s-c1)">{recs.filter((/** @type {any} */ a) => a.recommendation === 'not_recommended').length}</b>No recomendados</div>
							</div>
							{#if !ev.applicants.length}<p class="empty-note" style="margin-top:8px">Todavía no se cargó quiénes participaron. {data.admin ? 'Agrégalos abajo, en Aplicantes.' : ''}</p>{/if}
						</div>
						<div class="box"><h5>Seguimiento</h5><div class="checks">
							{#each [['informes', 'Informes subidos a Drive'], ['comunicadas', 'Recomendaciones comunicadas'], ['reporte', 'Email «Reporte» a un mes enviado'], ['formulario', 'Formulario de evaluación del evento']] as [k, t] (k)}
								<form method="POST" action="?/seguimiento" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="k" value={k} /><input type="hidden" name="v" value={String(!ev.seguimiento?.[k])} />
									<label><input type="checkbox" checked={!!ev.seguimiento?.[k]} disabled={!data.admin} onchange={auto} /><span>{t}</span></label></form>
							{/each}
						</div></div>
					{:else}
						<div class="box"><h5>Cronograma</h5><ul class="tl">
							{#each hitos as [d, t], i (i)}
								<li class={i < siguiente || siguiente < 0 ? 'done' : i === siguiente ? 'nx' : ''}>{#if i === siguiente}<b>{t}</b>{:else}{t}{/if}<small>{f(d)}{i === siguiente ? ' · próximo paso' : ''}</small></li>
							{/each}
						</ul></div>
						<div class="box"><h5>Checklist</h5><div class="checks">
							{#each ev.checklist as c, i (i)}
								<form method="POST" action="?/check" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="i" value={i} /><input type="hidden" name="hecho" value={String(!c.hecho)} />
									<label><input type="checkbox" checked={c.hecho} disabled={!data.admin} onchange={auto} /><span>{c.t}</span></label></form>
							{/each}
						</div></div>
					{/if}

					<div class="box"><h5>Aplicantes · {ev.applicants.length}</h5><div class="mini">
						{#each ev.applicants as a (a.person_id)}
							{@const p = a.person}
							{@const fm = data.formularios[a.person_id]}
							<div class="ap">
								<button type="button" onclick={() => openFicha(p.id)}>
									<span class="av" style="background:{ST[p.stage]?.hex ?? 'var(--dim)'}"><span style="color:var(--deep)">{initials(p)}</span></span>
									<span style="flex:1"><b>{shortName(p)}</b><small>{p.city}, {p.country}{fm ? ` · ${fm.aprobados}/${fm.total} formularios` : ''}{p.stage === 'ass' && p.assessment_step ? ` · ${ASS_STEPS[p.assessment_step - 1]}` : ''}</small></span>
									{#if a.recommendation}<span class="chip {a.recommendation === 'not_recommended' ? '' : 'ok'}">{REC[/** @type {keyof typeof REC} */ (a.recommendation)]}</span>
									{:else if fm}<span class="chip {fm.aprobados === fm.total ? 'ok' : 'soon'}">{fm.aprobados === fm.total ? 'Listo' : 'Faltan formularios'}</span>{/if}
								</button>
								{#if data.admin}
									<div class="ap-acc">
										{#if yaPaso}<button type="button" class="link chico" onclick={() => { recAbierta = recAbierta === p.id ? null : p.id; recElegida = a.recommendation ?? 'recommended'; }}>{a.recommendation ? 'Cambiar recomendación' : 'Registrar recomendación'}</button>{/if}
										<form method="POST" action="?/aplicante" use:enhance={enviar}><input type="hidden" name="id" value={ev.id} /><input type="hidden" name="person" value={p.id} /><input type="hidden" name="quitar" value="1" /><button class="link chico">Quitar</button></form>
									</div>
									{#if recAbierta === p.id}
										<form class="rec" method="POST" action="?/recomendacion" use:enhance={enviar}>
											<input type="hidden" name="id" value={ev.id} /><input type="hidden" name="person" value={p.id} />
											<select class="field" name="rec" bind:value={recElegida}>{#each Object.entries(REC) as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
											{#if recElegida === 'recommended_with_conditions'}<textarea class="field" name="condiciones" rows="2" placeholder="Condiciones">{p.recommendation_conditions ?? ''}</textarea>{/if}
											{#if recElegida === 'not_recommended'}<label>Fecha posible de reevaluación (opcional)<input class="field" type="date" name="reevaluacion" /></label>{/if}
											{#if p.pipeline_status === 'active'}
												<label class="chk"><input type="checkbox" name="mover" checked /> {recElegida === 'not_recommended' ? 'Sacarlo del pipeline como «no recomendado» (queda en el Archivo)' : p.stage === 'c1' || p.stage === 'c2' ? 'Ya está en Cohort' : 'Pasarlo a Cohort 1'}</label>
											{/if}
											<div class="fila"><button class="btn" disabled={ocupado}>Guardar recomendación</button><button type="button" class="btn ghost" onclick={() => (recAbierta = null)}>Cancelar</button></div>
										</form>
									{/if}
								{/if}
							</div>
						{:else}<p class="empty-note">Todavía sin aplicantes.</p>{/each}
						{#if data.admin && sumables.length}
							<form class="sumar" method="POST" action="?/aplicante" use:enhance={enviar}>
								<input type="hidden" name="id" value={ev.id} />
								<select class="field" name="person" required aria-label="Aplicante para agregar">
									<option value="">{ev.status === 'done' ? 'Agregar quién participó…' : 'Agregar aplicante en Assessment…'}</option>
									{#each sumables as p (p.id)}<option value={p.id}>{shortName(p)} · {p.city} · {p.stage === 'ass' ? `paso ${p.assessment_step ?? 1}${p.assessment_step === 3 ? ' (pronto)' : ''}` : ST[p.stage]?.name}</option>{/each}
								</select>
								<button class="btn ghost" disabled={ocupado}>Agregar</button>
							</form>
						{/if}
					</div></div>

					<div class="box"><h5>Evaluadores · {ev.evaluators.length}</h5><div class="mini">
						{#each ev.evaluators as v (v.id)}
							<div class="ap">
								<div class="evr">
									<span class="av" style="background:var(--navy-3);color:var(--ink)">{v.name.replace(/^Pr\.?\s*/i, '').split(' ').slice(0, 2).map((/** @type {string} */ w) => w[0]).join('')}</span>
									<span style="flex:1"><b>{v.name}</b><small>{#if accesoEv(v)}Con acceso a la app{:else}<span style="color:var(--gold-2)">Sin acceso a la app{v.email ? '' : ' · falta su email'}</span>{/if}</small></span>
									{#if data.admin}
										<form method="POST" action="?/evaluador" use:enhance={enviar}><input type="hidden" name="evaluador" value={v.id} />
											<select class="field mini-sel" name="status" value={v.status} onchange={auto} aria-label="Confirmación"><option value="invited">Invitado</option><option value="confirmed">Confirmado</option><option value="declined">No puede</option></select></form>
										<form method="POST" action="?/evaluador" use:enhance={enviar}><input type="hidden" name="evaluador" value={v.id} /><input type="hidden" name="quitar" value="1" /><button class="link chico" aria-label="Quitar a {v.name}">Quitar</button></form>
									{:else}<span class="chip {v.status === 'confirmed' ? 'ok' : 'soon'}">{{ invited: 'Invitado', confirmed: 'Confirmado', declined: 'No puede' }[/** @type {'invited'} */ (v.status)]}</span>{/if}
								</div>
							</div>
						{:else}<p class="empty-note">Todavía sin evaluadores. Se recomiendan al menos 3.</p>{/each}
						{#if data.admin}
							<form class="sumar" method="POST" action="?/evaluador" use:enhance={enviar}>
								<input type="hidden" name="id" value={ev.id} />
								<input class="field" name="name" placeholder="Nombre (Pr. …)" required aria-label="Nombre del evaluador" />
								<input class="field" name="email" type="email" placeholder="Email (para darle acceso)" aria-label="Email del evaluador" />
								<button class="btn ghost" disabled={ocupado}>Agregar</button>
							</form>
							{#if ev.evaluators.length && ev.evaluators.length < 3}<p class="empty-note">Se recomiendan al menos 3 evaluadores.</p>{/if}
						{/if}
					</div></div>

					<div class="box"><h5>Programa · 2 días</h5><table class="prog"><tbody>{#each PROGRAMA as [t, d], i (i)}<tr><td>{i + 1}</td><td>{t}</td><td>{d}</td></tr>{/each}</tbody></table></div>

					{#if ev.status !== 'done'}
						<div class="box"><h5>Logística</h5><dl>
							<dt>Lugar</dt><dd>{ev.venue_name ?? 'A definir'}{ev.venue_address ? ` · ${ev.venue_address}` : ''}</dd>
							{#each ev.logistica as l (l.n)}<dt>{l.n}</dt><dd>{l.detalle ? l.detalle + ' ' : ''}<span class="chip {l.estado === 'resuelto' ? 'apg' : l.estado === 'proceso' ? 'soon' : ''}">{LOG_EST[/** @type {keyof typeof LOG_EST} */ (l.estado)] ?? l.estado}</span></dd>{/each}
						</dl></div>
					{/if}
					{#if ev.notes}<div class="box"><h5>Notas</h5><p class="p-sub" style="white-space:pre-line">{ev.notes}</p></div>{/if}
				</div>
			{/if}
		</div>
	</div>
</section>

{#snippet tarjeta(/** @type {any} */ e)}
	{@const [t, c] = ESTADO[/** @type {keyof typeof ESTADO} */ (e.status)]}
	<a class="ev-card" href="?id={e.id}" data-sveltekit-noscroll aria-current={e.id === data.elegida}
		onclick={() => { if (innerWidth <= 900) setTimeout(() => document.querySelector('.ev-detail')?.scrollIntoView({ behavior: 'smooth' }), 350); }}>
		<div class="t">{e.city}, {e.country}</div>
		<div class="m"><span class="pillst {c}">{t}</span>{rangeTxt(e.start_date, e.end_date)} · {e.applicants.length} aplicantes · {e.evaluators.length} evaluadores</div>
	</a>
{/snippet}

<style>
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
