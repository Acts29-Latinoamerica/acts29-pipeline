<script>
	import { STAGES, ST, RG, REGIONS, ASS_STEPS, OWNER, STAGE_ORDER, MEMBER_TYPES } from '#lib/catalog.js';
	import { dueChip, initials, norm, shortName } from '#lib/format.js';
	import { openFicha, openIglesia } from '#lib/ui.svelte.js';
	import PersonCard from '#lib/components/PersonCard.svelte';
	import { alertasDe, textoAlerta } from '#lib/alertas.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	let q = $state('');
	let region = $state('all');
	let pais = $state('all');
	let dash = $state('all');
	let alerta = $state('todas');
	$effect(() => { dash = data.dashboard; alerta = data.caps?.seguimiento ? data.alerta : 'todas'; }); // los filtros pueden venir en el enlace (?dashboard=anciano&alerta=vencida)
	const hoy = new Date();
	const ALERTA = { alguna: ['vencida', 'etapa', 'pipeline', 'contacto'], vencida: ['vencida'], trabado: ['etapa', 'pipeline'], contacto: ['contacto'] };
	const conAlertas = $derived(data.people.map((p) => ({ ...p, alertas: alertasDe(p, hoy, data.vacaciones) })));
	const DASH = { si: '', anciano: 'Anciano · no va al Dashboard', todavia: 'Todavía no está en el Dashboard' };
	let layout = $state(/** @type {'list'|'board'} */ ('list'));
	let stages = $state(new Set(STAGE_ORDER));
	// seguimiento del coordinador (próxima acción, responsable, vencimientos, alertas): solo el administrador
	const seg = $derived(!!data.caps?.seguimiento);
	let sort = $state(/** @type {'name'|'region'|'stage'|'due'} */ ('due'));
	$effect(() => { if (!seg && sort === 'due') sort = 'stage'; });

	// El buscador mira nombre, ciudad, país, iglesia, email, mentor, iglesia que lo envía, región y etapa
	// (y la próxima acción, si se ve el seguimiento). Cada palabra tiene que aparecer en algún lado.
	const iglesiaDe = (/** @type {any} */ p) => p.church?.name ?? p.church_name ?? '';
	const paises = $derived([...new Set(data.people.map((p) => p.country).filter(Boolean))].sort((a, b) => t(a).localeCompare(t(b))));
	/** @param {any} p */
	const texto = (p) => norm([p.first_name, p.last_name, p.city, p.country, t(p.country), iglesiaDe(p), p.email, p.mentor_name, p.sending_church,
		RG[p.region_id]?.name, t(RG[p.region_id]?.name ?? ''), ST[p.stage]?.name, t(ST[p.stage]?.name ?? ''),
		p.stage === 'ass' && p.assessment_step ? t(ASS_STEPS[p.assessment_step - 1]) : '', seg ? p.next_action : ''].filter(Boolean).join(' '));
	const palabras = $derived(norm(q.trim()).split(/\s+/).filter(Boolean));
	const coincide = (/** @type {string} */ s) => palabras.every((w) => s.includes(w));
	const base = $derived(conAlertas.map((p) => ({ ...p, name: shortName(p) }))
		.filter((p) => (region === 'all' || p.region_id === region) && (pais === 'all' || p.country === pais) && (dash === 'all' || p.dashboard === dash)
			&& (alerta === 'todas' || p.alertas.some((x) => ALERTA[/** @type {keyof typeof ALERTA} */ (alerta)].includes(x.tipo))) && (!palabras.length || coincide(texto(p)))));
	// iglesias de la red que coinciden con la búsqueda (también las establecidas, que no están en el pipeline)
	const iglesias = $derived(!palabras.length ? [] : (data.churches ?? [])
		.filter((c) => (region === 'all' || c.region_id === region) && (pais === 'all' || c.country === pais)
			&& coincide(norm([c.name, c.city, c.country, t(c.country), ...c.pastors.map((/** @type {any} */ x) => x.name)].join(' '))))
		.slice(0, 12));
	const sorters = {
		name: (/** @type {any} */ a, /** @type {any} */ b) => a.name.localeCompare(b.name),
		region: (/** @type {any} */ a, /** @type {any} */ b) => RG[a.region_id].name.localeCompare(RG[b.region_id].name),
		stage: (/** @type {any} */ a, /** @type {any} */ b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) || (a.assessment_step ?? 0) - (b.assessment_step ?? 0),
		due: (/** @type {any} */ a, /** @type {any} */ b) => (a.due_date ?? '9').localeCompare(b.due_date ?? '9')
	};
	const list = $derived(base.filter((p) => stages.has(p.stage)).sort(sorters[sort]));

	/** @param {string} id */
	function toggle(id) {
		const s = new Set(stages);
		if (s.has(id) && s.size > 1) s.delete(id); else s.add(id);
		stages = s;
	}
	const COLS = $derived([['name', 'Persona'], ['region', 'Región'], ['stage', 'Etapa'], ...(seg ? [['', 'Próxima acción'], ['', 'Responsable'], ['due', 'Vence']] : [])]);
