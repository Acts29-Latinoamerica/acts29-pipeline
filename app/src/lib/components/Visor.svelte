<script>
	// §9b: visor de fotos y videos. Flechas, teclado, deslizar en el celular y tira de miniaturas.
	import { onMount, tick } from 'svelte';
	import { t } from '#lib/i18n.svelte.js';

	// Cada archivo viene del Drive (drive_file_id) o ya tiene su dirección (url, p. ej. las fotos del programador)
	/** @type {{ lista: { drive_file_id?: string, url?: string, kind: string, name: string }[], inicio: number, titulo: string, onCerrar: () => void }} */
	let { lista, inicio, titulo, onCerrar } = $props();

	let i = $state(0);
	let abierto = $state(false);
	/** @type {HTMLElement | undefined} */ let tira = $state();
	/** @type {Element | null} */ let foco = null;
	const m = $derived(lista[i]);
	/** @param {{ drive_file_id?: string, url?: string }} x */
	const src = (x, tam = 0) => x.url ?? `/api/drive/medio/${encodeURIComponent(x.drive_file_id ?? '')}${tam ? `?tam=${tam}` : ''}`;

	onMount(() => {
		i = Math.max(0, Math.min(inicio, lista.length - 1));
		foco = document.activeElement;
		requestAnimationFrame(() => (abierto = true));
		const teclas = (/** @type {KeyboardEvent} */ e) => {
			if (e.key === 'Escape') { e.stopImmediatePropagation(); cerrar(); }
			else if (e.key === 'ArrowRight') { e.preventDefault(); paso(1); }
			else if (e.key === 'ArrowLeft') { e.preventDefault(); paso(-1); }
		};
		addEventListener('keydown', teclas, true);
		return () => removeEventListener('keydown', teclas, true);
	});
	$effect(() => { i; tick().then(() => tira?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })); });
	function paso(/** @type {number} */ d) { if (lista.length > 1) i = (i + d + lista.length) % lista.length; }
	function cerrar() { abierto = false; setTimeout(() => { onCerrar(); /** @type {HTMLElement | null} */ (foco)?.focus?.({ preventScroll: true }); }, 200); }
	let x0 = /** @type {number | null} */ (null);
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div id="lb" class:open={abierto} role="dialog" aria-modal="true" tabindex="-1" aria-label={t('Visor de fotos: {titulo}', { titulo })}
	onclick={(e) => { const el = /** @type {HTMLElement} */ (e.target); if (el === e.currentTarget || el.classList.contains('lb-fig')) cerrar(); }}
	ontouchstart={(e) => (x0 = e.touches[0].clientX)} ontouchend={(e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) paso(dx < 0 ? 1 : -1); x0 = null; }}>
	<button class="close lb-x" type="button" aria-label={t('Cerrar visor')} onclick={cerrar}><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
	<button class="lb-nav lb-prev" type="button" aria-label={t('Anterior')} disabled={lista.length < 2} onclick={() => paso(-1)}><svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M15 5l-7 7 7 7" /></svg></button>
	<figure class="lb-fig">
		<div class="lb-media">
			{#key i}
				{#if m?.kind === 'video'}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video src={src(m)} controls playsinline preload="metadata" poster={m.url ? undefined : src(m, 1200)}></video>
				{:else if m}
					<img src={src(m, 1600)} alt={m.name} />
				{/if}
			{/key}
		</div>
		<figcaption class="lb-cap"><b>{titulo}</b> · {t(m?.kind === 'video' ? 'Video {n} de {total}' : 'Foto {n} de {total}', { n: i + 1, total: lista.length })}</figcaption>
	</figure>
	<button class="lb-nav lb-next" type="button" aria-label={t('Siguiente')} disabled={lista.length < 2} onclick={() => paso(1)}><svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M9 5l7 7-7 7" /></svg></button>
	<div class="lb-thumbs" bind:this={tira}>
		{#each lista as x, j (j)}
			<button type="button" class="ph" style="--h:210" aria-label={t('Ir a {n}', { n: j + 1 })} aria-current={j === i} onclick={() => (i = j)}>{#if x.kind === 'video' && x.url}<span class="lb-vid" aria-hidden="true">▶</span>{:else}<img src={src(x, 160)} alt="" loading="lazy" />{/if}</button>
		{/each}
	</div>
</div>
