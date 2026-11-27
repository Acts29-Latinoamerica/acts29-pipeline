<script>
	/** @type {{ eyebrow: string, title: string, step: string, children?: import('svelte').Snippet }} */
	let { eyebrow, title, step, children } = $props();
</script>

<svelte:head><title>{title} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="state-page">
		<div class="state-card">
			<div class="eyebrow">{eyebrow}</div>
			<h1 class="bebas">{title}</h1>
			<span class="soon-tag">Llega en la entrega {step}</span>
			{#if children}{@render children()}{/if}
			<p>Esta primera versión trae el <b>mapa</b>, el <b>pipeline</b> y las <b>fichas</b>. Esta sección ya está diseñada en la maqueta y se construye en las próximas entregas.</p>
			<a class="btn ghost" href="/" style="align-self:flex-start;text-decoration:none">Volver al mapa</a>
		</div>
	</div>
</section>
