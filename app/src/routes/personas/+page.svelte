<script>
	import { STAGES, ST, RG, REGIONS, ASS_STEPS, OWNER, STAGE_ORDER } from '#lib/catalog.js';
	import { dueChip, initials, norm, shortName } from '#lib/format.js';
	import { openFicha } from '#lib/ui.svelte.js';
	import PersonCard from '#lib/components/PersonCard.svelte';
	import { alertasDe } from '#lib/alertas.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	let q = $state('');
	let region = $state('all');
	let dash = $state('all');
	let alerta = $state('todas');
	$effect(() => { dash = data.dashboard; alerta = data.alerta; }); // los filtros pueden venir en el enlace (?dashboard=anciano&alerta=vencida)
	const hoy = new Date();
	const ALERTA = { alguna: ['vencida', 'etapa', 'pipeline', 'contacto'], vencida: ['vencida'], trabado: ['etapa', 'pipeline'], contacto: ['contacto'] };
	const conAlertas = $derived(data.people.map((p) => ({ ...p, alertas: alertasDe(p, hoy) })));
	const DASH = { si: '', anciano: 'Anciano · no va al Dashboard', todavia: 'Todavía no está en el Dashboard' };
	let layout = $state(/** @type {'list'|'board'} */ ('list'));
	let stages = $state(new Set(STAGE_ORDER));
	let sort = $state(/** @type {'name'|'region'|'stage'|'due'} */ ('due'));

	const base = $derived(conAlertas.map((p) => ({ ...p, name: shortName(p) }))
		.filter((p) => (region === 'all' || p.region_id === region) && (dash === 'all' || p.dashboard === dash)
			&& (alerta === 'todas' || p.alertas.some((x) => ALERTA[/** @type {keyof typeof ALERTA} */ (alerta)].includes(x.tipo))) && (!q || norm(`${p.first_name} ${p.last_name} ${p.city} ${p.country}`).includes(norm(q)))));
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
	const COLS = [['name', 'Persona'], ['region', 'Región'], ['stage', 'Etapa'], ['', 'Próxima acción'], ['', 'Responsable'], ['due', 'Vence']];
</script>

<svelte:head><title>Personas · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div><div class="eyebrow">Pipeline</div><h1 class="bebas">Personas</h1></div>
			<div class="pv-tools">
				<input class="field" type="search" placeholder="Buscar por nombre o ciudad" aria-label="Buscar" bind:value={q} />
				<select class="field" aria-label="Región" bind:value={region}>
					<option value="all">Todas las regiones</option>
					{#each REGIONS as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
				</select>
				<select class="field" aria-label="Pipeline Dashboard" bind:value={dash}>
					<option value="all">Todos ({data.people.length})</option>
					<option value="si">Van al Dashboard ({data.people.filter((p) => p.dashboard === 'si').length})</option>
					<option value="anciano">Ancianos de su iglesia ({data.people.filter((p) => p.dashboard === 'anciano').length})</option>
					<option value="todavia">Todavía no en el Dashboard ({data.people.filter((p) => p.dashboard === 'todavia').length})</option>
				</select>
				<select class="field" aria-label="Alertas" bind:value={alerta}>
					<option value="todas">Sin filtro de alertas</option>
					<option value="alguna">Con alguna alerta ({conAlertas.filter((p) => p.alertas.length).length})</option>
					<option value="vencida">Próxima acción vencida ({conAlertas.filter((p) => p.alertas.some((x) => x.tipo === 'vencida')).length})</option>
					<option value="trabado">Trabados ({conAlertas.filter((p) => p.alertas.some((x) => x.tipo === 'etapa' || x.tipo === 'pipeline')).length})</option>
					<option value="contacto">Sin contacto ({conAlertas.filter((p) => p.alertas.some((x) => x.tipo === 'contacto')).length})</option>
				</select>
				<div class="seg" role="group" aria-label="Formato">
					<button type="button" aria-pressed={layout === 'list'} onclick={() => (layout = 'list')}>Lista</button>
					<button type="button" aria-pressed={layout === 'board'} onclick={() => (layout = 'board')}>Tablero</button>
				</div>
			</div>
		</div>

		<div class="chips-row">
			{#each STAGES as s (s.id)}
				<button type="button" class="chip-t" aria-pressed={stages.has(s.id)} onclick={() => toggle(s.id)}><i style="background:{s.hex}"></i>{s.name}<b>{base.filter((p) => p.stage === s.id).length}</b></button>
			{/each}
		</div>

		{#if layout === 'list'}
			<table class="list">
				<thead><tr>
					{#each COLS as [k, l]}
						<th aria-sort={k && sort === k ? 'ascending' : undefined}>{#if k}<button type="button" onclick={() => (sort = /** @type {any} */ (k))}>{l}</button>{:else}{l}{/if}</th>
					{/each}
				</tr></thead>
				<tbody>
					{#each list as p, i (p.id)}
						{@const s = ST[p.stage]}
						{@const o = OWNER[/** @type {keyof typeof OWNER} */ (p.action_owner)] ?? { t: '—' }}
						{@const due = dueChip(p.due_date)}
						<tr tabindex="0" style="animation-delay:{Math.min(i, 20) * 20}ms" onclick={() => openFicha(p.id)} onkeydown={(e) => { if (e.key === 'Enter') openFicha(p.id); }}>
							<td><span class="who"><span class="av" style="background:{s.hex}"><span style="color:var(--deep)">{initials(p)}</span></span><span>{p.name}<small>{p.city}, {p.country}{#if DASH[/** @type {keyof typeof DASH} */ (p.dashboard)]}<span class="dash-tag">{DASH[/** @type {keyof typeof DASH} */ (p.dashboard)]}</span>{/if}{#each p.alertas.filter((x) => x.tipo !== 'vencida') as x (x.tipo)}<span class="alerta-tag">⚠ {x.texto}</span>{/each}</small></span></span></td>
							<td><span class="rg"><i style="background:{RG[p.region_id].color}"></i>{RG[p.region_id].name}</span></td>
							<td><span class="st"><i style="background:{s.hex}"></i><span>{s.name}{#if p.stage === 'ass' && p.assessment_step}<small>{ASS_STEPS[p.assessment_step - 1]}</small>{/if}</span></span></td>
							<td>{p.next_action ?? '—'}</td>
							<td><span class="chip {'cls' in o ? o.cls : ''}">{o.t}</span></td>
							<td><span class="chip {due.cls}">{due.text}</span></td>
						</tr>
					{/each}
				</tbody>
			</table>
			{#if !list.length}<p class="p-sub">No hay personas con esos filtros.</p>{/if}
		{:else}
			<div class="board">
				{#each STAGES.filter((s) => stages.has(s.id)) as s (s.id)}
					{@const g = list.filter((p) => p.stage === s.id)}
					<div class="col" style="--c:{s.hex}">
						<h4><i style="width:10px;height:10px;border-radius:3px;background:{s.hex}"></i>{s.name}<b>{g.length}</b></h4>
						{#each g as p, i (p.id)}<PersonCard {p} {i} />{:else}<p class="p-sub" style="padding:4px">Sin personas.</p>{/each}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</section>

<style>
	.alerta-tag { display: block; margin-top: 3px; font-size: 10.5px; font-weight: 600; color: var(--danger); }
	.dash-tag { display: block; margin-top: 3px; font-size: 10.5px; font-weight: 700; letter-spacing: .02em; color: var(--gold-2); }
</style>
