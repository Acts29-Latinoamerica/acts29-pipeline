<script>
	import { enhance } from '$app/forms';
	import { t, lang } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();
	let busy = $state('');
	const linkError = $derived(data.error === 'link');
</script>

<svelte:head><title>{t('Entrar')} · Pipeline A29</title></svelte:head>

<main class="auth">
	<section class="auth-card" aria-labelledby="auth-title">
		<img class="auth-logo" src="/marca/AL-Whitea29.png" alt={t('Acts 29 América Latina')} width="180" height="60" />
		<div class="eyebrow">{t('Pipeline y assessments')}</div>
		<h1 class="bebas" id="auth-title">{t('Hola, qué bueno verte')}</h1>

		{#if form?.sent}
			<div class="auth-sent" role="status">
				<b>{t('Revisa tu correo.')}</b>
				{t('Te enviamos un link a')} <b>{form.sent}</b>. {t('Ábrelo en este mismo navegador para entrar. Vence en una hora.')}
			</div>
		{:else}
			<p class="auth-sub">{t('Entra con tu cuenta de Google o pide un link a tu email. No hace falta contraseña.')}</p>

			{#if linkError}<p class="auth-msg" role="alert">{t('El link venció o ya se usó. Pide uno nuevo.')}</p>{/if}
			{#if form?.message}<p class="auth-msg" role="alert">{form.message}</p>{/if}

			<form method="POST" action="?/google" use:enhance={() => { busy = 'google'; return async ({ update }) => { await update(); busy = ''; }; }}>
				<button class="btn auth-google" type="submit" disabled={!!busy}>
					<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
					{busy === 'google' ? t('Abriendo Google…') : t('Entrar con Google')}
				</button>
			</form>

			<div class="auth-or"><span>{t('o')}</span></div>

			<form method="POST" action="?/email" class="auth-email" use:enhance={() => { busy = 'email'; return async ({ update }) => { await update({ reset: false }); busy = ''; }; }}>
				<label for="email">{t('Tu email')}</label>
				<input id="email" name="email" type="email" autocomplete="email" inputmode="email" required value={form?.email ?? ''} placeholder={t('nombre@iglesia.org')} />
				<button class="btn ghost" type="submit" disabled={!!busy}>{busy === 'email' ? t('Enviando…') : t('Enviarme un link')}</button>
			</form>
		{/if}

		{#if data.devLogin}
			<details class="auth-dev">
				<summary>Cuentas de prueba (solo en esta computadora)</summary>
				<form method="POST" action="?/dev" use:enhance>
					<select name="email" aria-label="Cuenta de prueba">
						<option value="admin@ejemplo.test">Administrador (ejemplo)</option>
						<option value="lider@ejemplo.test">Líder de región Andina (ejemplo)</option>
						<option value="evaluador@ejemplo.test">Evaluador (ejemplo)</option>
						<option value="pastor@ejemplo.test">Miembro de la red (ejemplo)</option>
						<option value="sinrol@ejemplo.test">Cuenta sin rol (ejemplo)</option>
					</select>
					<input name="password" type="password" autocomplete="off" placeholder="Clave de prueba" aria-label="Clave de prueba" required />
					<button class="btn ghost" type="submit">Entrar</button>
				</form>
				<p>Datos inventados. Este acceso no existe en la app publicada.</p>
			</details>
		{/if}

		<p class="auth-foot">{t('Datos confidenciales de la red. Solo para el equipo de Acts 29 América Latina, evaluadores y plantadores.')} <a class="auth-priv" href="/privacidad">{t('Política de privacidad')}</a> · <a class="auth-priv" href="/terminos">{t('Términos de servicio')}</a></p>
		<p class="auth-foot auth-yt">{t('Para publicar en el canal de la red, la app usa los Servicios de API de YouTube.')} <a class="auth-priv" href="https://www.youtube.com/t/terms" rel="noopener" target="_blank">{t('Condiciones de YouTube')}</a></p>
		<form class="auth-lang" method="POST" action="?/idioma" use:enhance><input type="hidden" name="lang" value={lang() === 'en' ? 'es' : 'en'} /><button type="submit" lang={lang() === 'en' ? 'es' : 'en'}>{lang() === 'en' ? 'Ver en español' : 'View in English'}</button></form>
	</section>
</main>

<style>
	.auth-priv { color: var(--gold-2); text-decoration: underline; white-space: nowrap; }
	.auth-lang { margin-top: 10px; text-align: center; }
	.auth-lang button { background: none; border: 0; color: var(--gold-2); font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer; min-height: 40px; padding: 8px; }
</style>