</script>

<svelte:head><title>{t('Personas')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div><div class="eyebrow">Pipeline</div><h1 class="bebas">{t('Personas')}</h1></div>
			<div class="pv-tools">
				<input class="field" type="search" placeholder={t('Buscar persona, iglesia, ciudad, email…')} aria-label={t('Buscar')} bind:value={q} />
				<select class="field" aria-label={t('Región')} bind:value={region}>
					<option value="all">{t('Todas las regiones')}</option>
					{#each REGIONS as r (r.id)}<option value={r.id}>{t(r.name)}</option>{/each}
				</select>
				<select class="field" aria-label={t('País')} bind:value={pais}>
					<option value="all">{t('Todos los países')}</option>
					{#each paises as c (c)}<option value={c}>{t(c)}</option>{/each}
				</select>
				<select class="field" aria-label="Pipeline Dashboard" bind:value={dash}>
					<option value="all">{t('Todos')} ({data.people.length})</option>
					<option value="si">{t('Van al Dashboard')} ({data.people.filter((p) => p.dashboard === 'si').length})</option>
					<option value="anciano">{t('Ancianos de su iglesia')} ({data.people.filter((p) => p.dashboard === 'anciano').length})</option>
					<option value="todavia">{t('Todavía no en el Dashboard')} ({data.people.filter((p) => p.dashboard === 'todavia').length})</option>
				</select>
				{#if seg}<select class="field" aria-label={t('Alertas')} bind:value={alerta}>
					<option value="todas">{t('Sin filtro de alertas')}</option>
					<option value="alguna">{t('Con alguna alerta')} ({conAlertas.filter((p) => p.alertas.length).length})</option>
					<option value="vencida">{t('Próxima acción vencida')} ({conAlertas.filter((p) => p.alertas.some((x) => x.tipo === 'vencida')).length})</option>
					<option value="trabado">{t('Trabados')} ({conAlertas.filter((p) => p.alertas.some((x) => x.tipo === 'etapa' || x.tipo === 'pipeline')).length})</option>
					<option value="contacto">{t('Sin contacto')} ({conAlertas.filter((p) => p.alertas.some((x) => x.tipo === 'contacto')).length})</option>
				</select>{/if}
				<div class="seg" role="group" aria-label={t('Formato')}>
					<button type="button" aria-pressed={layout === 'list'} onclick={() => (layout = 'list')}>{t('Lista')}</button>
					<button type="button" aria-pressed={layout === 'board'} onclick={() => (layout = 'board')}>{t('Tablero')}</button>
				</div>
			</div>
		</div>

		<div class="chips-row">
			{#each STAGES as s (s.id)}
				<button type="button" class="chip-t" aria-pressed={stages.has(s.id)} onclick={() => toggle(s.id)}><i style="background:{s.hex}"></i>{t(s.name)}<b>{base.filter((p) => p.stage === s.id).length}</b></button>
			{/each}
		</div>

		{#if iglesias.length}
			<div class="pv-iglesias" role="group" aria-label={t('Iglesias de la red')}>
				<span class="pv-ig-lbl">{t('Iglesias de la red')}</span>
				{#each iglesias as c (c.id)}
					{@const mt = MEMBER_TYPES.find((m) => m.id === c.kind)}
					<button type="button" class="chip fp" onclick={() => openIglesia(c.id)}><i style="background:{mt?.hex ?? '#BD9555'}"></i>{c.name}<small>{c.city} · {mt ? t(mt.one) : ''}</small></button>
				{/each}
			</div>
		{/if}

		{#if layout === 'list'}
			<table class="list">
				<thead><tr>
					{#each COLS as [k, l]}
						<th aria-sort={k && sort === k ? 'ascending' : undefined}>{#if k}<button type="button" onclick={() => (sort = /** @type {any} */ (k))}>{t(l)}</button>{:else}{t(l)}{/if}</th>
					{/each}
				</tr></thead>
				<tbody>
					{#each list as p, i (p.id)}
						{@const s = ST[p.stage]}
						{@const o = OWNER[/** @type {keyof typeof OWNER} */ (p.action_owner)] ?? { t: '—' }}
						{@const due = dueChip(p.due_date)}
						<tr tabindex="0" style="animation-delay:{Math.min(i, 20) * 20}ms" onclick={() => openFicha(p.id)} onkeydown={(e) => { if (e.key === 'Enter') openFicha(p.id); }}>
							<td><span class="who"><span class="av" style="background:{s.hex}"><span style="color:var(--deep)">{initials(p)}</span></span><span>{p.name}<small>{p.city}, {t(p.country)}{#if iglesiaDe(p)} · {iglesiaDe(p)}{/if}{#if DASH[/** @type {keyof typeof DASH} */ (p.dashboard)]}<span class="dash-tag">{t(DASH[/** @type {keyof typeof DASH} */ (p.dashboard)])}</span>{/if}{#each p.alertas.filter((x) => x.tipo !== 'vencida') as x (x.tipo)}<span class="alerta-tag">⚠ {textoAlerta(x, t)}</span>{/each}</small></span></span></td>
							<td><span class="rg"><i style="background:{RG[p.region_id].color}"></i>{t(RG[p.region_id].name)}</span></td>
							<td><span class="st"><i style="background:{s.hex}"></i><span>{t(s.name)}{#if p.stage === 'ass' && p.assessment_step}<small>{t(ASS_STEPS[p.assessment_step - 1])}</small>{/if}</span></span></td>
							{#if seg}
								<td>{p.next_action ?? '—'}</td>
								<td><span class="chip {'cls' in o ? o.cls : ''}">{t(o.t)}</span></td>
								<td><span class="chip {due.cls}">{due.text}</span></td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
			{#if !list.length}<p class="p-sub">{t('No hay personas con esos filtros.')}</p>{/if}
		{:else}
			<div class="board">
				{#each STAGES.filter((s) => stages.has(s.id)) as s (s.id)}
					{@const g = list.filter((p) => p.stage === s.id)}
					<div class="col" style="--c:{s.hex}">
						<h4><i style="width:10px;height:10px;border-radius:3px;background:{s.hex}"></i>{t(s.name)}<b>{g.length}</b></h4>
						{#each g as p, i (p.id)}<PersonCard {p} {i} />{:else}<p class="p-sub" style="padding:4px">{t('Sin personas.')}</p>{/each}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</section>

<style>
	.alerta-tag { display: block; margin-top: 3px; font-size: 10.5px; font-weight: 600; color: var(--danger); }
	.pv-iglesias { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 14px; }
	.pv-ig-lbl { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin-right: 4px; }
	.pv-iglesias .chip { gap: 6px; }
	.pv-iglesias i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
	.pv-iglesias small { color: var(--muted); font-weight: 500; }
	.dash-tag { display: block; margin-top: 3px; font-size: 10.5px; font-weight: 700; letter-spacing: .02em; color: var(--gold-2); }
</style>
