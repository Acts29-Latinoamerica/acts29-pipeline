<script>
	import { t } from '#lib/i18n.svelte.js';
</script>

<svelte:head><title>{t('Configurar')} · Pipeline A29</title></svelte:head>

<main class="state-page" style="height:auto;min-height:100vh">
	<section class="state-card">
		<img src="/marca/AL-Whitea29.png" alt={t('Acts 29 América Latina')} style="height:40px;width:auto;align-self:flex-start" />
		<div class="eyebrow">{t('Primer arranque')}</div>
		<h1 class="bebas">{t('Falta conectar con Supabase')}</h1>
		<p>{t('La app no encuentra las llaves de conexión. Se cargan una sola vez, en un archivo privado que nunca se sube a GitHub.')}</p>
		<ol>
			<li>{t('En la carpeta')} <code>app</code>, {t('copia')} <code>.env.example</code> {t('y nómbralo')} <code>.env</code>.</li>
			<li>{t('En Supabase, proyecto')} <b>pipeline-acts29</b> → <b>Project Settings → API Keys</b>: {t('copia la')} <b>Project URL</b> {t('y la')} <b>Publishable key</b>.</li>
			<li>{t('Pega cada una después del')} <code>=</code> {t('que corresponde y guarda.')}</li>
			<li>{t('Reinicia la vista previa.')}</li>
		</ol>
		<p>{t('La')} <b>secret key</b> ({t('o')} <i>service_role</i>) {t('no va en este archivo: la app no la necesita.')}</p>
	</section>
</main>
