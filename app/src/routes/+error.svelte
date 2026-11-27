<script>
	import { page } from '$app/state';
</script>

<svelte:head><title>Algo no salió · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="state-page">
		<div class="state-card">
			<div class="eyebrow">Error {page.status}</div>
			<h1 class="bebas">{page.status === 403 ? 'Esta sección no es para tu cuenta' : page.status === 404 ? 'No encontramos esta página' : 'Algo no salió bien'}</h1>
			<p>{page.error?.message ?? 'Intenta de nuevo en un momento.'}</p>
			<a class="btn ghost" href="/" style="align-self:flex-start;text-decoration:none">Volver al inicio</a>
		</div>
	</div>
</section>
