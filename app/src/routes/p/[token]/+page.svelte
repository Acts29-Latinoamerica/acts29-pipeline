<script>
	// Link público (PRODUCT.md §9d-bis): Red, Actividades y Reporte anual para sustentadores y partners.
	// Sin fichas, sin nombres de aplicantes, sin gastos.
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import LatamMap from '#lib/components/LatamMap.svelte';
	import ChurchCard from '#lib/components/ChurchCard.svelte';
	import Boletin from '#lib/components/Boletin.svelte';
	import { STAGES, MEMBER_TYPES, REGIONS, RG, cityLL } from '#lib/catalog.js';
	import { TIPO_ACT, TIPOS_ACT, MESES } from '#lib/actividades.js';
	import { norm, rangeTxt } from '#lib/format.js';
	import { t, lang as uiLang } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
	const cant = (/** @type {number} */ n, /** @type {string} */ uno, /** @type {string} */ varios) => (n === 1 ? t(uno) : t(varios, { n }));

	const VISTAS = [['red', 'Red'], ['acts', 'Actividades'], ['reporte', 'Reporte anual']];
	let vista = $state(/** @type {string} */ ('red'));
	$effect(() => { const v = page.url.searchParams.get('v'); if (v && VISTAS.some(([k]) => k === v)) vista = v; });
	/** @param {string} v */
	function ir(v) { vista = v; const u = new URL(page.url.href); u.searchParams.set('v', v); history.replaceState(history.state, '', u); }

	const caps = { admin: false, team: false };
	const medio = (/** @type {string} */ id, /** @type {number} */ tam) => `/p/${data.token}/medio/${id}${tam ? `?tam=${tam}` : ''}`;

	// ---------- Red ----------
	const pipeline = $derived(/** @type {{ region_id: string, stage: string, n: number }[]} */ (data.red?.pipeline ?? []));
	const churches = $derived((data.red?.iglesias ?? []).map((/** @type {any} */ c) => ({ ...c, pastors: c.pastors.map((/** @type {string} */ name) => ({ person_id: null, name })) })));
	let mode = $state(/** @type {'members'|'pipeline'} */ ('pipeline'));
	/** @type {string | null} */ let region = $state(null);
	/** @type {number | null} */ let selChurch = $state(null);
	const totalPipe = $derived(pipeline.reduce((s, x) => s + x.n, 0));
	const nPastores = $derived(churches.reduce((/** @type {number} */ s, /** @type {any} */ c) => s + c.pastors.length, 0));

	/** @param {string} rid */
	function counts(rid) {
		if (mode === 'pipeline') {
			const ps = pipeline.filter((x) => x.region_id === rid);
			return { total: ps.reduce((s, x) => s + x.n, 0), pastors: 0, by: STAGES.map((s) => ({ ...s, n: ps.filter((x) => x.stage === s.id).reduce((a, x) => a + x.n, 0) })) };
		}
		const cs = churches.filter((/** @type {any} */ c) => c.region_id === rid);
		return { total: cs.length, pastors: cs.reduce((/** @type {number} */ s, /** @type {any} */ c) => s + c.pastors.length, 0), by: MEMBER_TYPES.map((x) => ({ ...x, n: cs.filter((/** @type {any} */ c) => c.kind === x.id).length })) };
	}
	const totals = $derived(Object.fromEntries(REGIONS.map((r) => [r.id, counts(r.id).total])));
	const dots = $derived.by(() => {
		if (!region || mode === 'pipeline') return [];
		/** @type {Map<string, { key: string, ll: number[], n: number, city: string }>} */
		const m = new Map();
		for (const c of churches.filter((/** @type {any} */ c) => c.region_id === region)) {
			const ll = cityLL(c.region_id, c.country, c.city) ?? (c.address_lat != null ? [c.address_lng, c.address_lat] : null);
			if (!ll) continue;
			const k = c.country + '|' + c.city;
			const d = m.get(k) ?? { key: k, ll, n: 0, city: c.city };
			d.n++; m.set(k, d);
		}
		return [...m.values()];
	});
	const sel = $derived(churches.find((/** @type {any} */ c) => c.id === selChurch && c.address_lat != null));
	const highlight = $derived(sel ? { ll: [sel.address_lng, sel.address_lat], name: sel.name } : null);
	const panelData = $derived(region ? counts(region) : null);
	const regionChurches = $derived(region ? churches.filter((/** @type {any} */ c) => c.region_id === region) : []);
	/** @type {HTMLElement | undefined} */ let panel = $state();
	/** @param {string} id */
	async function openRegion(id) { region = id; selChurch = null; await tick(); setTimeout(() => /** @type {HTMLElement | null | undefined} */ (panel?.querySelector('.close'))?.focus({ preventScroll: true }), 350); }
	function closeRegion() { region = null; selChurch = null; }
	let touch = $state(false);
	onMount(() => { touch = matchMedia('(hover: none)').matches; });

	// ---------- Actividades ----------
	// mismas vistas que Red › Actividades en la app: línea de tiempo (por defecto) y por región
	const acts = $derived(/** @type {any[]} */ (data.actividades ?? []));
	const hoyIso = new Date().toISOString().slice(0, 10);
	let filtroRegion = $state('all');
	let filtroTipo = $state('all');
	let q = $state('');
	let formato = $state(/** @type {'tiempo'|'region'} */ ('tiempo'));
	let anio = $state(new Date().getFullYear());
	const actsVisibles = $derived(acts.filter((a) => (filtroRegion === 'all' || a.region_id === filtroRegion) && (filtroTipo === 'all' || a.type === filtroTipo)
		&& (!q || norm(`${a.name} ${a.city} ${a.country}`).includes(norm(q)))));
	const pasadas = $derived(actsVisibles.filter((a) => a.start_date <= hoyIso));
	const anios = $derived([...new Set([...actsVisibles.map((a) => +a.start_date.slice(0, 4)), new Date().getFullYear()])].sort((x, y) => y - x));
	const tiposConActs = $derived(TIPOS_ACT.filter(([id]) => acts.some((a) => a.type === id)));
	const portadaDe = (/** @type {any} */ a) => a.cover ?? a.media.find((/** @type {any} */ m) => m.kind === 'img')?.id ?? null;
	const cuentaDe = (/** @type {any} */ a) => {
		const f = a.media.filter((/** @type {any} */ m) => m.kind === 'img').length, v = a.media.length - f;
		return [f ? t(f === 1 ? '{n} foto' : '{n} fotos', { n: f }) : '', v ? t(v === 1 ? '{n} video' : '{n} videos', { n: v }) : ''].filter(Boolean).join(' · ') || t('Sin fotos');
	};
	/** @type {any} */ let abierta = $state(null);
	let foto = $state(0);
	$effect(() => {
		if (!abierta) return;
		const k = (/** @type {KeyboardEvent} */ e) => {
			if (e.key === 'Escape') abierta = null;
			if (e.key === 'ArrowRight') foto = Math.min(abierta.media.length - 1, foto + 1);
			if (e.key === 'ArrowLeft') foto = Math.max(0, foto - 1);
		};
		addEventListener('keydown', k);
		return () => removeEventListener('keydown', k);
	});

	// el alto del encabezado define el de cada vista (como en la app: --hh), así cada pestaña tiene su scroll
	/** @type {HTMLElement | undefined} */ let headEl = $state();
	$effect(() => {
		const el = headEl;
		if (!el) return;
		const set = () => document.documentElement.style.setProperty('--hh', el.offsetHeight + 'px');
		set();
		const ro = new ResizeObserver(set);
		ro.observe(el);
		return () => ro.disconnect();
	});

	// ---------- Reporte ----------
	let langRep = $state(/** @type {'es'|'en'} */ (uiLang() === 'en' ? 'en' : 'es'));
