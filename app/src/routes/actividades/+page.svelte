<script>
	import { REGIONS, RG } from '#lib/catalog.js';
	import { norm, rangeTxt } from '#lib/format.js';
	import { TIPOS_ACT, TIPO_ACT, MESES } from '#lib/actividades.js';
	import ActividadDetalle from '#lib/components/ActividadDetalle.svelte';
	import ActividadForm from '#lib/components/ActividadForm.svelte';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	const hoy = new Date().toISOString().slice(0, 10);
	let q = $state('');
	let region = $state('all');
	let tipo = $state('all');
	let formato = $state(/** @type {'region'|'tiempo'} */ ('region'));
	let anio = $state(new Date().getFullYear());
	let abierta = $state(/** @type {number | null} */ (null));
	let form = $state(/** @type {null | { a: any }} */ (null));

	const puedeCargar = $derived(data.puede.admin || data.puede.regiones.length > 0);
	const puedeEn = (/** @type {string} */ r) => data.puede.admin || data.puede.regiones.includes(r);
	// las evaluaciones presenciales realizadas, como actividades (solo para mostrar)
	const evs = $derived(data.evaluaciones.map((e) => ({ id: -e.id, ev: e.id, name: `Evaluación presencial · ${e.city}`, type: 'assessment', region_id: e.region_id, country: e.country, city: e.city, start_date: e.start_date, end_date: e.end_date, media: [] })));
	const todas = $derived([...data.actividades, ...evs]);
	const lista = $derived(todas.filter((a) => (region === 'all' || a.region_id === region) && (tipo === 'all' || a.type === tipo) && (!q || norm(`${a.name} ${a.city} ${a.country}`).includes(norm(q)))));
	const pasadas = $derived(lista.filter((a) => a.start_date <= hoy));
	const fotos = $derived(pasadas.reduce((n, a) => n + (a.media?.length ?? 0), 0));
	const anios = $derived([...new Set([...lista.map((a) => +a.start_date.slice(0, 4)), new Date().getFullYear()])].sort((x, y) => y - x));
	const actual = $derived(abierta === null ? null : data.actividades.find((a) => a.id === abierta) ?? null);
	const portada = (/** @type {any} */ a) => (a.media ?? []).find((/** @type {any} */ m) => m.id === a.cover_media_id && m.kind === 'img') ?? (a.media ?? []).find((/** @type {any} */ m) => m.kind === 'img');
	/** @param {any} a */
	function abrir(a) { if (a.ev) location.href = `/evaluaciones?id=${a.ev}`; else abierta = a.id; }
	const cuenta = (/** @type {any} */ a) => { const f = (a.media ?? []).filter((/** @type {any} */ m) => m.kind === 'img').length, v = (a.media ?? []).length - f; return [f ? `${f} ${f === 1 ? 'foto' : 'fotos'}` : '', v ? `${v} ${v === 1 ? 'video' : 'videos'}` : ''].filter(Boolean).join(' · ') || 'Sin fotos'; };
</script>

<svelte:head><title>Actividades · Pipeline A29</title></svelte:head>

