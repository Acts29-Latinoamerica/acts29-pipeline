<script>
	import { lang } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
	const en = $derived(lang() === 'en');
	const CONTACTO = 'americalatina@acts29.com';
</script>

<svelte:head><title>{en ? 'Data deletion' : 'Borrado de datos'} · Pipeline A29</title></svelte:head>

<section class={data.user ? 'view scroll active' : 'bd-suelta'}>
	<article class="bd" lang={en ? 'en' : 'es'}>
		<a href={data.user ? '/' : '/login'} class="bd-logo"><img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" width="150" height="50" /></a>
		<div class="eyebrow">Pipeline A29</div>
		{#if en}
			<h1 class="bebas">Data deletion</h1>
			<p>To delete the information the <b>Pipeline A29</b> app keeps about you, including anything related to an Instagram or Facebook account you connected:</p>
			<ol>
				<li>Write to <a href="mailto:{CONTACTO}?subject=Datos%20personales">{CONTACTO}</a> with the subject "Datos personales".</li>
				<li>Tell us the name and email you use in the app, and the Instagram or Facebook account if it applies.</li>
				<li>We delete the data within 30 days and confirm it by email.</li>
			</ol>
			<p>If you connected the network's Instagram account, an administrator can also disconnect it at any time in Media › Scheduler; the access key is deleted right away. You can also remove the app from Instagram: Settings › Website permissions › Apps and websites.</p>
			<p>More details in the <a href="/privacidad">privacy policy</a>.</p>
		{:else}
			<h1 class="bebas">Borrado de datos</h1>
			<p>Para borrar la información que la app <b>Pipeline A29</b> guarda sobre ti, incluido lo relacionado con una cuenta de Instagram o Facebook que hayas conectado:</p>
			<ol>
				<li>Escribe a <a href="mailto:{CONTACTO}?subject=Datos%20personales">{CONTACTO}</a> con el asunto «Datos personales».</li>
				<li>Indícanos el nombre y el email que usas en la app y, si corresponde, la cuenta de Instagram o Facebook.</li>
				<li>Borramos los datos en un plazo de 30 días y te lo confirmamos por email.</li>
			</ol>
			<p>Si conectaste la cuenta de Instagram de la red, un administrador también puede desconectarla en cualquier momento en Medios › Programador; la llave de acceso se borra al instante. También puedes quitar la app desde Instagram: Configuración › Permisos de sitios web › Apps y sitios web.</p>
			<p>Más detalles en la <a href="/privacidad">política de privacidad</a>.</p>
		{/if}
	</article>
</section>

<style>
	.bd-suelta { position: fixed; inset: 0; overflow-y: auto; }
	.bd { max-width: 720px; margin: 0 auto; padding: 32px 18px 80px; line-height: 1.65; font-size: 15px; color: var(--ink); }
	.bd-logo { display: inline-block; margin-bottom: 18px; }
	.bd-logo img { height: 40px; width: auto; }
	.bd h1 { font-size: 48px; line-height: 1; margin: 6px 0 16px; }
	.bd p { margin-bottom: 12px; }
	.bd ol { padding-left: 22px; display: grid; gap: 6px; margin-bottom: 14px; }
	.bd a { color: var(--gold-2); text-decoration: underline; overflow-wrap: anywhere; }
</style>
