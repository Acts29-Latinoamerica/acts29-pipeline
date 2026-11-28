<script>
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ eyebrow: string, title: string, step: string, children?: import('svelte').Snippet }} */
	let { eyebrow, title, step, children } = $props();
</script>

<svelte:head><title>{t(title)} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="state-page">
		<div class="state-card">
			<div class="eyebrow">{t(eyebrow)}</div>
			<h1 class="bebas">{t(title)}</h1>
			<span class="soon-tag">{t('Llega en la entrega {step}', { step })}</span>
			{#if children}{@render children()}{/if}
			<p>{t('Esta primera versión trae el')} <b>{t('mapa')}</b>, {t('el')} <b>pipeline</b> {t('y las')} <b>{t('fichas')}</b>. {t('Esta sección ya está diseñada en la maqueta y se construye en las próximas entregas.')}</p>
			<a class="btn ghost" href="/" style="align-self:flex-start;text-decoration:none">{t('Volver al mapa')}</a>
		</div>
	</div>
</section>
