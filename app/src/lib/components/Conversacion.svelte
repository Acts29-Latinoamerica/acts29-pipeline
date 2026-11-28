<script>
	// §7 y §8: mensajes entre el equipo y un plantador, dentro de la app.
	// El equipo puede avisarle por email (Gmail de quien escribe) que tiene un mensaje nuevo.
	import { onMount, tick } from 'svelte';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { fmt } from '#lib/format.js';
	import { t, loc } from '#lib/i18n.svelte.js';
	import { primerNombre } from '#lib/emails.js';
	import { permisoGmail, armarEmail, enviarEmail, prepararGoogle } from '#lib/gmail.js';

	/**
	 * @type {{ personId: number, equipo: boolean, plantador: { first_name: string, email?: string | null },
	 *   coordinador?: string, cuenta?: string, onLeido?: () => void }}
	 */
	let { personId, equipo, plantador, coordinador = 'Facundo', cuenta = '', onLeido } = $props();

	/** @type {any[]} */ let msgs = $state([]);
	let texto = $state('');
	let avisar = $state(true);
	let enviando = $state(false);
	let cargado = $state(false);
	/** @type {HTMLElement | undefined} */ let caja = $state();

	const hora = $derived(new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit' }));
	const cuando = (/** @type {string} */ s) => { const d = new Date(s); return `${fmt.format(d)} · ${hora.format(d)}`; };

	async function cargar() {
		const { data, error } = await sb().from('messages').select('id, from_team, author_name, body, created_at, read_at').eq('person_id', personId).order('created_at').limit(300);
		if (error) { cargado = true; toast(t('No se pudieron cargar los mensajes.')); return; }
		msgs = data ?? []; cargado = true;
		await tick(); caja?.scrollTo({ top: caja.scrollHeight });
		// marcar como leído lo que escribió el otro lado
		if (msgs.some((m) => m.from_team !== equipo && !m.read_at)) {
			await sb().rpc('marcar_leidos', { p_person: personId });
			onLeido?.();
		}
	}
	onMount(() => {
		if (equipo) prepararGoogle().catch(() => {});
		const iv = setInterval(() => { if (document.visibilityState === 'visible') cargar(); }, 45000);
		return () => clearInterval(iv);
	});
	$effect(() => { personId; cargar(); });

	/** @param {SubmitEvent} e */
	async function enviar(e) {
		e.preventDefault();
		const body = texto.trim();
		if (!body) return;
		enviando = true;
		try {
			// el permiso de Gmail se pide primero, justo después del clic
			const tk = equipo && avisar && plantador.email ? await permisoGmail(cuenta).catch((/** @type {Error} */ err) => { toast(err.message + ' ' + t('El mensaje se guarda igual, sin aviso por email.')); return ''; }) : '';
			const { error } = await sb().from('messages').insert({ person_id: personId, from_team: equipo, body });
			if (error) { toast(t('No se pudo enviar: {e}', { e: error.message })); return; }
			texto = '';
			if (tk && plantador.email) {
				const origen = typeof location !== 'undefined' ? location.origin : 'https://app.acts29latinos.com';
				const raw = armarEmail({
					to: [plantador.email], asunto: 'Tienes un mensaje nuevo · Acts 29 América Latina',
					cuerpo: `Hola, ${primerNombre(plantador.first_name)}:\n\nTe escribimos un mensaje en la app de Acts 29 América Latina. Para leerlo y responder, entra aquí:\n${origen}/plantador\n\nEntra con este mismo email (${plantador.email}), con tu cuenta de Google o con un link que te llega por email. No hace falta contraseña.\n\nUn abrazo,\nEquipo de Acts 29 América Latina`
				});
				await enviarEmail(tk, raw).then(() => toast(t('Mensaje enviado. Le avisamos por email.'))).catch((/** @type {Error} */ err) => toast(t('Mensaje guardado, pero no salió el aviso por email: {e}', { e: err.message })));
			} else toast(t('Mensaje enviado.'));
			await cargar();
		} finally { enviando = false; }
	}
</script>

<div class="conv">
	<div class="thread" bind:this={caja} aria-live="polite">
		{#each msgs as m (m.id)}
			<div class="bub {m.from_team ? 'c' : 'p'}">{m.body}<small>{m.from_team ? (equipo ? m.author_name ?? t('Equipo') : m.author_name ?? coordinador) : equipo ? primerNombre(plantador.first_name) : t('Tú')} · {cuando(m.created_at)}{equipo && !m.from_team && !m.read_at ? ' · ' + t('nuevo') : ''}</small></div>
		{:else}
			<p class="empty-note">{!cargado ? t('Cargando…') : equipo ? t('Todavía no hay mensajes con {name}.', { name: primerNombre(plantador.first_name) }) : t('Todavía no hay mensajes. Si tienes una duda, escríbele a {name} aquí.', { name: coordinador })}</p>
		{/each}
	</div>
	<form class="send" onsubmit={enviar}>
		<label class="sr-only" for="msg-{personId}">{t('Mensaje')}</label>
		<textarea id="msg-{personId}" class="field" rows="2" maxlength="4000" placeholder={t('Escríbele a {name}', { name: equipo ? primerNombre(plantador.first_name) : coordinador })} bind:value={texto}
			onkeydown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) /** @type {HTMLFormElement} */ (e.currentTarget.form)?.requestSubmit(); }}></textarea>
		<button class="btn" type="submit" disabled={enviando || !texto.trim()}>{enviando ? t('Enviando…') : t('Enviar')}</button>
	</form>
	{#if equipo}
		{#if plantador.email}<label class="aviso"><input type="checkbox" bind:checked={avisar} /> {t('Avisarle por email que tiene un mensaje nuevo (sale desde {from})', { from: cuenta || t('tu Gmail') })}</label>
		{:else}<p class="empty-note">{t('No tiene email cargado: no le llega aviso, lo verá cuando entre a la app.')}</p>{/if}
	{/if}
</div>

<style>
	.conv { display: grid; gap: 8px; }
	.thread { max-height: 360px; overflow-y: auto; padding-right: 2px; }
	.bub { white-space: pre-wrap; overflow-wrap: anywhere; }
	.send { align-items: flex-end; }
	.send textarea { flex: 1; min-width: 0; resize: vertical; font: inherit; font-size: 16px; line-height: 1.4; }
	.aviso { display: flex; gap: 8px; align-items: center; font-size: 12.5px; color: var(--muted); }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
