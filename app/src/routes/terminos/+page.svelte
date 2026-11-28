<script>
	import { lang } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
	const en = $derived(lang() === 'en');
	const CONTACTO = 'americalatina@acts29.com';
</script>

<svelte:head><title>{en ? 'Terms of service' : 'Términos de servicio'} · Pipeline A29</title></svelte:head>

<section class={data.user ? 'view scroll active' : 'tr-suelta'}>
	<article class="tr" lang={en ? 'en' : 'es'}>
		<a href={data.user ? '/' : '/login'} class="tr-logo"><img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" width="150" height="50" /></a>
		<div class="eyebrow">Pipeline A29</div>
		{#if en}
			<h1 class="bebas">Terms of service</h1>
			<p class="tr-fecha">Last updated: November 28, 2026</p>
			<p><b>Pipeline A29</b> (app.acts29latinos.com) is an internal tool of <b>Acts 29 Latin America</b>, the Latin American region of the Acts 29 church planting network. By signing in or using it, you accept these terms.</p>
			<h2>Who can use it</h2>
			<p>Only people invited by the Acts 29 Latin America team: staff, region leaders, assessors, pastors of member churches and planters in process. Access is personal and can be removed by an administrator at any time.</p>
			<h2>Appropriate use</h2>
			<ul>
				<li>Use the app only for the work of the network.</li>
				<li>Keep the information of planters, churches and assessments confidential, and do not copy it to other services.</li>
				<li>Do not try to access sections or data that your role does not allow.</li>
			</ul>
			<h2>Publishing on social media and YouTube</h2>
			<p>Administrators can schedule posts on the official accounts of the network (Instagram, Facebook and YouTube). Nothing is published without an administrator's explicit approval. The content belongs to Acts 29 Latin America, and whoever approves it confirms they have the rights and the permission of the people who appear.</p>
			<p>The app uses the <b>YouTube API Services</b>. By using its YouTube features, you agree to be bound by the <a href="https://www.youtube.com/t/terms" rel="noopener" target="_blank">YouTube Terms of Service</a>; the <a href="https://policies.google.com/privacy" rel="noopener" target="_blank">Google Privacy Policy</a> also applies. See our <a href="/privacidad#youtube">privacy policy</a> for how we handle YouTube data.</p>
			<h2>Service</h2>
			<p>The app is provided as is, free of charge, for the internal use of the network. We may change or interrupt it, and we will let the team know of important changes.</p>
			<h2>Contact</h2>
			<p><a href="mailto:{CONTACTO}">{CONTACTO}</a></p>
		{:else}
			<h1 class="bebas">Términos de servicio</h1>
			<p class="tr-fecha">Última actualización: 28 de noviembre de 2026</p>
			<p><b>Pipeline A29</b> (app.acts29latinos.com) es una herramienta interna de <b>Acts 29 América Latina</b>, la región latinoamericana de la red de plantación de iglesias Acts 29. Al entrar o usarla, aceptas estos términos.</p>
			<h2>Quién la puede usar</h2>
			<p>Solo las personas que invita el equipo de Acts 29 América Latina: el equipo, líderes de región, evaluadores, pastores de iglesias miembro y plantadores en proceso. El acceso es personal y un administrador lo puede quitar en cualquier momento.</p>
			<h2>Uso adecuado</h2>
			<ul>
				<li>Usa la app solo para el trabajo de la red.</li>
				<li>Cuida la confidencialidad de la información de plantadores, iglesias y evaluaciones, y no la copies a otros servicios.</li>
				<li>No intentes entrar a secciones o datos que tu rol no permite.</li>
			</ul>
			<h2>Publicar en redes y en YouTube</h2>
			<p>Los administradores pueden programar publicaciones en las cuentas oficiales de la red (Instagram, Facebook y YouTube). Nada se publica sin la aprobación expresa de un administrador. El contenido es de Acts 29 América Latina, y quien lo aprueba confirma que tiene los derechos y el permiso de las personas que aparecen.</p>
			<p>La app usa los <b>Servicios de API de YouTube</b>. Al usar sus funciones de YouTube, aceptas las <a href="https://www.youtube.com/t/terms" rel="noopener" target="_blank">Condiciones del Servicio de YouTube</a>; también se aplica la <a href="https://policies.google.com/privacy" rel="noopener" target="_blank">Política de Privacidad de Google</a>. En nuestra <a href="/privacidad#youtube">política de privacidad</a> explicamos qué hacemos con los datos de YouTube.</p>
			<h2>Servicio</h2>
			<p>La app se ofrece tal como está, sin costo, para el uso interno de la red. Podemos cambiarla o interrumpirla, y avisaremos al equipo de los cambios importantes.</p>
			<h2>Contacto</h2>
			<p><a href="mailto:{CONTACTO}">{CONTACTO}</a></p>
		{/if}
	</article>
</section>

<style>
	.tr-suelta { position: fixed; inset: 0; overflow-y: auto; }
	.tr { max-width: 720px; margin: 0 auto; padding: 32px 18px 80px; line-height: 1.65; font-size: 15px; color: var(--ink); }
	.tr-logo { display: inline-block; margin-bottom: 18px; }
	.tr-logo img { height: 40px; width: auto; }
	.tr h1 { font-size: 48px; line-height: 1; margin: 6px 0 4px; }
	.tr-fecha { color: var(--muted); font-size: 13px; margin-bottom: 18px; }
	.tr h2 { font-size: 16px; margin: 24px 0 6px; color: var(--gold-2); }
	.tr p { margin-bottom: 10px; }
	.tr ul { padding-left: 20px; display: grid; gap: 6px; margin-bottom: 10px; }
	.tr a { color: var(--gold-2); text-decoration: underline; overflow-wrap: anywhere; }
</style>
