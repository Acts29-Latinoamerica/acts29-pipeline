<script>
	import { onMount, tick } from 'svelte';
	import LatamMap from '#lib/components/LatamMap.svelte';
	import PersonCard from '#lib/components/PersonCard.svelte';
	import ChurchCard from '#lib/components/ChurchCard.svelte';
	import AddressEditor from '#lib/components/AddressEditor.svelte';
	import { STAGES, MEMBER_TYPES, REGIONS, RG, cityLL } from '#lib/catalog.js';
	import { daysTo, dueChip, fmtLong, initials, rangeTxt, shortName } from '#lib/format.js';
	import { countUp } from '#lib/actions.js';
	import { alertasDe, PLAZOS } from '#lib/alertas.js';
	import { openFicha } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';

	/** Cantidad con singular y plural @param {number} n @param {string} uno @param {string} varios */
	const cant = (n, uno, varios) => (n === 1 ? t(uno) : t(varios, { n }));

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	const caps = $derived(data.caps);
	const canPipeline = $derived(caps.team);
	let mode = $state(/** @type {'pipeline'|'members'} */ ('pipeline'));
	$effect(() => { if (!canPipeline) mode = 'members'; });

	let active = $state(new Set(STAGES.map((s) => s.id)));
	/** @type {string | null} */
	let region = $state(null);
	/** @type {number | null} */
	let selChurch = $state(null);
	/** @type {any} */
	let editing = $state(null);
	/** @type {any[]} */
	let churches = $state([]);
	$effect(() => { churches = data.churches.map((c) => ({ ...c })); });

	const people = $derived(data.people);
	const visible = $derived(people.filter((p) => active.has(p.stage)));
	const hoyAlertas = new Date();
	const alertasVisibles = $derived(visible.map((p) => alertasDe(p, hoyAlertas)));
	/** Cuántas personas visibles tienen alguna alerta de estos tipos. @param {...string} tipos */
	const conAlerta = (...tipos) => alertasVisibles.filter((a) => a.some((x) => tipos.includes(x.tipo))).length;

	/** @param {string} rid */
	function counts(rid) {
		if (mode === 'pipeline') {
			const ps = visible.filter((p) => p.region_id === rid);
			return { total: ps.length, pastors: 0, by: STAGES.map((s) => ({ ...s, n: ps.filter((p) => p.stage === s.id).length })) };
		}
		const cs = churches.filter((c) => c.region_id === rid);
		return { total: cs.length, pastors: cs.reduce((s, c) => s + c.pastors.length, 0), by: MEMBER_TYPES.map((t) => ({ ...t, n: cs.filter((c) => c.kind === t.id).length })) };
	}
	const totals = $derived(Object.fromEntries(REGIONS.map((r) => [r.id, counts(r.id).total])));

	// Puntos por ciudad dentro de la región abierta
	const dots = $derived.by(() => {
		if (!region) return [];
		const items = mode === 'pipeline' ? visible.filter((p) => p.region_id === region) : churches.filter((c) => c.region_id === region);
		/** @type {Map<string, { key: string, ll: number[], n: number, city: string }>} */
		const m = new Map();
		for (const it of items) {
			const ll = cityLL(it.region_id, it.country, it.city) ?? (it.address_lat != null ? [it.address_lng, it.address_lat] : null);
			if (!ll) continue;
			const k = it.country + '|' + it.city;
			const d = m.get(k) ?? { key: k, ll, n: 0, city: it.city };
			d.n++;
			m.set(k, d);
		}
		return [...m.values()];
	});
	const sel = $derived(churches.find((c) => c.id === selChurch && c.address_lat != null));
	const highlight = $derived(sel ? { ll: [sel.address_lng, sel.address_lat], name: sel.name } : null);

	// ---------- Tooltip ----------
	/** @type {HTMLElement | undefined} */
	let tip = $state();
	/** @type {string | null} */
	let tipRegion = $state(null);
	/** @param {PointerEvent} ev */
	function moveTip(ev) {
		if (!tip) return;
		const pad = 18, w = tip.offsetWidth, h = tip.offsetHeight;
		let x = ev.clientX + pad, y = ev.clientY + pad;
		if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
		if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
		tip.style.left = x + 'px'; tip.style.top = y + 'px';
	}
	/** @param {string | null} id @param {PointerEvent} [ev] */
	async function hover(id, ev) {
		tipRegion = id;
		if (id && ev) { await tick(); moveTip(ev); }
	}
	const tipData = $derived(tipRegion ? counts(tipRegion) : null);

	// ---------- Región ----------
	/** @type {HTMLElement | undefined} */
	let panel = $state();
	/** @param {string} id */
	async function openRegion(id) {
		region = id; selChurch = null;
		await tick();
		setTimeout(() => /** @type {HTMLElement | null | undefined} */ (panel?.querySelector('.close'))?.focus({ preventScroll: true }), 350);
	}
	function closeRegion() {
		const r = region;
		region = null; selChurch = null;
		if (r) /** @type {HTMLElement | null} */ (document.querySelector(`#map .region[data-region="${r}"]`))?.focus({ preventScroll: true });
	}
	/** @param {number} id */
	function focusChurch(id) { selChurch = selChurch === id ? null : id; }

	$effect(() => {
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape' && region && !document.querySelector('#ficha.open, .f-overlay')) closeRegion(); };
		addEventListener('keydown', esc);
		return () => removeEventListener('keydown', esc);
	});

	const panelData = $derived(region ? counts(region) : null);
	const regionPeople = $derived(region ? visible.filter((p) => p.region_id === region) : []);
	const regionChurches = $derived(region ? churches.filter((c) => c.region_id === region) : []);

	// ---------- Columna lateral ----------
	const mine = $derived(visible.filter((p) => p.action_owner === 'coordinator').sort((a, b) => (a.due_date ?? '9').localeCompare(b.due_date ?? '9')).slice(0, 6));
	let todoAll = $state(false);
	const now = new Date();
	const hello = $derived(t(now.getHours() < 12 ? 'Buenos días' : now.getHours() < 20 ? 'Buenas tardes' : 'Buenas noches'));
	let touch = $state(false);
	onMount(() => { touch = matchMedia('(hover: none)').matches; });

	/** @param {string} id */
	function toggleStage(id) {
		const s = new Set(active);
		if (s.has(id) && s.size > 1) s.delete(id); else s.add(id);
		active = s;
	}
	const maxStage = $derived(Math.max(1, ...STAGES.map((s) => people.filter((p) => p.stage === s.id).length)));

	/** @param {{ id: number, address_text: string, address_lat: number, address_lng: number }} saved */
	function onSaved(saved) {
		const c = churches.find((x) => x.id === saved.id);
		if (c) Object.assign(c, saved);
		editing = null;
	}
