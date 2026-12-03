<script>
	import { ST, ASS_STEPS, OWNER } from '#lib/catalog.js';
	import { dueChip, initials, shortName } from '#lib/format.js';
	import { openFicha } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ p: any, i?: number }} */
	let { p, i = 0 } = $props();
	const s = $derived(ST[p.stage]);
	const o = $derived(OWNER[/** @type {keyof typeof OWNER} */ (p.action_owner)] ?? { t: 'Sin responsable' });
	const due = $derived(dueChip(p.due_date));
	// sin seguimiento del coordinador, la persona llega sin esos datos (server/pipeline.js)
	const seg = $derived('action_owner' in p);
</script>

<button type="button" class="card" style="animation-delay:{Math.min(i, 12) * 45}ms" onclick={() => openFicha(p.id)}>
	<span class="av" style="background:{s.hex};color:{s.hex}"><span style="color:var(--deep)">{initials(p)}</span></span>
	<span>
		<span class="c-name">{shortName(p)}</span>
		<span class="c-meta" style="display:block">{p.city}, {t(p.country)}{p.stage === 'ass' && p.assessment_step ? ' · ' + t(ASS_STEPS[p.assessment_step - 1]) : ''}</span>
		{#if p.next_action}<span class="c-next" style="display:block">→ {p.next_action}</span>{/if}
	</span>
	{#if seg}<span class="c-side"><span class="chip {'cls' in o ? o.cls : ''}">{t(o.t)}</span><span class="chip {due.cls}">{due.text}</span></span>{/if}
</button>
