<script>
	import { REGIONS, RG } from '#lib/catalog.js';
	import { norm, rangeTxt } from '#lib/format.js';
	import { TIPOS_ACT, TIPO_ACT, MESES } from '#lib/actividades.js';
	import ActividadDetalle from '#lib/components/ActividadDetalle.svelte';
	import ActividadForm from '#lib/components/ActividadForm.svelte';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	const hoy = new Date().toISOString().slice(0, 10);
	let q = $state('');
	let region = $state('all');
	let tipo = $state('all');
	let formato = $state(/** @type {'region'|'tiempo'} */ ('tiempo')); // la línea de tiempo es la vista por defecto
	let anio = $state(new Date().getFullYear());
	let abierta = $state(/** @type {number | null} */ (null));
	let form = $state(/** @type {null | { a: any }} */ (null));

	const puedeCargar = $derived(data.puede.admin || data.puede.regiones.length > 0);
	const puedeEn = (/** @type {string} */ r) => data.puede.admin || data.puede.regiones.includes(r);
	// las evaluaciones presenciales realizadas, como actividades (solo para mostrar)
	const evs = $derived(data.evaluaciones.map((e) => ({ id: -e.id, ev: e.id, name: t('Evaluación presencial · {city}', { city: e.city }), type: 'assessment', region_id: e.region_id, country: e.country, city: e.city, start_date: e.start_date, end_date: e.end_date, media: [] })));
	// las fotos llegan después de la pantalla (son miles): se juntan por actividad cuando están
	let porAct = $state(/** @type {Map<number, any[]> | null} */ (null));
	$effect(() => {
		const p = data.medios;
		let vigente = true;
		Promise.resolve(p).then((rows) => {
			if (!vigente) return;
			/** @type {Map<number, any[]>} */
			const m = new Map();
			for (const r of rows ?? []) { const l = m.get(r.activity_id); if (l) l.push(r); else m.set(r.activity_id, [r]); }
			porAct = m;
		}).catch(() => { if (vigente) porAct = new Map(); });
		return () => { vigente = false; };
	});
	const actividades = $derived(data.actividades.map((a) => ({ ...a, media: porAct?.get(a.id) ?? [] })));
	const todas = $derived([...actividades, ...evs]);
	const lista = $derived(todas.filter((a) => (region === 'all' || a.region_id === region) && (tipo === 'all' || a.type === tipo) && (!q || norm(`${a.name} ${a.city} ${a.country}`).includes(norm(q)))));
	const pasadas = $derived(lista.filter((a) => a.start_date <= hoy));
	const fotos = $derived(pasadas.reduce((n, a) => n + (a.media?.length ?? 0), 0));
	const anios = $derived([...new Set([...lista.map((a) => +a.start_date.slice(0, 4)), new Date().getFullYear()])].sort((x, y) => y - x));
	const actual = $derived(abierta === null ? null : actividades.find((a) => a.id === abierta) ?? null);
	const portada = (/** @type {any} */ a) => (a.media ?? []).find((/** @type {any} */ m) => m.id === a.cover_media_id && m.kind === 'img') ?? (a.media ?? []).find((/** @type {any} */ m) => m.kind === 'img');
	/** @param {any} a */
	function abrir(a) { if (a.ev) location.href = `/evaluaciones?id=${a.ev}`; else abierta = a.id; }
	const cuenta = (/** @type {any} */ a) => { if (!porAct && !a.ev) return t('Cargando…'); const f = (a.media ?? []).filter((/** @type {any} */ m) => m.kind === 'img').length, v = (a.media ?? []).length - f; return [f ? t(f === 1 ? '{n} foto' : '{n} fotos', { n: f }) : '', v ? t(v === 1 ? '{n} video' : '{n} videos', { n: v }) : ''].filter(Boolean).join(' · ') || t('Sin fotos'); };
</script>

<svelte:head><title>{t('Actividades')} · Pipeline A29</title></svelte:head>