</script>

<svelte:head><title>{t('Mapa')} · Pipeline A29</title></svelte:head>

<div class="app view active" class:panel-open={!!region} class:peek={!!highlight}>
	<aside>
		<div class="hello">
			<div class="eyebrow">{fmtLong.format(now)}</div>
			<h1 class="bebas">{hello}, <em>{data.me?.first}</em></h1>
		</div>

		<div class="kpis">
			{#if mode === 'pipeline'}
				<div class="kpi"><div class="n" use:countUp={visible.length}>0</div><div class="l">Pipeline Dashboard Latam</div></div>
				{#if caps.seguimiento}
					<div class="kpi gold"><div class="n" use:countUp={visible.filter((p) => p.action_owner === 'coordinator').length}>0</div><div class="l">{t('Te toca a ti')}</div></div>
					<a class="kpi alert ka" href="/personas?dashboard=si&alerta=vencida"><div class="n" use:countUp={conAlerta('vencida')}>0</div><div class="l">{t('Pasos vencidos')}</div></a>
					<a class="kpi alert ka" href="/personas?dashboard=si&alerta=trabado"><div class="n" use:countUp={conAlerta('etapa', 'pipeline')}>0</div><div class="l">{t('Trabados en su etapa')}</div></a>
					<a class="kpi ka" href="/personas?dashboard=si&alerta=contacto"><div class="n" use:countUp={conAlerta('contacto')}>0</div><div class="l">{t('Sin contacto hace +{n} días', { n: PLAZOS.contacto })}</div></a>
				{:else}
					<!-- sin el seguimiento del coordinador (PRODUCT.md §3): ni tareas ni alertas -->
					<div class="kpi gold"><div class="n" use:countUp={visible.filter((p) => p.stage === 'ass').length}>0</div><div class="l">{t('En Assessment')}</div></div>
				{/if}
				<div class="kpi"><div class="n" use:countUp={visible.filter((p) => p.stage === 'ass' && p.assessment_step === 3).length}>0</div><div class="l">{t('Prontos para evaluación')}</div></div>
				{#if data.ancianos}
					<a class="kpi wide conf anc" href="/personas?dashboard=anciano" style="color:inherit;text-decoration:none">
						<div class="n" use:countUp={data.ancianos}>0</div>
						<div class="l">{t('Ancianos en el pipeline')}<small>{t('Evaluados para seguir en su iglesia · no van al Dashboard')}</small></div>
						<span class="arrow" aria-hidden="true">→</span>
					</a>
				{/if}
				{#if data.nextEval}
					<a class="kpi wide conf" href="/evaluaciones" style="color:inherit;text-decoration:none">
						<span class="ico"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E2C185" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg></span>
						<div><div class="l" style="margin:0 0 10px">{t('Próxima evaluación presencial')}</div><div class="n bebas" style="line-height:1.12">{data.nextEval.city}, {t(data.nextEval.country)}</div><div style="font-size:13px;font-weight:600;color:var(--gold-2);margin-top:4px">{rangeTxt(data.nextEval.start_date, data.nextEval.end_date)}</div></div>
						<span class="arrow" aria-hidden="true">→</span>
					</a>
				{/if}
			{:else}
				<div class="kpi gold"><div class="n" use:countUp={churches.length}>0</div><div class="l">{t('Iglesias miembro de pacto')}</div></div>
				<div class="kpi"><div class="n" use:countUp={churches.reduce((s, c) => s + c.pastors.length, 0)}>0</div><div class="l">{t('Pastores miembro')}</div></div>
				<div class="kpi"><div class="n" use:countUp={churches.filter((c) => c.kind === 'plantation').length}>0</div><div class="l">{t('Plantaciones')}</div></div>
				<div class="kpi"><div class="n" use:countUp={churches.filter((c) => c.kind === 'established').length}>0</div><div class="l">{t('Establecidas')}</div></div>
			{/if}
		</div>

		<div>
			<div class="eyebrow" style="margin-bottom:10px">{mode === 'pipeline' ? t('Etapas · toca para filtrar') : t('Miembros de pacto')}</div>
			<div class="legend">
				{#if mode === 'pipeline'}
					{#each STAGES as s (s.id)}
						{@const n = people.filter((p) => p.stage === s.id).length}
						<button type="button" aria-pressed={active.has(s.id)} onclick={() => toggleStage(s.id)}>
							<span class="dot" style="background:{s.hex}"></span><span class="name">{t(s.name)}</span>
							<span class="bar"><i style="background:{s.hex};transform:scaleX({n / maxStage})"></i></span><span class="c">{n}</span>
						</button>
					{/each}
				{:else}
					{#each MEMBER_TYPES as mt (mt.id)}
						<button type="button" aria-pressed="true" disabled style="cursor:default"><span class="dot" style="background:{mt.hex}"></span><span class="name">{t(mt.name)}</span><span class="c">{churches.filter((c) => c.kind === mt.id).length}</span></button>
					{/each}
				{/if}
			</div>
		</div>

		{#if mode === 'pipeline' && caps.seguimiento && mine.length}
			<div>
				<div class="eyebrow" style="margin-bottom:10px">{t('Te toca a ti')}</div>
				<div class="todo" class:all={todoAll}>
					{#each mine as p (p.id)}
						{@const due = dueChip(p.due_date)}
						<button type="button" data-person={p.id} onclick={() => openFicha(p.id)}>
							<span class="av" style="background:{STAGES.find((s) => s.id === p.stage)?.hex}"><span style="color:var(--deep)">{initials(p)}</span></span>
							<span class="todo-txt">
								<span class="todo-quien">{shortName(p)}<i>{p.city}</i></span>
								<span class="todo-que" title={p.next_action}>{p.next_action}</span>
								<span class="todo-cuando {due.cls}">{due.text}</span>
							</span>
						</button>
					{/each}
					{#if mine.length > 5}
						<button type="button" class="todo-more" aria-expanded={todoAll} onclick={() => (todoAll = !todoAll)}>{todoAll ? t('Ver menos') : t('Ver las {n} tareas', { n: mine.length })}</button>
					{/if}
				</div>
			</div>
		{/if}
	</aside>

	<div class="mapwrap">
		<div class="seg map-seg" role="group" aria-label={t('Modo de vista')}>
			{#if canPipeline}<button type="button" aria-pressed={mode === 'pipeline'} onclick={() => { mode = 'pipeline'; selChurch = null; }}>Pipeline</button>{/if}
			<button type="button" aria-pressed={mode === 'members'} onclick={() => { mode = 'members'; }}>{t('Miembros activos')}</button>
		</div>
		<LatamMap {totals} active={region} {dots} {highlight} onopen={openRegion} onhover={hover} onmove={moveTip} />
		<div class="map-hint">{touch ? t('Toca una región para abrirla') : t('Pasa el mouse por una región · haz clic para abrirla')}</div>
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
				{#key region + mode}
					<div class="p-stack">{#each panelData.by as s, i}<i style="background:{s.hex};width:{panelData.total ? (100 * s.n) / panelData.total : 0}%;animation-delay:{i * 90}ms"></i>{/each}</div>
				{/key}
				{#if data.views.includes('acts')}<a class="chip fp" href="/actividades?region={region}" style="margin-top:12px;display:inline-flex;text-decoration:none">{t('Actividades de {region}', { region: t(r.name) })} →</a>{/if}
			</div>
			<div class="p-body">
				{#key region + mode}
					{#if mode === 'pipeline'}
						{#each STAGES.filter((s) => active.has(s.id)) as s (s.id)}
							{@const g = regionPeople.filter((p) => p.stage === s.id)}
							{#if g.length}
								<div class="group">
									<h4><i style="background:{s.hex}"></i>{t(s.name)}<b>{g.length}</b></h4>
									{#if s.id === 'c2'}<p class="g-note">{t('Sus iglesias también aparecen en')} <b>{t('Miembros activos')}</b> {t('como plantaciones. Si dos personas plantan la misma iglesia, aquí cuentan como 2 personas y allá como 1 iglesia.')}</p>{/if}
									<div class="cards">{#each g as p, i (p.id)}<PersonCard {p} {i} />{/each}</div>
								</div>
							{/if}
						{/each}
						{#if !regionPeople.length}<p class="p-sub">{t('No hay personas en las etapas seleccionadas.')}</p>{/if}
					{:else}
						{@const unloc = regionChurches.filter((c) => c.address_lat == null).length}
						<p class="g-note">{t('Todas son iglesias miembro de pacto. Se cuentan iglesias, no pastores: una iglesia con dos pastores miembro cuenta una vez. Toca una iglesia con dirección para verla en el mapa.')}{#if caps.admin && unloc} <b style="color:var(--gold-2)">{t('{n} sin ubicar', { n: unloc })}</b>{t(': su dirección falta o no coincide con un lugar del mapa.')}{/if}</p>
						{#each MEMBER_TYPES as mt (mt.id)}
							{@const g = regionChurches.filter((c) => c.kind === mt.id)}
							{#if g.length}
								<div class="group">
									<h4><i style="background:{mt.hex}"></i>{t(mt.name)}<b>{g.length}</b></h4>
									{#if mt.id === 'plantation'}<p class="g-note">{t('Son las iglesias que están en')} <b>Cohort 2</b> {t('del pipeline: siguen trabajando para ser autosustentables, autogobernadas y autorreplicantes.')}</p>{/if}
									<div class="cards">
										{#each g as c, i (c.id)}
											<ChurchCard {c} {i} selected={selChurch === c.id} {caps} onfocus={() => focusChurch(c.id)} onaddress={() => (editing = c)} />
										{/each}
									</div>
								</div>
							{/if}
						{/each}
					{/if}
				{/key}
			</div>
		{/if}
	</section>
</div>

<div id="tip" role="tooltip" bind:this={tip} class:show={!!tipData && !region}>
	{#if tipData && tipRegion}
		{@const r = RG[tipRegion]}
		<h3><span style="display:inline-block;width:12px;height:12px;border-radius:4px;background:{r.color};margin-right:8px;vertical-align:2px"></span>{t(r.name)}</h3>
		<div class="sub">{Object.keys(r.cities).map((c) => t(c)).join(' · ')}</div>
		<div class="stack">{#each tipData.by as s}<i style="background:{s.hex};width:{tipData.total ? (100 * s.n) / tipData.total : 0}%"></i>{/each}</div>
		{#each tipData.by as s}<div class="row"><i style="background:{s.hex}"></i><span>{t(s.name)}</span><b>{s.n}</b></div>{/each}
		<div class="cta">{mode === 'pipeline' ? cant(tipData.total, '1 persona', '{n} personas') : `${cant(tipData.total, '1 iglesia', '{n} iglesias')} · ${cant(tipData.pastors, '1 pastor', '{n} pastores')}`} · {t('clic para abrir')}</div>
	{/if}
</div>

{#if editing}
	<AddressEditor church={editing} onclose={() => (editing = null)} onsaved={onSaved} />
{/if}

<style>
	.anc .n { font-size: 38px; min-width: 1.2ch; }
	.anc .l { margin: 0; }
	.ka { color: inherit; text-decoration: none; transition: border-color .25s; }
	.ka:hover { border-color: var(--line-2); }
	.anc small { display: block; font-weight: 500; font-size: 11px; color: var(--dim); margin-top: 2px; }
</style>