</script>

<svelte:head>
	<title>{t('Acts 29 América Latina · La red hoy')}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if !data.valido}
	<main class="state-page" style="height:auto">
		<section class="state-card">
			<img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" style="height:40px;width:auto;align-self:flex-start" />
			<h1 class="bebas">{t('Este link ya no funciona')}</h1>
			<p>{t('Puede que lo hayan apagado o que esté incompleto. Pide uno nuevo al equipo de Acts 29 América Latina.')}</p>
		</section>
	</main>
{:else}
	<header class="pub-head no-print" bind:this={headEl}>
		<img class="logo" src="/marca/AL-Whitea29-recorte.png" alt="Acts 29 América Latina" />
		<nav class="pub-tabs" aria-label={t('Secciones')}>
			{#each VISTAS as [k, nombre] (k)}<button type="button" aria-current={vista === k ? 'page' : undefined} onclick={() => ir(k)}>{t(nombre)}</button>{/each}
		</nav>
		<form method="POST" action="/auth/idioma" data-sveltekit-reload class="pub-lang">
			<input type="hidden" name="lang" value={uiLang() === 'en' ? 'es' : 'en'} />
			<input type="hidden" name="volver" value={page.url.pathname + page.url.search} />
			<button type="submit" class="chip fp">{uiLang() === 'en' ? 'Español' : 'English'}</button>
		</form>
	</header>

	<main>
		{#if vista === 'red'}
			<div class="app view active pub-red" class:panel-open={!!region} class:peek={!!highlight}>
				<aside>
					<div class="hello">
						<div class="eyebrow">{t('Acts 29 América Latina')}</div>
						<h1 class="bebas">{t('La red hoy')}</h1>
						<p class="g-note" style="margin-top:6px">{t('Una red de iglesias que plantan iglesias. Más y mejores iglesias, desde México hasta el Cono Sur.')}</p>
					</div>
					<div class="kpis">
						<div class="kpi gold"><div class="n">{churches.length}</div><div class="l">{t('Iglesias miembro de pacto')}</div></div>
						<div class="kpi"><div class="n">{nPastores}</div><div class="l">{t('Pastores miembro')}</div></div>
						<div class="kpi"><div class="n">{churches.filter((/** @type {any} */ c) => c.kind === 'plantation').length}</div><div class="l">{t('Plantaciones')}</div></div>
						<div class="kpi"><div class="n">{totalPipe}</div><div class="l">{t('Personas en proceso')}</div></div>
					</div>
					<div>
						<div class="eyebrow" style="margin-bottom:10px">{mode === 'pipeline' ? t('Personas en proceso, por etapa') : t('Miembros de pacto')}</div>
						<div class="legend">
							{#if mode === 'pipeline'}
								{#each STAGES as s (s.id)}{@const n = pipeline.filter((x) => x.stage === s.id).reduce((a, x) => a + x.n, 0)}
									<button type="button" aria-pressed="true" disabled style="cursor:default"><span class="dot" style="background:{s.hex}"></span><span class="name">{t(s.name)}</span><span class="c">{n}</span></button>
								{/each}
							{:else}
								{#each MEMBER_TYPES as mt (mt.id)}
									<button type="button" aria-pressed="true" disabled style="cursor:default"><span class="dot" style="background:{mt.hex}"></span><span class="name">{t(mt.name)}</span><span class="c">{churches.filter((/** @type {any} */ c) => c.kind === mt.id).length}</span></button>
								{/each}
							{/if}
						</div>
						{#if mode === 'pipeline'}<p class="g-note" style="margin-top:10px">{t('Por cuidado de cada familia, de quienes están en proceso solo mostramos números.')}</p>{/if}
					</div>
				</aside>
				<div class="mapwrap">
					<div class="seg map-seg" role="group" aria-label={t('Modo de vista')}>
						<button type="button" aria-pressed={mode === 'pipeline'} onclick={() => { mode = 'pipeline'; selChurch = null; }}>Pipeline</button>
						<button type="button" aria-pressed={mode === 'members'} onclick={() => { mode = 'members'; }}>{t('Miembros activos')}</button>
					</div>
					<LatamMap {totals} active={region} {dots} {highlight} onopen={openRegion} onhover={() => {}} onmove={() => {}} />
					<div class="map-hint">{touch ? t('Toca una región para abrirla') : t('Haz clic en una región para abrirla')}</div>
				</div>
				<section id="panel" bind:this={panel} aria-label={t('Detalle de la región')} aria-hidden={!region} inert={!region}>
					{#if region && panelData}
						{@const r = RG[region]}
						<div class="p-head">
							<div class="p-top">
								<div style="flex:1"><div class="eyebrow">{mode === 'pipeline' ? 'Pipeline' : t('Miembros activos')} · {t('Subregión')}</div><h2 class="bebas">{t(r.name)}</h2></div>
								<button class="close" aria-label={t('Cerrar región')} onclick={closeRegion}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
							</div>
							<div class="p-sub">{Object.keys(r.cities).map((c) => t(c)).join(' · ')} — <b style="color:var(--ink)">{mode === 'pipeline' ? cant(panelData.total, '1 persona', '{n} personas') : `${cant(panelData.total, '1 iglesia', '{n} iglesias')} · ${cant(panelData.pastors, '1 pastor', '{n} pastores')}`}</b></div>
							<div class="p-stack">{#each panelData.by as s}<i style="background:{s.hex};width:{panelData.total ? (100 * s.n) / panelData.total : 0}%"></i>{/each}</div>
							<button type="button" class="chip fp" style="margin-top:12px" onclick={() => { filtroRegion = /** @type {string} */ (region); ir('acts'); }}>{t('Actividades de {region}', { region: t(r.name) })} →</button>
						</div>
						<div class="p-body">
							{#if mode === 'pipeline'}
								<div class="pub-etapas">{#each panelData.by as s (s.id)}<div><i style="background:{s.hex}"></i><span>{t(s.name)}</span><b>{s.n}</b></div>{/each}</div>
								<p class="g-note">{t('Por cuidado de cada familia, de quienes están en proceso solo mostramos números.')}</p>
							{:else}
								{#each MEMBER_TYPES as mt (mt.id)}
									{@const g = regionChurches.filter((/** @type {any} */ c) => c.kind === mt.id)}
									{#if g.length}
										<div class="group">
											<h4><i style="background:{mt.hex}"></i>{t(mt.name)}<b>{g.length}</b></h4>
											{#if mt.id === 'plantation'}<p class="g-note">{t('Están en')} <b>Cohort 2</b>{t(': siguen trabajando para ser autosustentables, autogobernadas y autorreplicantes.')}</p>{/if}
											<div class="cards">{#each g as c, i (c.id)}<ChurchCard {c} {i} selected={selChurch === c.id} {caps} onfocus={() => (selChurch = selChurch === c.id ? null : c.id)} onaddress={() => {}} />{/each}</div>
										</div>
									{/if}
								{/each}
							{/if}
						</div>
					{/if}
				</section>
			</div>
		{:else if vista === 'acts'}
			<section class="view scroll active"><div class="pv">
				<div class="pv-head">
					<div><div class="eyebrow">{t('Acts 29 América Latina')}</div><h1 class="bebas">{t('Actividades')}</h1></div>
					<div class="pv-tools">
						<input class="field" type="search" placeholder={t('Buscar actividad o ciudad')} aria-label={t('Buscar actividad')} bind:value={q} />
						<select class="field" aria-label={t('Región')} bind:value={filtroRegion}>
							<option value="all">{t('Todas las regiones')}</option>
							{#each REGIONS as r (r.id)}<option value={r.id}>{t(r.name)}</option>{/each}
						</select>
						<select class="field" aria-label={t('Tipo de actividad')} bind:value={filtroTipo}>
							<option value="all">{t('Todos los tipos')}</option>
							{#each tiposConActs as [id, n] (id)}<option value={id}>{t(n)}</option>{/each}
						</select>
						<div class="seg" role="group" aria-label={t('Formato')}>
							<button type="button" aria-pressed={formato === 'tiempo'} onclick={() => (formato = 'tiempo')}>{t('Línea de tiempo')}</button>
							<button type="button" aria-pressed={formato === 'region'} onclick={() => (formato = 'region')}>{t('Por región')}</button>
						</div>
					</div>
				</div>

				<div class="ac-sum">
					<div><b>{pasadas.length}</b>{t('actividades registradas')}</div>
					<div><b>{pasadas.filter((a) => a.start_date.startsWith(String(new Date().getFullYear()))).length}</b>{t('en {y}', { y: new Date().getFullYear() })}</div>
					<div><b>{pasadas.reduce((n, a) => n + a.media.length, 0)}</b>{t('fotos y videos')}</div>
					<div><b>{new Set(pasadas.map((a) => a.country)).size}</b>{t('países')}</div>
				</div>

				{#snippet tapa(/** @type {any} */ a)}
					{@const p = portadaDe(a)}
					<div class="ph" style="--h:{(Math.abs(a.id) * 47) % 360}">{#if p}<img src={medio(p, 500)} alt="" loading="lazy" />{:else}<svg class="cam" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6"><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="4" /></svg>{/if}</div>
				{/snippet}

				{#if !actsVisibles.length}
					<div class="ac-empty">{t('No hay actividades con esos filtros.')}</div>
				{:else if formato === 'region'}
					{#each REGIONS.filter((r) => filtroRegion === 'all' || r.id === filtroRegion) as r (r.id)}
						{@const g = actsVisibles.filter((a) => a.region_id === r.id)}
						<section class="ac-region">
							<h3><i style="background:{r.color}"></i>{t(r.name)}<small>{t(g.length === 1 ? '{n} actividad' : '{n} actividades', { n: g.length })}</small></h3>
							{#if g.length}
								<div class="ac-grid">
									{#each g as a, i (a.id)}
										<button type="button" class="ac-card" style="animation-delay:{Math.min(i, 10) * 40}ms" onclick={() => { abierta = a; foto = 0; }}>
											<div class="cover">{@render tapa(a)}{#if a.start_date > hoyIso}<span class="badge-up">{t('Próxima')}</span>{/if}<span class="cnt">{cuentaDe(a)}</span></div>
											<div class="bd"><div class="tp">{t(TIPO_ACT[a.type] ?? a.type)}</div><div class="tt">{a.name}</div><div class="mm"><i class="rdot" style="background:{RG[a.region_id]?.color}"></i>{a.city}, {t(a.country)} · {rangeTxt(a.start_date, a.end_date ?? a.start_date)}</div></div>
										</button>
									{/each}
								</div>
							{:else}<div class="ac-empty">{t('Todavía no hay actividades registradas en esta región.')}</div>{/if}
						</section>
					{/each}
				{:else}
					<div class="years" role="group" aria-label={t('Año')}>{#each anios as y (y)}<button type="button" aria-pressed={y === anio} onclick={() => (anio = y)}>{y}</button>{/each}</div>
					{#each MESES as m, mi (m)}
						{@const g = actsVisibles.filter((a) => +a.start_date.slice(0, 4) === anio && +a.start_date.slice(5, 7) === mi + 1).sort((x, y) => x.start_date.localeCompare(y.start_date))}
						<div class="tlm" class:empty={!g.length}>
							<div class="tlm-m"><b>{t(m)}</b>{#if g.length}<small>{t(g.length === 1 ? '{n} actividad' : '{n} actividades', { n: g.length })}</small>{/if}</div>
							<div class="tlm-items">
								{#each g as a, i (a.id)}
									<button type="button" class="tli" style="animation-delay:{i * 40}ms" onclick={() => { abierta = a; foto = 0; }}>
										{@render tapa(a)}
										<div><div class="tp">{t(TIPO_ACT[a.type] ?? a.type)}{a.start_date > hoyIso ? ` · ${t('próxima')}` : ''}</div><div class="tt">{a.name}</div><div class="mm"><i class="rdot" style="background:{RG[a.region_id]?.color}"></i>{t(RG[a.region_id]?.name ?? '')} · {a.city}, {t(a.country)} · {cuentaDe(a)}</div></div>
										<div class="day">{+a.start_date.slice(8, 10)}<small>{t(m).toLowerCase()}</small></div>
									</button>
								{/each}
							</div>
						</div>
					{/each}
				{/if}
			</div></section>
		{:else}
			<section class="view scroll active"><div class="pv">
				<div class="pv-head no-print">
					<div><div class="eyebrow">{t('Acts 29 América Latina')}</div><h1 class="bebas">{t('Reporte anual {anio}', { anio: data.anio })}</h1></div>
					<div class="pv-tools">
						<div class="years" role="group" aria-label={t('Año')} style="margin:0">{#each (data.anios ?? []).slice(0, 5) as y (y)}<button type="button" aria-pressed={y === data.anio} onclick={() => goto(`?v=reporte&anio=${y}`)}>{y}</button>{/each}</div>
						<div class="seg" role="group" aria-label={t('Idioma del boletín')}><button type="button" aria-pressed={langRep === 'es'} onclick={() => (langRep = 'es')}>ES</button><button type="button" aria-pressed={langRep === 'en'} onclick={() => (langRep = 'en')}>EN</button></div>
						<button class="btn" type="button" onclick={() => print()}>{t('Imprimir o guardar PDF')}</button>
					</div>
				</div>
				<Boletin d={data.reporte} lang={langRep} {medio} />
			</div></section>
		{/if}
	</main>

	{#if abierta}
		{@const m = abierta.media[foto]}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="pub-visor" role="dialog" aria-modal="true" aria-label={abierta.name} onclick={(e) => { if (e.target === e.currentTarget) abierta = null; }}>
			<div class="pv-card">
				<div class="pv-top">
					<div><span class="tipo">{t(TIPO_ACT[abierta.type] ?? abierta.type)} · {abierta.city}, {t(abierta.country)} · {rangeTxt(abierta.start_date, abierta.end_date ?? abierta.start_date)}</span><h2 class="bebas">{abierta.name}</h2></div>
					<button class="close" aria-label={t('Cerrar')} onclick={() => (abierta = null)}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
				</div>
				{#if m}
					<div class="pv-medio">
						{#if m.kind === 'video'}<!-- svelte-ignore a11y_media_has_caption --><video src={medio(m.id, 0)} controls preload="metadata"></video>
						{:else}<img src={medio(m.id, 1600)} alt={m.name} />{/if}
					</div>
					{#if abierta.media.length > 1}
						<div class="pv-nav"><button class="btn ghost" disabled={foto === 0} onclick={() => foto--}>← {t('Anterior')}</button><span>{foto + 1} / {abierta.media.length}</span><button class="btn ghost" disabled={foto === abierta.media.length - 1} onclick={() => foto++}>{t('Siguiente')} →</button></div>
					{/if}
				{/if}
				{#if abierta.description}<p class="pv-desc">{abierta.description}</p>{/if}
				{#if abierta.attendees}<p class="g-note">{t('{n} participantes', { n: abierta.attendees })}</p>{/if}
			</div>
		</div>
	{/if}
{/if}

<style>
	.pub-head { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 16px; padding: 10px 18px; background: rgba(0, 26, 41, .97); border-bottom: 1px solid rgba(255, 255, 255, .08); }
	.pub-head .logo { height: 34px; width: auto; }
	.pub-tabs { display: flex; gap: 4px; flex: 1; justify-content: center; overflow-x: auto; }
	.pub-tabs button { background: none; border: 0; color: var(--muted); font: inherit; font-weight: 600; font-size: 14px; padding: 10px 14px; border-radius: 99px; cursor: pointer; white-space: nowrap; min-height: 44px; }
	.pub-tabs button[aria-current='page'] { background: var(--gold); color: var(--deep); }
	.pub-lang { flex: none; }
	.pub-etapas { display: grid; gap: 8px; margin-bottom: 12px; }
	.pub-etapas div { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: rgba(255, 255, 255, .04); }
	.pub-etapas i { width: 12px; height: 12px; border-radius: 4px; }
	.pub-etapas span { flex: 1; }
	.pub-etapas b { font-family: 'Bebas Neue'; font-weight: 400; font-size: 22px; }
	.tipo { font-size: 10.5px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--gold-2); }
	.pub-visor { position: fixed; inset: 0; z-index: 60; background: rgba(0, 10, 18, .82); display: grid; place-items: center; padding: 16px; }
	.pv-card { width: min(980px, 100%); max-height: 100%; overflow: auto; background: var(--deep, #001a29); border: 1px solid rgba(255, 255, 255, .1); border-radius: 18px; padding: 18px; display: grid; gap: 12px; }
	.pv-top { display: flex; gap: 12px; align-items: flex-start; }
	.pv-top > div { flex: 1; }
	.pv-top h2 { margin: 4px 0 0; font-size: 30px; }
	.pv-medio img, .pv-medio video { width: 100%; max-height: 68vh; object-fit: contain; border-radius: 12px; background: #000; display: block; }
	.pv-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--muted); }
	.pv-desc { margin: 0; line-height: 1.6; white-space: pre-line; }
	@media (max-width: 700px) {
		.pub-head { flex-wrap: wrap; gap: 8px; padding: 8px 12px; }
		.pub-tabs { order: 3; flex-basis: 100%; justify-content: flex-start; }
		.pub-tabs button { font-size: 13.5px; padding: 8px 12px; }
	}
	@media print {
		:global(.no-print), .pub-head { display: none !important; }
		:global(html), :global(body) { background: #fff !important; }
		:global(main), :global(.view.scroll), :global(.pv) { height: auto !important; overflow: visible !important; padding: 0 !important; }
	}
</style>
