<script>
	import { MEMBER_TYPES } from '#lib/catalog.js';
	import { pastorsTxt } from '#lib/format.js';
	import { openFicha, openIglesia } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ c: any, i?: number, selected?: boolean, caps: { admin: boolean, team: boolean }, onfocus: () => void, onaddress: () => void }} */
	let { c, i = 0, selected = false, caps, onfocus, onaddress } = $props();
	const mt = $derived(MEMBER_TYPES.find((x) => x.id === c.kind) ?? MEMBER_TYPES[1]);
	const located = $derived(c.address_lat != null);
	const can = $derived(!!c.address_text && located);
	// Botón a la ficha de cada plantador (solo plantaciones y solo el equipo)
	const planters = $derived(c.kind === 'plantation' && caps.team ? c.pastors.filter((/** @type {any} */ p) => p.person_id) : []);

	/** @param {MouseEvent} e */
	function click(e) {
		if (!can || /** @type {HTMLElement} */ (e.target).closest('button')) return;
		onfocus();
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		if (e.target !== e.currentTarget) return;
		if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onfocus(); }
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_no_noninteractive_tabindex -->
<div class="card church" class:can class:sel={selected} style="animation-delay:{Math.min(i, 12) * 45}ms"
	tabindex={can ? 0 : undefined} role={can ? 'button' : undefined} aria-pressed={can ? selected : undefined}
	aria-label={can ? t('Ver {name} en el mapa', { name: c.name }) : undefined} onclick={click} onkeydown={can ? key : undefined}>
	<span class="av" style="background:{mt.hex}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#001a29" stroke-width="2" aria-hidden="true"><path d="M12 2v6M9 5h6M5 22V12l7-4 7 4v10M9 22v-5h6v5" /></svg></span>
	<span>
		<span class="c-name">{c.name}</span>
		<span class="c-meta" style="display:block">{pastorsTxt(c.pastors)} · {c.city}, {t(c.country)}</span>
		<span class="c-addr" class:unv={c.address_text && !located}>
			{#if !c.address_text}{t('Sin dirección cargada')}
			{:else if located}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg> {c.address_text}
			{:else}⚠ {c.address_text} · {t('sin ubicar en el mapa')}{/if}
		</span>
	</span>
	<span class="c-side">
		<span class="chip" style="color:{mt.hex};border-color:{mt.hex}66">{t(mt.one)}</span>
		{#if c.pastors.length > 1}<span class="chip" title={c.pastors.map((/** @type {any} */ p) => p.name).join(' · ')}>{t('{n} pastores', { n: c.pastors.length })}</span>{/if}
		<span class="chip ok">{t('Miembro desde {y}', { y: c.member_since ?? '—' })}</span>
		{#if c.kind === 'plantation' && c.launch_date}<span class="chip">{t('Lanzada en {y}', { y: String(c.launch_date).slice(0, 4) })}</span>{/if}
		{#if c.kind === 'plantation' && c.autos != null}<span class="chip" title={t('Autosustentable, autogobernada y autorreplicante')}>{t('{n} de 3 autos', { n: typeof c.autos === 'number' ? c.autos : Object.keys(c.autos).length })}</span>{/if}
		{#if caps.team}<button type="button" class="chip fp" onclick={() => openIglesia(c.id)}>{t('Ficha de la iglesia')}</button>{/if}
		{#each planters as p (p.person_id)}
			<button type="button" class="chip fp" onclick={() => openFicha(p.person_id)}>{planters.length > 1 ? t('Ficha de {name}', { name: p.name.split(' ')[0] }) : t('Ver ficha')}</button>
		{/each}
		{#if caps.admin && !located}
			<button type="button" class="chip fp" onclick={onaddress}>{c.address_text ? t('Ubicar dirección') : t('Cargar dirección')}</button>
		{/if}
	</span>
</div>
