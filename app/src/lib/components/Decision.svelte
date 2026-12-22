<script>
	// Una propuesta de un agente: qué pasó, qué recomienda y lo que haría. Se aprueba, se edita acá mismo,
	// se pide otra versión o se descarta. Nada sale hasta que el administrador toca «Aprobar».
	import { slide } from 'svelte/transition';
	import { RG, ST } from '#lib/catalog.js';
	import { fmtYear, D } from '#lib/format.js';
	import { openFicha } from '#lib/ui.svelte.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ d: any, marcada: boolean, ocupado: boolean, onMarcar: (v: boolean) => void, onAprobar: (datos: any) => void, onPedir: (texto: string) => void, onDescartar: () => void }} */
	let { d, marcada, ocupado, onMarcar, onAprobar, onPedir, onDescartar } = $props();

	const RESP = { coordinator: 'Tú (coordinador)', planter: 'El plantador', mentor: 'El mentor', evaluator: 'El evaluador', team: 'El equipo' };
	/** @type {'' | 'editar' | 'pedir'} */
	let modo = $state('');
	let pedido = $state('');
	const base = () => ({ email_asunto: d.email_asunto ?? '', email_cuerpo: d.email_cuerpo ?? '', siguiente: d.siguiente ?? '', responsable: d.responsable ?? 'coordinator', fecha: d.fecha ?? '' });
	let e = $state(base());
	const p = $derived(d.person);
	const nombre = $derived(p ? `${p.first_name} ${p.last_name}` : '');
	const hora = $derived(new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
	const conEmail = $derived(!!d.email_cuerpo);
	const conAccion = $derived(!!d.siguiente);
	const falta = $derived((conEmail && (!e.email_asunto.trim() || !e.email_cuerpo.trim())) || (conAccion && (!e.siguiente.trim() || !e.fecha)));
	const editada = $derived(JSON.stringify(e) !== JSON.stringify(base()));
	// en lote sale la propuesta tal cual: si la estás editando, se aprueba sola desde su tarjeta
	$effect(() => { if (editada && marcada) onMarcar(false); });
	const esperando = $derived(d.estado === 'cambio');
	const reducido = () => (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
</script>

<article class="dc" class:urg={d.urgente} class:esp={esperando} aria-labelledby="dc-{d.id}">
	<div class="dc-top">
		{#if !esperando}<label class="dc-sel"><input type="checkbox" checked={marcada} disabled={ocupado || editada} title={editada ? t('Con cambios sin aprobar: se aprueba sola') : undefined} onchange={(ev) => onMarcar(ev.currentTarget.checked)} aria-label={t('Marcar «{x}»', { x: d.titulo })} /></label>{/if}
		<div class="dc-cab">
			<h2 id="dc-{d.id}">{d.titulo}</h2>
			<div class="dc-meta">
				{#if d.urgente}<span class="chip late">{t('Urgente')}</span>{/if}
				{#if p}<button type="button" class="dc-link" onclick={() => openFicha(p.id)}>{nombre}</button><span>{p.city}{p.stage ? ` · ${t(ST[p.stage]?.name ?? '')}` : ''}{p.region_id ? ` · ${t(RG[p.region_id]?.name ?? '')}` : ''}</span>
				{:else}<span>{t('Sin ficha en la app')}</span>{/if}
			</div>
		</div>
	</div>

	{#if d.que_paso}<p class="dc-tx"><b>{t('Qué pasó')}</b>{d.que_paso}</p>{/if}
	{#if d.recomendacion}<p class="dc-tx rec"><b>{t('Recomendación')}</b>{d.recomendacion}</p>{/if}

	{#if modo === 'editar'}
		<div class="dc-form" transition:slide={{ duration: reducido() }}>
			{#if conEmail}
				<label>{t('Asunto')}<input class="field" bind:value={e.email_asunto} /></label>
				<label>{t('Email')}<textarea class="field" rows="10" bind:value={e.email_cuerpo}></textarea></label>
			{/if}
			{#if conAccion}
				<label>{t('Próxima acción')}<input class="field" bind:value={e.siguiente} /></label>
				<div class="dc-dos">
					<label>{t('Responsable')}<select class="field" bind:value={e.responsable}>{#each Object.entries(RESP) as [k, n] (k)}<option value={k}>{t(n)}</option>{/each}</select></label>
					<label>{t('Fecha límite')}<input class="field" type="date" bind:value={e.fecha} /></label>
				</div>
			{/if}
		</div>
	{:else}
		{#if conEmail}
			<div class="dc-mail">
				<div class="dc-para"><span>{t('Para')}</span> {p?.email ?? t('sin email')}</div>
				<b>{e.email_asunto}</b>
				<p>{e.email_cuerpo}</p>
			</div>
		{/if}
		{#if conAccion}
			<p class="dc-sig"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg><span>{e.siguiente}<small>{t(RESP[/** @type {keyof typeof RESP} */ (e.responsable)])}{#if e.fecha}{' · '}{fmtYear.format(/** @type {Date} */ (D(e.fecha)))}{/if}</small></span></p>
		{/if}
	{/if}

	{#if esperando}
		<p class="dc-pedido"><b>{t('Pediste')}:</b> «{d.pedido}». {t('El agente lo rehace en su próxima corrida.')}</p>
	{/if}

	{#if modo === 'pedir'}
		<div class="dc-form" transition:slide={{ duration: reducido() }}>
			<label>{t('¿Qué quieres cambiar? Puedes dictarlo.')}<textarea class="field" rows="3" bind:value={pedido} placeholder={t('Ej.: más corto, y pregúntale cómo está su esposa')}></textarea></label>
			<div class="dc-btns"><button class="btn" disabled={ocupado || !pedido.trim()} onclick={() => { onPedir(pedido); modo = ''; pedido = ''; }}>{t('Pedir el cambio')}</button><button class="btn ghost" onclick={() => (modo = '')}>{t('Cancelar')}</button></div>
		</div>
	{:else}
		<div class="dc-btns">
			<button class="btn" disabled={ocupado || falta} onclick={() => onAprobar({ ...(conEmail ? { email_asunto: e.email_asunto, email_cuerpo: e.email_cuerpo } : {}), ...(conAccion ? { siguiente: e.siguiente, responsable: e.responsable, fecha: e.fecha } : {}) })}>
				{ocupado ? t('Un momento…') : conEmail ? t('Aprobar y enviar') : t('Aprobar')}</button>
			{#if conEmail || conAccion}<button class="btn ghost" aria-pressed={modo === 'editar'} disabled={ocupado} onclick={() => (modo = modo === 'editar' ? '' : 'editar')}>{modo === 'editar' ? t('Ver cómo queda') : t('Editar')}</button>{/if}
			<button class="btn ghost" disabled={ocupado} onclick={() => { modo = 'pedir'; pedido = d.pedido ?? ''; }}>{t('Pedir un cambio')}</button>
			<button class="dc-no" disabled={ocupado} onclick={onDescartar}>{t('Descartar')}</button>
		</div>
	{/if}
	<div class="dc-pie">{d.bot?.nombre ?? t('Un agente')} · {hora.format(new Date(d.created_at))}{#if editada}{' · '}<b>{t('Con tus cambios')}</b>{/if}</div>
</article>

<style>
	.dc { display: grid; gap: 14px; padding: 18px; border-radius: 18px; border: 1px solid var(--line-2); background: linear-gradient(165deg, rgba(6, 54, 81, .75), rgba(0, 26, 41, .55)); min-width: 0; }
	.dc.urg { border-color: rgba(240, 122, 107, .5); }
	.dc.esp { border-style: dashed; background: none; }
	.dc-top { display: flex; gap: 12px; align-items: flex-start; }
	.dc-sel { display: grid; place-items: center; width: 44px; height: 44px; margin: -11px -10px -11px -12px; cursor: pointer; flex: none; }
	.dc-sel input { width: 20px; height: 20px; accent-color: var(--gold); }
	.dc-cab { min-width: 0; display: grid; gap: 6px; }
	h2 { font-size: 17px; line-height: 1.35; font-weight: 700; text-wrap: balance; }
	.dc-meta { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; font-size: 12.5px; color: var(--muted); }
	.dc-link { color: var(--gold-2); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; padding: 6px 0; margin: -6px 0; }
	.dc-tx { font-size: 14px; line-height: 1.6; max-width: 68ch; }
	.dc-tx b { display: block; font-size: 12px; color: var(--muted); margin-bottom: 2px; }
	.dc-tx.rec b { color: var(--gold-2); }
	.dc-mail { padding: 14px 16px; border-radius: 12px; background: #F6F3EA; color: #22333d; font-size: 14px; line-height: 1.6; min-width: 0; }
	.dc-mail b { display: block; margin: 2px 0 8px; color: #00263B; }
	.dc-mail p { white-space: pre-wrap; overflow-wrap: anywhere; max-width: 68ch; }
	.dc-para { font-size: 12.5px; color: #51636e; overflow-wrap: anywhere; }
	.dc-sig { display: flex; gap: 10px; font-size: 14px; line-height: 1.45; color: var(--ink); }
	.dc-sig svg { flex: none; margin-top: 2px; color: var(--gold-2); }
	.dc-sig small { display: block; color: var(--muted); font-size: 12.5px; margin-top: 2px; }
	.dc-pedido { font-size: 13.5px; line-height: 1.55; padding: 10px 14px; border-radius: 12px; background: rgba(189, 149, 85, .12); }
	.dc-form { display: grid; gap: 12px; }
	.dc-form label { display: grid; gap: 5px; font-size: 12.5px; color: var(--muted); min-width: 0; }
	.dc-form .field { width: 100%; min-width: 0; font-size: 16px; }
	.dc-dos { display: grid; gap: 12px; }
	.dc-btns { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
	.dc-btns .btn { min-height: 44px; }
	.dc-no { min-height: 44px; padding: 0 12px; font-size: 13px; font-weight: 600; color: var(--muted); }
	.dc-no:hover { color: var(--danger); }
	.dc-pie { font-size: 12px; color: var(--muted); }
	.dc-pie b { color: var(--gold-2); }
	@media (min-width: 640px) { .dc { padding: 22px 24px; } .dc-dos { grid-template-columns: 1fr 1fr; } }
</style>