{#snippet tapa(/** @type {any} */ a)}
	{@const p = portada(a)}
	<div class="ph" style="--h:{(Math.abs(a.id) * 47) % 360}">{#if p}<img src="/api/drive/medio/{encodeURIComponent(p.drive_file_id)}?tam=500" alt="" loading="lazy" />{:else}<svg class="cam" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6"><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="4" /></svg>{/if}</div>
{/snippet}

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div><div class="eyebrow">{t('Red')}</div><h1 class="bebas">{t('Actividades')}</h1></div>
			<div class="pv-tools">
				<input class="field" type="search" placeholder={t('Buscar actividad o ciudad')} aria-label={t('Buscar actividad')} bind:value={q} />
				<select class="field" aria-label={t('Región')} bind:value={region}><option value="all">{t('Todas las regiones')}</option>{#each REGIONS as r (r.id)}<option value={r.id}>{t(r.name)}</option>{/each}</select>
				<select class="field" aria-label={t('Tipo de actividad')} bind:value={tipo}><option value="all">{t('Todos los tipos')}</option>{#each TIPOS_ACT as [id, n] (id)}<option value={id}>{t(n)}</option>{/each}</select>
				<div class="seg" role="group" aria-label={t('Formato')}>
					<button type="button" aria-pressed={formato === 'tiempo'} onclick={() => (formato = 'tiempo')}>{t('Línea de tiempo')}</button>
					<button type="button" aria-pressed={formato === 'region'} onclick={() => (formato = 'region')}>{t('Por región')}</button>
				</div>
				{#if data.puede.admin}<a class="btn ghost" href="/actividades/importar" style="text-decoration:none">{t('Importar desde Drive')}</a>{/if}
				{#if puedeCargar}<button class="btn" type="button" onclick={() => (form = { a: null })}>＋ {t('Registrar actividad')}</button>{/if}
			</div>
		</div>

		<div class="ac-sum">
			<div><b>{pasadas.length}</b>{t('actividades registradas')}</div>
			<div><b>{pasadas.filter((a) => a.start_date.startsWith(String(new Date().getFullYear()))).length}</b>{t('en {y}', { y: new Date().getFullYear() })}</div>
			<div><b>{fotos}</b>{t('fotos y videos')}</div>
			<div><b>{new Set(pasadas.map((a) => a.country)).size}</b>{t('países')}</div>
		</div>

		{#if !todas.length}
			<div class="ac-empty">{t('Todavía no hay actividades.')} {data.puede.admin ? t('Regístralas con «Registrar actividad» o tráelas del Drive con «Importar desde Drive».') : puedeCargar ? t('Regístralas con «Registrar actividad».') : ''}</div>
		{:else if formato === 'region'}
			{#each REGIONS.filter((r) => region === 'all' || r.id === region) as r (r.id)}
				{@const g = lista.filter((a) => a.region_id === r.id)}
				<section class="ac-region">
					<h3><i style="background:{r.color}"></i>{t(r.name)}<small>{t(g.length === 1 ? '{n} actividad' : '{n} actividades', { n: g.length })}</small></h3>
					{#if g.length}
						<div class="ac-grid">
							{#each g as a, i (a.id)}
								<button type="button" class="ac-card" style="animation-delay:{Math.min(i, 10) * 40}ms" onclick={() => abrir(a)}>
									<div class="cover">{@render tapa(a)}{#if a.start_date > hoy}<span class="badge-up">{t('Próxima')}</span>{/if}<span class="cnt">{cuenta(a)}</span></div>
									<div class="bd"><div class="tp">{t(TIPO_ACT[a.type])}</div><div class="tt">{a.name}</div><div class="mm"><i class="rdot" style="background:{RG[a.region_id]?.color}"></i>{a.city}, {t(a.country)} · {rangeTxt(a.start_date, a.end_date ?? a.start_date)}</div></div>
								</button>
							{/each}
						</div>
					{:else}<div class="ac-empty">{t('Todavía no hay actividades registradas en esta región.')}</div>{/if}
				</section>
			{/each}
		{:else}
			<div class="years" role="group" aria-label={t('Año')}>{#each anios as y (y)}<button type="button" aria-pressed={y === anio} onclick={() => (anio = y)}>{y}</button>{/each}</div>
			{#each MESES as m, mi (m)}
				{@const g = lista.filter((a) => +a.start_date.slice(0, 4) === anio && +a.start_date.slice(5, 7) === mi + 1).sort((x, y) => x.start_date.localeCompare(y.start_date))}
				<div class="tlm" class:empty={!g.length}>
					<div class="tlm-m"><b>{t(m)}</b>{#if g.length}<small>{t(g.length === 1 ? '{n} actividad' : '{n} actividades', { n: g.length })}</small>{/if}</div>
					<div class="tlm-items">
						{#each g as a, i (a.id)}
							<button type="button" class="tli" style="animation-delay:{i * 40}ms" onclick={() => abrir(a)}>
								{@render tapa(a)}
								<div><div class="tp">{t(TIPO_ACT[a.type])}{a.start_date > hoy ? ` · ${t('próxima')}` : ''}</div><div class="tt">{a.name}</div><div class="mm"><i class="rdot" style="background:{RG[a.region_id]?.color}"></i>{t(RG[a.region_id]?.name ?? '')} · {a.city}, {t(a.country)} · {cuenta(a)}</div></div>
								<div class="day">{+a.start_date.slice(8, 10)}<small>{t(m).toLowerCase()}</small></div>
							</button>
						{/each}
					</div>
				</div>
			{/each}
		{/if}
	</div>
</section>

{#if actual}
	<ActividadDetalle a={actual} admin={data.puede.admin} puedeSubir={puedeEn(actual.region_id)} drive={!!data.drive} onCerrar={() => (abierta = null)} onEditar={() => { form = { a: actual }; abierta = null; }} />
{/if}
{#if form}
	<ActividadForm a={form.a} actividades={actividades} regiones={data.puede.admin ? [] : data.puede.regiones} onCerrar={() => (form = null)} onGuardada={(id) => { form = null; abierta = id; }} />
{/if}