{#snippet tapa(/** @type {any} */ a)}
	{@const p = portada(a)}
	<div class="ph" style="--h:{(Math.abs(a.id) * 47) % 360}">{#if p}<img src="/api/drive/medio/{encodeURIComponent(p.drive_file_id)}?tam=500" alt="" loading="lazy" />{:else}<svg class="cam" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6"><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="4" /></svg>{/if}</div>
{/snippet}

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div><div class="eyebrow">Red</div><h1 class="bebas">Actividades</h1></div>
			<div class="pv-tools">
				<input class="field" type="search" placeholder="Buscar actividad o ciudad" aria-label="Buscar actividad" bind:value={q} />
				<select class="field" aria-label="Región" bind:value={region}><option value="all">Todas las regiones</option>{#each REGIONS as r (r.id)}<option value={r.id}>{r.name}</option>{/each}</select>
				<select class="field" aria-label="Tipo de actividad" bind:value={tipo}><option value="all">Todos los tipos</option>{#each TIPOS_ACT as [id, n] (id)}<option value={id}>{n}</option>{/each}</select>
				<div class="seg" role="group" aria-label="Formato">
					<button type="button" aria-pressed={formato === 'region'} onclick={() => (formato = 'region')}>Por región</button>
					<button type="button" aria-pressed={formato === 'tiempo'} onclick={() => (formato = 'tiempo')}>Línea de tiempo</button>
				</div>
				{#if data.puede.admin}<a class="btn ghost" href="/actividades/importar" style="text-decoration:none">Importar desde Drive</a>{/if}
				{#if puedeCargar}<button class="btn" type="button" onclick={() => (form = { a: null })}>＋ Registrar actividad</button>{/if}
			</div>
		</div>

		<div class="ac-sum">
			<div><b>{pasadas.length}</b>actividades registradas</div>
			<div><b>{pasadas.filter((a) => a.start_date.startsWith(String(new Date().getFullYear()))).length}</b>en {new Date().getFullYear()}</div>
			<div><b>{fotos}</b>fotos y videos</div>
			<div><b>{new Set(pasadas.map((a) => a.country)).size}</b>países</div>
		</div>

		{#if !todas.length}
			<div class="ac-empty">Todavía no hay actividades. {puedeCargar ? 'Regístralas con «Registrar actividad»' : ''}{data.puede.admin ? ' o tráelas del Drive con «Importar desde Drive».' : '.'}</div>
		{:else if formato === 'region'}
			{#each REGIONS.filter((r) => region === 'all' || r.id === region) as r (r.id)}
				{@const g = lista.filter((a) => a.region_id === r.id)}
				<section class="ac-region">
					<h3><i style="background:{r.color}"></i>{r.name}<small>{g.length} {g.length === 1 ? 'actividad' : 'actividades'}</small></h3>
					{#if g.length}
						<div class="ac-grid">
							{#each g as a, i (a.id)}
								<button type="button" class="ac-card" style="animation-delay:{Math.min(i, 10) * 40}ms" onclick={() => abrir(a)}>
									<div class="cover">{@render tapa(a)}{#if a.start_date > hoy}<span class="badge-up">Próxima</span>{/if}<span class="cnt">{cuenta(a)}</span></div>
									<div class="bd"><div class="tp">{TIPO_ACT[a.type]}</div><div class="tt">{a.name}</div><div class="mm"><i class="rdot" style="background:{RG[a.region_id]?.color}"></i>{a.city}, {a.country} · {rangeTxt(a.start_date, a.end_date ?? a.start_date)}</div></div>
								</button>
							{/each}
						</div>
					{:else}<div class="ac-empty">Todavía no hay actividades registradas en esta región.</div>{/if}
				</section>
			{/each}
		{:else}
			<div class="years" role="group" aria-label="Año">{#each anios as y (y)}<button type="button" aria-pressed={y === anio} onclick={() => (anio = y)}>{y}</button>{/each}</div>
			{#each MESES as m, mi (m)}
				{@const g = lista.filter((a) => +a.start_date.slice(0, 4) === anio && +a.start_date.slice(5, 7) === mi + 1).sort((x, y) => x.start_date.localeCompare(y.start_date))}
				<div class="tlm" class:empty={!g.length}>
					<div class="tlm-m"><b>{m}</b>{#if g.length}<small>{g.length} {g.length === 1 ? 'actividad' : 'actividades'}</small>{/if}</div>
					<div class="tlm-items">
						{#each g as a, i (a.id)}
							<button type="button" class="tli" style="animation-delay:{i * 40}ms" onclick={() => abrir(a)}>
								{@render tapa(a)}
								<div><div class="tp">{TIPO_ACT[a.type]}{a.start_date > hoy ? ' · próxima' : ''}</div><div class="tt">{a.name}</div><div class="mm"><i class="rdot" style="background:{RG[a.region_id]?.color}"></i>{RG[a.region_id]?.name} · {a.city}, {a.country} · {cuenta(a)}</div></div>
								<div class="day">{+a.start_date.slice(8, 10)}<small>{m.toLowerCase()}</small></div>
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
	<ActividadForm a={form.a} actividades={data.actividades} regiones={data.puede.admin ? [] : data.puede.regiones} onCerrar={() => (form = null)} onGuardada={(id) => { form = null; abierta = id; }} />
{/if}
