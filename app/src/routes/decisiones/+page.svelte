<script>
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Decision from '#lib/components/Decision.svelte';
	import { sb } from '#lib/supabase-browser.js';
	import { prepararGoogle, permisoGmail, armarEmail, enviarEmail } from '#lib/gmail.js';
	import { ST, STAGES } from '#lib/catalog.js';
	import { dueChip, initials, shortName, today } from '#lib/format.js';
	import { ordenarTareas } from '#lib/prioridad.js';
	import { openFicha, toast } from '#lib/ui.svelte.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	/** @type {'dec' | 'tareas' | 'hecho'} */
	let tab = $state('dec');
	let ocupado = $state(0);
	/** @type {Set<number>} */
	let marcadas = $state(new Set());
	const pend = $derived(data.decisiones.filter((d) => d.estado === 'pendiente'));
	const elegidas = $derived(pend.filter((d) => marcadas.has(d.id)));
	const secciones = $derived(ordenarTareas(/** @type {any[]} */ (data.tareas), data, today().toISOString().slice(0, 10)));
	// el número de la pestaña cuenta lo que hay que hacer ya, no lo que está en seguimiento
	const paraYa = $derived(secciones.filter((s) => s.id === 'ahora' || s.id === 'semana').reduce((n, s) => n + s.total, 0));
	/** @type {Record<string, [string, string]>} */
	const SEC = {
		ahora: ['Primero', 'Quien te escribió, quien tiene su evaluación cerca y lo vencido.'],
		semana: ['Esta semana', 'Vencen en los próximos 7 días.'],
		luego: ['Más adelante', 'Tienen fecha. No hace falta mirarlas todavía.'],
		seguimiento: ['En seguimiento', 'Sin fecha: no te piden nada ahora. Si alguna necesita que hagas algo, ponle una fecha.']
	};
	const TABS = $derived(/** @type {const} */ ([['dec', 'Decisiones', data.decisiones.length], ['tareas', 'Tus tareas', paraYa], ['hecho', 'Hecho', 0]]));
	const TIPO = { accion: 'Tarea', contacto: 'Contacto', nota: 'Nota', resumen: 'Resumen', confidencial: 'Confidencial', pausa: 'Pausa' };
	const DESHACE = ['accion', 'contacto', 'nota', 'pausa'];
	const dia = $derived(new Intl.DateTimeFormat(loc(), { weekday: 'long', day: 'numeric', month: 'long' }));
	const hora = $derived(new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit' }));
	/** Movimientos agrupados por día */
	const porDia = $derived.by(() => {
		/** @type {{ dia: string, items: any[] }[]} */
		const out = [];
		for (const h of data.hecho) {
			const k = dia.format(new Date(h.created_at));
			if (out.at(-1)?.dia !== k) out.push({ dia: k, items: [] });
			/** @type {any} */ (out.at(-1)).items.push(h);
		}
		return out;
	});
	onMount(() => { prepararGoogle().catch(() => {}); });

	/** @param {number} id @param {string} estado @param {any} [datos] @param {string | null} [pedido] */
	async function resolver(id, estado, datos = {}, pedido = null) {
		const { error } = await sb().rpc('resolver_decision', { p_id: id, p_estado: estado, p_datos: datos, p_pedido: pedido });
		if (error) throw new Error(error.message);
	}
	/** Envía el email (si hay) y deja todo anotado @param {any} d @param {any} datos @param {string} tk */
	async function hacer(d, datos, tk) {
		if (datos.email_cuerpo) {
			await enviarEmail(tk, armarEmail({ to: [d.person.email], asunto: datos.email_asunto, cuerpo: datos.email_cuerpo }), d.gmail_hilo);
			try { await resolver(d.id, 'aprobada', { ...datos, email_como: 'enviado' }); }
			catch (e) { throw new Error(t('El email a {n} salió, pero no quedó anotado: {e}. No lo apruebes de nuevo.', { n: d.person.first_name, e: /** @type {Error} */ (e).message })); }
		} else await resolver(d.id, 'aprobada', datos);
	}
	const propuesta = (/** @type {any} */ d) => ({ ...(d.email_cuerpo ? { email_asunto: d.email_asunto, email_cuerpo: d.email_cuerpo } : {}), ...(d.siguiente ? { siguiente: d.siguiente, responsable: d.responsable, fecha: d.fecha } : {}) });

	/** @param {any[]} lista @param {(d: any) => any} datosDe */
	async function aprobar(lista, datosDe) {
		const emails = lista.filter((d) => datosDe(d).email_cuerpo);
		if (emails.some((d) => !d.person?.email)) { toast(t('Esta persona no tiene email cargado.')); return; }
		ocupado = lista.length === 1 ? lista[0].id : -1;
		let ok = 0;
		try {
			// primero el permiso: la ventana de Google tiene que abrirse justo después del clic
			const tk = emails.length ? await permisoGmail(data.cuenta) : '';
			if (emails.length && !confirm(emails.length === 1
				? t('¿Enviar el email a {to} desde {from}? Una vez enviado no se puede deshacer.', { to: emails[0].person.email, from: data.cuenta })
				: t('¿Enviar {n} emails desde {from}? Van a: {to}. Una vez enviados no se pueden deshacer.', { n: emails.length, from: data.cuenta, to: emails.map((d) => d.person.email).join(', ') }))) return;
			for (const d of lista) { await hacer(d, datosDe(d), tk); ok++; }
			toast(ok === 1 ? (emails.length ? t('Listo: email enviado y ficha actualizada.') : t('Listo.')) : t('Listo: {n} decisiones aprobadas.', { n: ok }));
		} catch (e) { toast((ok ? t('{n} salieron bien.', { n: ok }) + ' ' : '') + /** @type {Error} */ (e).message); }
		finally { ocupado = 0; marcadas = new Set(); await invalidateAll(); }
	}
	/** @param {() => Promise<void>} f @param {string} listo @param {number} id */
	async function correr(f, listo, id) {
		ocupado = id;
		try { await f(); toast(listo); } catch (e) { toast(/** @type {Error} */ (e).message); }
		ocupado = 0;
		await invalidateAll();
	}
	/** @type {any} */
	let ultima = $state(null);
	async function descartar(/** @type {any} */ d) { await correr(() => resolver(d.id, 'descartada'), t('Descartada.'), d.id); ultima = d; }
	async function deshacer(/** @type {any} */ h) {
		await correr(async () => { const { error } = await sb().rpc('deshacer_hecho', { p_id: h.id }); if (error) throw new Error(error.message); }, t('Deshecho: quedó como antes.'), -h.id - 1);
	}
</script>

<svelte:head><title>{t('Decisiones')} · Pipeline A29</title></svelte:head>

<section class="view scroll active dz">
	<h1 class="bebas">{pend.length === 1 ? t('1 decisión te espera') : pend.length ? t('{n} decisiones te esperan', { n: pend.length }) : t('Nada espera tu decisión')}</h1>
	{#if data.error}<p class="dz-err" role="alert">{t('No se pudo cargar todo: {e}', { e: data.error })}</p>{/if}

	<div class="dz-tabs" role="tablist" aria-label={t('Secciones')}>
		{#each TABS as [k, n, c] (k)}<button role="tab" id="tab-{k}" aria-controls="panel-{k}" aria-selected={tab === k} onclick={() => (tab = k)}>{t(n)}{#if c}{' '}<b>{c}</b>{/if}</button>{/each}
	</div>

	{#if tab === 'dec'}
		<div class="dz-lista" role="tabpanel" id="panel-dec" aria-labelledby="tab-dec">
			{#if ultima}<div class="dz-undo" role="status"><span>{t('Descartaste «{x}».', { x: ultima.titulo })}</span><button type="button" class="dz-link" onclick={() => { const d = ultima; ultima = null; correr(() => resolver(d.id, 'pendiente'), t('Volvió a la lista.'), d.id); }}>{t('Recuperarla')}</button></div>{/if}
			{#each data.decisiones as d (d.id)}
				<Decision {d} marcada={marcadas.has(d.id)} ocupado={ocupado === d.id || ocupado === -1}
					onMarcar={(v) => { const s = new Set(marcadas); if (v) s.add(d.id); else s.delete(d.id); marcadas = s; }}
					onAprobar={(datos) => aprobar([d], () => datos)}
					onPedir={(texto) => correr(() => resolver(d.id, 'cambio', {}, texto), t('Pedido. El agente lo rehace en su próxima corrida.'), d.id)}
					onDescartar={() => descartar(d)} />
			{:else}
				<div class="dz-vacio"><p>{t('Los agentes no tienen nada para consultarte. Cuando algo necesite tu decisión, aparece aquí con el email ya escrito.')}</p>
					{#if data.tareas.length}<button class="btn ghost" onclick={() => (tab = 'tareas')}>{t('Ver tus tareas')}</button>{/if}</div>
			{/each}
		</div>
		{#if elegidas.length > 1}
			<div class="dz-lote" role="region" aria-label={t('Aprobar en lote')}><span>{t('{n} marcadas', { n: elegidas.length })}</span>
				<button class="btn" disabled={!!ocupado} onclick={() => aprobar(elegidas, propuesta)}>{ocupado ? t('Un momento…') : t('Aprobar las {n}', { n: elegidas.length })}</button>
				<button class="dz-link" onclick={() => (marcadas = new Set())}>{t('Ninguna')}</button></div>
		{/if}
	{:else if tab === 'tareas'}
		<div class="dz-tareas" role="tabpanel" id="panel-tareas" aria-labelledby="tab-tareas">
			{#each secciones as s (s.id)}
				<section aria-labelledby="sec-{s.id}">
					<h2 id="sec-{s.id}">{t(SEC[s.id][0])} <b>{s.total}</b></h2>
					<p class="dz-nota">{t(SEC[s.id][1])}</p>
					<div class="todo all">
						{#each s.grupos as g (g.clave)}
							{#if g.items.length === 1}{@render tarea(g.items[0], true)}
							{:else}
								<details class="dz-grupo"><summary><span class="todo-txt"><span class="todo-que">{g.texto}</span><span class="dz-nombres">{t('{n} personas', { n: g.items.length })}: {g.items.map((p) => p.first_name).join(', ')}</span>{#if g.items[0].due_date}{@render cuando(g.items[0])}{/if}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></summary>
									<div class="todo">{#each g.items as p (p.id)}{@render tarea(p, false)}{/each}</div></details>
							{/if}
						{/each}
					</div>
				</section>
			{:else}<p class="empty-note">{t('No tienes tareas pendientes.')}</p>{/each}
		</div>
	{:else}
		<div class="dz-hecho" role="tabpanel" id="panel-hecho" aria-labelledby="tab-hecho">
			{#each porDia as g (g.dia)}
				<h2>{g.dia}</h2>
				<ul>
					{#each g.items as h (h.id)}
						<li class:off={h.deshecho_at}>
							<time datetime={h.created_at}>{hora.format(new Date(h.created_at))}</time>
							<div><p>{#if h.person}<button type="button" class="dz-link" onclick={() => openFicha(h.person.id)}>{h.person.first_name} {h.person.last_name}</button>{' '}{/if}<span>{h.detalle}</span></p>
								<small>{t(TIPO[/** @type {keyof typeof TIPO} */ (h.tipo)])} · {h.bot?.nombre ?? t('La app')}{h.deshecho_at ? ` · ${t('Deshecho')}` : ''}</small></div>
							{#if !h.deshecho_at && DESHACE.includes(h.tipo)}<button class="btn ghost" disabled={!!ocupado} aria-label={t('Deshacer: {x}', { x: h.detalle })} onclick={() => deshacer(h)}>{t('Deshacer')}</button>{/if}
						</li>
					{/each}
				</ul>
			{:else}<p class="empty-note">{t('Todavía no hay movimientos. Aquí queda lo que hagan los agentes y la app, para revisarlo o deshacerlo.')}</p>{/each}
		</div>
	{/if}
</section>

{#snippet cuando(/** @type {any} */ p)}
	{@const due = dueChip(p.due_date)}
	{#if p.motivo}<span class="todo-cuando late">{t(p.motivo.es, p.motivo.vars)}</span>{:else if p.due_date}<span class="todo-cuando {due.cls}">{due.text}</span>{/if}
{/snippet}
{#snippet tarea(/** @type {any} */ p, /** @type {boolean} */ completa)}
	<button type="button" data-person={p.id} onclick={() => openFicha(p.id)}>
		<span class="av" style="background:{STAGES.find((s) => s.id === p.stage)?.hex}"><span style="color:var(--deep)">{initials(p)}</span></span>
		<span class="todo-txt"><span class="todo-quien">{shortName(p)}<i>{p.city} · {t(ST[p.stage]?.name ?? '')}</i></span>{#if completa}<span class="todo-que">{p.next_action}</span>{@render cuando(p)}{/if}</span>
	</button>
{/snippet}

<style>
	.dz { padding: 20px 16px 120px; display: grid; gap: 18px; max-width: 820px; margin: 0 auto; align-content: start; grid-auto-rows: max-content; width: 100%; }
	.dz > * { min-width: 0; }
	.dz h1 { font-size: 44px; line-height: 1; text-wrap: balance; }
	.dz-tabs { display: flex; gap: 18px; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; }
	.dz-tabs button { padding: 12px 0; min-height: 44px; font-size: 14px; font-weight: 600; color: var(--muted); border-bottom: 2px solid transparent; white-space: nowrap; }
	.dz-tabs button[aria-selected='true'] { color: var(--ink); border-color: var(--gold); }
	.dz-tabs b { color: var(--gold-2); }
	.dz-lista { display: grid; gap: 16px; min-width: 0; }
	.dz-vacio { display: grid; gap: 14px; justify-items: start; font-size: 15px; line-height: 1.6; color: var(--muted); max-width: 56ch; }
	.dz-err { font-size: 14px; color: var(--danger); }
	.dz-undo { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; font-size: 13.5px; color: var(--muted); }
	.dz-link { color: var(--gold-2); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; padding: 6px 0; }
	.dz-lote { position: fixed; z-index: 30; left: 50%; transform: translateX(-50%); bottom: calc(76px + env(safe-area-inset-bottom)); display: flex; gap: 14px; align-items: center; padding: 10px 12px 10px 18px; border-radius: 999px; background: #00324d; border: 1px solid var(--line-2); box-shadow: 0 10px 30px rgba(0, 0, 0, .35); font-size: 13.5px; white-space: nowrap; }
	.dz-tareas { display: grid; gap: 28px; min-width: 0; }
	.dz-tareas h2 { font-size: 17px; font-weight: 700; }
	.dz-tareas h2 b { color: var(--gold-2); }
	.dz-nota { font-size: 13px; line-height: 1.5; color: var(--muted); margin: 2px 0 12px; }
	.dz-grupo { border: 1px solid var(--line); border-radius: 12px; background: rgba(0, 26, 41, .22); min-width: 0; }
	.dz-grupo summary { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; padding: 14px; cursor: pointer; list-style: none; }
	.dz-grupo summary::-webkit-details-marker { display: none; }
	.dz-grupo summary svg { flex: none; margin-top: 2px; color: var(--gold-2); transition: transform .2s; }
	.dz-grupo[open] summary svg { transform: rotate(180deg); }
	.dz-grupo > .todo { padding: 0 10px 10px; }
	.dz-grupo > .todo button { align-items: center; }
	.dz-nombres { font-size: 12.5px; line-height: 1.5; color: var(--muted); }
	@media (prefers-reduced-motion: reduce) { .dz-grupo summary svg { transition: none; } }
	.dz-hecho h2 { font-size: 13px; font-weight: 700; color: var(--muted); margin: 18px 0 2px; }
	.dz-hecho h2:first-child { margin-top: 0; }
	.dz-hecho h2::first-letter { text-transform: uppercase; }
	.dz-hecho ul { list-style: none; margin: 0; padding: 0; }
	.dz-hecho li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 14px; padding: 14px 0; border-bottom: 1px solid var(--line); align-items: start; }
	.dz-hecho li.off p span { text-decoration: line-through; color: var(--muted); }
	.dz-hecho time { font-size: 12.5px; color: var(--muted); font-variant-numeric: tabular-nums; padding-top: 3px; }
	.dz-hecho p { font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
	.dz-hecho .dz-link { padding: 0; }
	.dz-hecho small { font-size: 12.5px; color: var(--muted); }
	.dz-hecho .btn { grid-column: 2; justify-self: start; margin-top: 6px; min-height: 40px; }
	@media (min-width: 640px) { .dz-hecho li { grid-template-columns: 52px minmax(0, 1fr) auto; } .dz-hecho .btn { grid-column: 3; margin-top: 0; } }
	@media (min-width: 901px) { .dz { padding: 34px 32px 120px; } .dz h1 { font-size: 56px; } .dz-lote { bottom: 28px; } }
</style>
