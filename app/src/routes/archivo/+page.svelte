<script>
	import { RG, REGIONS, ST } from '#lib/catalog.js';
	import { norm, shortName, initials } from '#lib/format.js';
	import { openFicha } from '#lib/ui.svelte.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	const MOTIVO = { archived: 'Abandonó el pipeline', former_member: 'Transición / ex pastor', paused: 'En pausa', not_recommended: 'No recomendado' };
	let q = $state('');
	let region = $state('all');
	let motivos = $state(new Set(Object.keys(MOTIVO)));
	const fmt = $derived(new Intl.DateTimeFormat(loc() === 'es' ? 'es-UY' : loc(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }));

	const lista = $derived(data.people.filter((p) => motivos.has(p.pipeline_status) && (region === 'all' || p.region_id === region)
		&& (!q || norm(`${p.first_name} ${p.last_name} ${p.city} ${p.country} ${p.left_note ?? ''}`).includes(norm(q)))));
	/** @param {string} k */
	function toggle(k) {
		const s = new Set(motivos);
		if (s.has(k) && s.size > 1) s.delete(k); else s.add(k);
		motivos = s;
	}
</script>

<svelte:head><title>{t('Archivo')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div>
				<div class="eyebrow">Pipeline</div>
				<h1 class="bebas">{t('Archivo')}</h1>
				<p class="p-sub">{t('Personas que salieron del pipeline. No aparecen en el mapa ni en el pipeline, pero su ficha y su historia quedan acá. Para que alguien vuelva, abre su ficha.')}</p>
			</div>
			<div class="pv-tools">
				<input class="field" type="search" placeholder={t('Buscar por nombre, ciudad o nota')} aria-label={t('Buscar')} bind:value={q} />
				<select class="field" aria-label={t('Región')} bind:value={region}>
					<option value="all">{t('Todas las regiones')}</option>
					{#each REGIONS as r (r.id)}<option value={r.id}>{t(r.name)}</option>{/each}
				</select>
			</div>
		</div>

		<div class="chips-row">
			{#each Object.entries(MOTIVO) as [k, m] (k)}
				<button type="button" class="chip-t" aria-pressed={motivos.has(k)} onclick={() => toggle(k)}>{t(m)}<b>{data.people.filter((p) => p.pipeline_status === k).length}</b></button>
			{/each}
		</div>

		<table class="list">
			<thead><tr><th>{t('Persona')}</th><th>{t('Región')}</th><th>{t('Motivo')}</th><th>{t('Desde')}</th><th>{t('Nota')}</th></tr></thead>
			<tbody>
				{#each lista as p, i (p.id)}
					<tr tabindex="0" style="animation-delay:{Math.min(i, 20) * 20}ms" onclick={() => openFicha(p.id)} onkeydown={(e) => { if (e.key === 'Enter') openFicha(p.id); }}>
						<td><span class="who"><span class="av" style="background:var(--dim)"><span style="color:var(--deep)">{initials(p)}</span></span><span>{shortName(p)}<small>{p.city}, {t(p.country)}</small></span></span></td>
						<td><span class="rg"><i style="background:{RG[p.region_id]?.color}"></i>{RG[p.region_id] ? t(RG[p.region_id].name) : '—'}</span></td>
						<td>{t(MOTIVO[/** @type {keyof typeof MOTIVO} */ (p.pipeline_status)] ?? p.pipeline_status)}{#if p.stage}<small class="ar-sub">{t('estaba en {etapa}', { etapa: t(ST[p.stage]?.name ?? p.stage) })}</small>{/if}</td>
						<td>{p.left_on ? fmt.format(new Date(p.left_on + 'T00:00:00Z')) : '—'}</td>
						<td class="ar-nota">{p.left_note ?? '—'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if !lista.length}<p class="p-sub">{t('No hay personas en el Archivo con esos filtros.')}</p>{/if}
	</div>
</section>

<style>
	.ar-sub { display: block; font-size: 11.5px; color: var(--muted); }
	.ar-nota { max-width: 32ch; color: var(--muted); font-size: 12.5px; }
</style>
