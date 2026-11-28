<script>
	import { page } from '$app/state';
	import { t } from '#lib/i18n.svelte.js';
</script>

<svelte:head><title>{t('Algo no salió')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="state-page">
		<div class="state-card">
			<div class="eyebrow">Error {page.status}</div>
			<h1 class="bebas">{t(page.status === 403 ? 'Esta sección no es para tu cuenta' : page.status === 404 ? 'No encontramos esta página' : 'Algo no salió bien')}</h1>
			<p>{t(page.error?.message ?? 'Intenta de nuevo en un momento.')}</p>
			<a class="btn ghost" href="/" style="align-self:flex-start;text-decoration:none">{t('Volver al inicio')}</a>
		</div>
	</div>
</section>
