<script>
	import { lang } from '#lib/i18n.svelte.js';
	import { enhance } from '$app/forms';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
	const en = $derived(lang() === 'en');
	const CONTACTO = 'americalatina@acts29.com';
</script>

<svelte:head>
	<title>{en ? 'Privacy policy' : 'Política de privacidad'} · Pipeline A29</title>
</svelte:head>

<section class={data.user ? 'view scroll active' : 'pp-suelta'}>
	<article class="pp" lang={en ? 'en' : 'es'}>
		<a href={data.user ? '/' : '/login'} class="pp-logo"><img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" width="150" height="50" /></a>
		<div class="eyebrow">Pipeline A29</div>
		{#if en}
			<h1 class="bebas">Privacy policy</h1>
			<p class="pp-fecha">Last updated: November 28, 2026</p>

			<p>This policy explains what information the <b>Pipeline A29</b> app (app.acts29latinos.com) collects, what it is used for and who can see it. The app belongs to <b>Acts 29 Latin America</b>, the Latin American region of the Acts 29 church planting network, and is used by its team to accompany church planters from the time they apply until they become members of the network.</p>

			<h2>Who can use the app</h2>
			<p>Only people the team invites: the Acts 29 Latin America staff, region leaders, assessors, pastors of member churches and planters in process. Each person sees only what their role allows. It is not a public app, and it does not sell or show advertising.</p>

			<h2>What information we keep</h2>
			<ul>
				<li><b>Account:</b> name, email, photo and language, from the Google account or email link you use to sign in.</li>
				<li><b>Planters and pastors:</b> contact details, city and country, church, spouse and family details they share with us, their stage in the process, next steps, notes from the team, forms, documents and messages.</li>
				<li><b>Assessments:</b> dates, participants, logistics, and the team's assessment notes and recommendations. These are <b>confidential</b> and only seen by administrators and assessors.</li>
				<li><b>Network activities:</b> events, trips and their photos, receipts and budget.</li>
				<li><b>Technical records:</b> who changed what and when, to keep a history and protect the data.</li>
			</ul>

			<h2>What we use it for</h2>
			<p>Only to accompany planters and churches in the network: follow each process, organize assessments, send reminders and the emails the process requires, prepare internal reports, and publish news of the network on its own social media accounts. We do not sell or rent personal information, and we do not use it for advertising.</p>

			<h2>Social media (Instagram, Facebook and YouTube)</h2>
			<p>The app can connect to the <b>official accounts of Acts 29 Latin America</b> on Instagram, Facebook and YouTube to schedule and publish the network's own content (photos, videos and texts prepared by the team). With that connection the app only uses what is necessary to publish on those accounts and see the result of each post. It does not read private messages or collect information about followers or other users. Photos of people are only published if the team marked them as suitable for social media.</p>

			<h2>Google services</h2>
			<p>The app uses Google to sign in and, for the team, Google Drive, Google Sheets and Gmail (to save files of the network, keep the pipeline sheet in sync and create drafts or send the process emails from the team member's own account). The use and transfer of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener" target="_blank">Google API Services User Data Policy</a>, including the Limited Use requirements. Gmail access is used only when a team member creates or sends an email from the app; messages are not read or stored.</p>

			<h2 id="youtube">YouTube API Services</h2>
			<p>Pipeline A29 uses the <b>YouTube API Services</b> to upload videos to the official channel of Acts 29 Latin America («Acts 29 Latinoamerica»). By connecting a YouTube channel or using the app's YouTube features, you agree to be bound by the <a href="https://www.youtube.com/t/terms" rel="noopener" target="_blank">YouTube Terms of Service</a>, and the <a href="https://policies.google.com/privacy" rel="noopener" target="_blank">Google Privacy Policy</a> applies.</p>
			<ul>
				<li><b>What we access:</b> the identity of the connected channel (channels.list) and the upload of videos the team prepared and approved (videos.insert). We do not read or store data from other channels or users, comments, subscribers or analytics.</li>
				<li><b>What we store:</b> the channel ID and name, an access key to renew the connection (kept in a private database table, never sent to the browser), and the ID and link of each video we uploaded.</li>
				<li><b>What we share:</b> nothing. The data is only used to publish on the network's own channel.</li>
				<li><b>How to revoke access:</b> an administrator can disconnect the channel at any time in Media › Scheduler, which deletes the access key immediately. You can also revoke it from your Google account at <a href="https://security.google.com/settings/security/permissions" rel="noopener" target="_blank">security.google.com/settings/security/permissions</a>.</li>
				<li><b>Deletion:</b> when access is revoked, the access key is deleted immediately. On request, we delete the rest of the stored YouTube data (channel name and links of uploaded videos) within 7 days; write to <a href="mailto:{CONTACTO}">{CONTACTO}</a>.</li>
			</ul>
			<p>The app does not use cookies or similar technologies to collect information through the YouTube API Services; it only uses a session cookie to keep team members signed in.</p>

			<h2>Where it is stored and who helps us</h2>
			<p>The information is stored in <b>Supabase</b> (database, servers in São Paulo, Brazil) and the app is served by <b>Cloudflare</b>. Other services process only what is needed for their task: <b>Google</b> (sign-in, Drive, Sheets, Gmail), <b>Resend</b> (automatic emails), <b>Notion</b> (the team's notes), <b>Geoapify</b> (address search) and <b>Meta</b> and <b>YouTube</b> (publishing on the network's accounts). Assistants used by the team (bots) access the app with their own keys, with limited permissions and every call recorded.</p>

			<h2>How long we keep it</h2>
			<p>While the person is in process or part of the network. When someone leaves the process, their file is archived and the team can delete it on request. Receipts and budget records are kept as long as accounting requires.</p>

			<h2>Your rights and how to delete your data</h2>
			<p>You can ask to see, correct or delete your information, or to have your account removed, by writing to <a href="mailto:{CONTACTO}">{CONTACTO}</a> with the subject "Datos personales". We answer within 30 days. Pastors of member churches can also correct their own details in "My profile" inside the app. If you connected a Facebook or Instagram account and want its data removed, write to the same address: we will delete it and confirm by email.</p>

			<h2>Security</h2>
			<p>Access requires signing in. Permissions are checked by the database itself, not only on screen; confidential data (assessments, "Team only" notes) is only visible to administrators and assessors; and the phone app only stores the app's files, never people's data.</p>

			<h2>Changes and contact</h2>
			<p>If this policy changes, we will update the date above. For any question: <a href="mailto:{CONTACTO}">{CONTACTO}</a>.</p>
		{:else}
			<h1 class="bebas">Política de privacidad</h1>
			<p class="pp-fecha">Última actualización: 28 de noviembre de 2026</p>

			<p>Esta política explica qué información guarda la app <b>Pipeline A29</b> (app.acts29latinos.com), para qué la usa y quién la ve. La app es de <b>Acts 29 América Latina</b>, la región latinoamericana de la red de plantación de iglesias Acts 29, y la usa su equipo para acompañar a los plantadores desde que aplican hasta que son miembros de la red.</p>

			<h2>Quién usa la app</h2>
			<p>Solo las personas que el equipo invita: el equipo de Acts 29 América Latina, líderes de región, evaluadores, pastores de iglesias miembro y plantadores en proceso. Cada uno ve solo lo que corresponde a su rol. No es una app pública, no vende nada y no muestra publicidad.</p>

			<h2>Qué información guardamos</h2>
			<ul>
				<li><b>Cuenta:</b> nombre, email, foto e idioma, de la cuenta de Google o del link por email con que entras.</li>
				<li><b>Plantadores y pastores:</b> datos de contacto, ciudad y país, iglesia, datos de la esposa y la familia que nos comparten, etapa del proceso, próximos pasos, notas del equipo, formularios, documentos y mensajes.</li>
				<li><b>Evaluaciones:</b> fechas, participantes, logística, y las notas y recomendaciones del equipo. Son <b>confidenciales</b>: solo las ven los administradores y los evaluadores.</li>
				<li><b>Actividades de la red:</b> eventos, viajes y sus fotos, recibos y presupuesto.</li>
				<li><b>Registros técnicos:</b> quién cambió qué y cuándo, para tener historial y cuidar los datos.</li>
			</ul>

			<h2>Para qué la usamos</h2>
			<p>Solo para acompañar a los plantadores y a las iglesias de la red: seguir cada proceso, organizar las evaluaciones, enviar recordatorios y los emails que el proceso necesita, preparar reportes internos y publicar novedades de la red en sus propias redes sociales. No vendemos ni alquilamos datos personales, y no los usamos para publicidad.</p>

			<h2>Redes sociales (Instagram, Facebook y YouTube)</h2>
			<p>La app puede conectarse a las <b>cuentas oficiales de Acts 29 América Latina</b> en Instagram, Facebook y YouTube para programar y publicar contenido propio de la red (fotos, videos y textos que prepara el equipo). Con esa conexión la app usa solo lo necesario para publicar en esas cuentas y ver el resultado de cada publicación. No lee mensajes privados ni junta datos de seguidores u otros usuarios. Las fotos de personas solo se publican si el equipo las marcó como aptas para redes.</p>

			<h2>Servicios de Google</h2>
			<p>La app usa Google para entrar y, en el caso del equipo, Google Drive, Google Sheets y Gmail (para guardar archivos de la red, mantener sincronizada la planilla del pipeline y crear borradores o enviar los emails del proceso desde la propia cuenta de quien los envía). El uso y la transferencia de la información que se recibe de las APIs de Google cumplen la <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener" target="_blank">Política de datos de usuario de los servicios de API de Google</a>, incluidos los requisitos de uso limitado. El acceso a Gmail se usa solo cuando alguien del equipo crea o envía un email desde la app; no se leen ni se guardan los mensajes.</p>

			<h2 id="youtube">Servicios de API de YouTube</h2>
			<p>Pipeline A29 usa los <b>Servicios de API de YouTube</b> para subir videos al canal oficial de Acts 29 América Latina («Acts 29 Latinoamerica»). Al conectar un canal de YouTube o usar las funciones de YouTube de la app, aceptas las <a href="https://www.youtube.com/t/terms" rel="noopener" target="_blank">Condiciones del Servicio de YouTube</a>, y se aplica la <a href="https://policies.google.com/privacy" rel="noopener" target="_blank">Política de Privacidad de Google</a>.</p>
			<ul>
				<li><b>A qué accedemos:</b> a la identidad del canal conectado (channels.list) y a la subida de los videos que el equipo preparó y aprobó (videos.insert). No leemos ni guardamos datos de otros canales o usuarios, comentarios, suscriptores ni estadísticas.</li>
				<li><b>Qué guardamos:</b> el identificador y el nombre del canal, una llave para renovar la conexión (en una tabla privada de la base, que nunca llega al navegador) y el identificador y el enlace de cada video subido.</li>
				<li><b>Qué compartimos:</b> nada. Los datos solo se usan para publicar en el canal propio de la red.</li>
				<li><b>Cómo quitar el acceso:</b> un administrador puede desconectar el canal en cualquier momento en Medios › Programador, y la llave se borra al instante. También puedes quitarlo desde tu cuenta de Google en <a href="https://security.google.com/settings/security/permissions" rel="noopener" target="_blank">security.google.com/settings/security/permissions</a>.</li>
				<li><b>Borrado:</b> cuando se quita el acceso, la llave se borra al instante. Si lo pides, borramos el resto de los datos de YouTube guardados (el nombre del canal y los enlaces de los videos subidos) en un plazo de 7 días; escribe a <a href="mailto:{CONTACTO}">{CONTACTO}</a>.</li>
			</ul>
			<p>La app no usa cookies ni tecnologías parecidas para juntar información mediante los Servicios de API de YouTube; solo usa una cookie de sesión para que el equipo siga con su sesión iniciada.</p>

			<h2>Dónde se guarda y quién nos ayuda</h2>
			<p>La información se guarda en <b>Supabase</b> (base de datos, servidores en São Paulo, Brasil) y la app se publica con <b>Cloudflare</b>. Otros servicios procesan solo lo necesario para su tarea: <b>Google</b> (ingreso, Drive, Sheets, Gmail), <b>Resend</b> (emails automáticos), <b>Notion</b> (notas del equipo), <b>Geoapify</b> (buscador de direcciones) y <b>Meta</b> y <b>YouTube</b> (publicar en las cuentas de la red). Los asistentes que usa el equipo (bots) entran con su propia llave, con permisos limitados, y cada llamada queda registrada.</p>

			<h2>Cuánto tiempo la guardamos</h2>
			<p>Mientras la persona está en proceso o es parte de la red. Cuando alguien sale del proceso, su ficha queda archivada y el equipo puede borrarla si lo pide. Los recibos y el presupuesto se guardan el tiempo que pida la contabilidad.</p>

			<h2>Tus derechos y cómo borrar tus datos</h2>
			<p>Puedes pedir ver, corregir o borrar tu información, o que eliminemos tu cuenta, escribiendo a <a href="mailto:{CONTACTO}">{CONTACTO}</a> con el asunto «Datos personales». Respondemos en un plazo de 30 días. Los pastores de iglesias miembro también pueden corregir sus datos desde «Mi perfil», dentro de la app. Si conectaste una cuenta de Facebook o Instagram y quieres que se borren sus datos, escribe a la misma dirección: los borramos y te lo confirmamos por email.</p>

			<h2>Seguridad</h2>
			<p>Para entrar hay que iniciar sesión. Los permisos los revisa la propia base de datos, no solo la pantalla; los datos confidenciales (evaluaciones y notas «Solo equipo») solo los ven administradores y evaluadores; y la app instalada en el teléfono guarda solo los archivos de la app, nunca datos de personas.</p>

			<h2>Cambios y contacto</h2>
			<p>Si esta política cambia, actualizamos la fecha de arriba. Para cualquier consulta: <a href="mailto:{CONTACTO}">{CONTACTO}</a>.</p>
		{/if}

		{#if !data.user}
			<form method="POST" action="?/idioma" use:enhance class="pp-lang"><input type="hidden" name="lang" value={en ? 'es' : 'en'} /><button type="submit" lang={en ? 'es' : 'en'}>{en ? 'Ver en español' : 'View in English'}</button></form>
		{/if}
	</article>
</section>

<style>
	.pp-suelta { position: fixed; inset: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }
	.pp { max-width: 720px; margin: 0 auto; padding: 32px 18px 80px; line-height: 1.65; font-size: 15px; }
	.pp-logo { display: inline-block; margin-bottom: 18px; }
	.pp-logo img { height: 40px; width: auto; }
	.pp h1 { font-size: 48px; line-height: 1; margin: 6px 0 4px; }
	.pp-fecha { color: var(--muted); font-size: 13px; margin-bottom: 18px; }
	.pp h2 { font-size: 16px; margin: 26px 0 6px; color: var(--gold-2); }
	.pp p, .pp li { color: var(--ink); }
	.pp ul { padding-left: 20px; display: grid; gap: 6px; }
	.pp a { color: var(--gold-2); text-decoration: underline; overflow-wrap: anywhere; }
	.pp-lang { margin-top: 28px; }
	.pp-lang button { background: none; border: 0; color: var(--gold-2); font: inherit; font-size: 14px; text-decoration: underline; cursor: pointer; min-height: 44px; padding: 8px 0; }
</style>
