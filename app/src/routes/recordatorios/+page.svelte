<script>
	import { enhance } from '$app/forms';
	import { openFicha } from '#lib/ui.svelte.js';
	import { fmtYear } from '#lib/format.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	const e = $derived(/** @type {any} */ (data.ensayo));
	const KIND = { antes: 'Vence pronto', vencido: 'Vencido', vencido2: 'Sigue vencido', reporte: 'Reporte semanal', prueba: 'Prueba', vuelta: 'Resumen de vuelta' };
	let cambio = $state('');
	const hora = $derived(new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
	let ocupado = $state('');
	const enviar = (/** @type {string} */ k) => () => { ocupado = k; return async (/** @type {any} */ { update }) => { await update({ reset: false }); ocupado = ''; }; };
	/** @param {Event} ev */
	const auto = (ev) => {
		const el = /** @type {HTMLInputElement} */ (ev.currentTarget), f = /** @type {HTMLFormElement} */ (el.form);
		cambio = el.name.startsWith('vac_') ? 'vacaciones' : el.name.startsWith('silencio') ? 'silencio' : '';
		/** @type {HTMLInputElement} */ (f.elements.namedItem('cambio')).value = cambio;
		// las vacaciones se guardan recién cuando están las dos fechas (o ninguna)
		if (cambio === 'vacaciones') { const [a, b] = ['vac_desde', 'vac_hasta'].map((k) => /** @type {HTMLInputElement} */ (f.elements.namedItem(k)).value); if (!!a !== !!b) return; }
		f.requestSubmit();
	};
	const D = (/** @type {string} */ s) => new Date(s + 'T12:00:00Z');
</script>

<svelte:head><title>{t('Recordatorios')} · Pipeline A29</title></svelte:head>

<section class="view scroll active rc">
	<div class="eyebrow">{t('Gestión')}</div>
	<h1 class="bebas">{t('Recordatorios y reporte semanal')}</h1>
	<p class="p-sub">{t('Cada día a las 7:00 (Uruguay) la app revisa quién tiene un paso por vencer o vencido y le manda un recordatorio. Los lunes, quien coordina recibe el reporte «Trabados y vencidos».')}</p>

	{#if form?.error}<p class="aviso mal" role="alert">{form.error}</p>{:else if form?.ok}<p class="aviso" role="status">{form.ok}</p>{/if}

	{#if !data.configurado}
		<div class="box falta"><h5>{t('Falta configurar el envío')}</h5>
			<p>{t('Los emails salen con')} <b>Resend</b>{t('. Hasta que esté configurado no sale nada (ni recordatorios ni reporte). Pasos:')}</p>
			<ol>
				<li>{t('Crear la cuenta en resend.com con la cuenta de Google de Acts 29 (plan gratis: 3.000 emails por mes).')}</li>
				<li>{t('En Resend,')} <i>Domains › Add domain</i>: <code>acts29latinos.com</code>. {t('Resend muestra unos registros DNS.')}</li>
				<li>{t('Cargar esos registros en Squarespace (DNS de acts29latinos.com) y esperar a que Resend lo marque como verificado.')}</li>
				<li>{t('En Resend,')} <i>API Keys › Create</i> {t('con permiso «Sending access». Copiarla.')}</li>
				<li>{t('En Cloudflare (proyecto de la app), agregarla como secreto')} <code>RESEND_API_KEY</code> {t('y volver a publicar.')}</li>
			</ol>
		</div>
	{/if}

	<div class="rc-cols">
		<div class="box"><h5>{t('Interruptor')}</h5>
			<form method="POST" action="?/ajustes" use:enhance={enviar('ajustes')}>
				<label class="rc-sw"><input type="checkbox" name="activos" checked={!!e?.activos} onchange={auto} /><span><b>{t('Recordatorios a los plantadores')}</b><small>{e?.activos ? t('Prendidos: salen solos cada mañana.') : t('Apagados: no le sale nada a ningún plantador.')}</small></span></label>
				<label class="rc-sw"><input type="checkbox" name="reporte" checked={e?.reporteActivo !== false} onchange={auto} /><span><b>{t('Reporte semanal')}</b><small>{t('Los lunes, solo a quien coordina (no a todos los administradores).')}</small></span></label>
				<label class="rc-para"><span>{t('Lo recibe')}</span><input class="field" type="email" name="reporte_para" value={data.reportePara.join(', ')} onchange={auto} autocomplete="off" /></label>
				<label class="rc-para"><span>{t('Idioma del reporte')}</span><select class="field" name="reporte_idioma" value={data.reporteIdioma} onchange={auto}><option value="es">{t('Español')}</option><option value="en">{t('Inglés')}</option></select></label>
				<input type="hidden" name="cambio" value="" />
				<div class="rc-grupo"><b>{t('Vacaciones')}</b><small>{t('En esas fechas no sale el reporte ni cuentan los días «sin contacto». Al volver te llega un resumen. Los recordatorios a los plantadores siguen.')}</small>
					<div class="rc-fechas"><label>{t('Desde')}<input class="field" type="date" name="vac_desde" value={data.ajusteVacaciones.desde} onchange={auto} /></label>
					<label>{t('Hasta')}<input class="field" type="date" name="vac_hasta" value={data.ajusteVacaciones.hasta} onchange={auto} /></label></div></div>
				<label class="rc-sw"><input type="checkbox" name="silencio" checked={data.silencio.activo} onchange={auto} /><span><b>{t('Regla de silencio')}</b><small>{t('Si un plantador no contesta: recordatorio a los 7 días de vencido, otro a los 14, y a los 21 queda en pausa. Se deshace desde Decisiones.')}</small></span></label>
				{#if data.silencio.activo}<label class="rc-para"><span>{t('Corre desde')}</span><input class="field" type="date" name="silencio_desde" value={data.silencio.desde} onchange={auto} /></label>{/if}
			</form>
			<p class="empty-note">{t('Salen desde')} <b>{data.from}</b>{t('; las respuestas llegan a')} <b>{data.replyTo}</b>. {t('Solo se avisa cuando la próxima acción le toca al plantador y tiene fecha y email. Nunca dos veces el mismo aviso.')} {t('Cada recordatorio sale en el idioma que el plantador eligió en la app; si nunca entró, en español.')}</p>
			<ul class="reglas">{#each Object.entries(data.reglas) as [k, regla] (k)}<li><b>{t(KIND[/** @type {keyof typeof KIND} */ (k)])}:</b> {t(regla)}.</li>{/each}</ul>
			<div class="fila">
				<form method="POST" action="?/prueba" use:enhance={enviar('prueba')}><button class="btn" disabled={!data.configurado || !!ocupado}>{ocupado === 'prueba' ? t('Enviando…') : t('Mandarme una prueba ({email})', { email: data.yo })}</button></form>
				<form method="POST" action="?/reporte" use:enhance={enviar('reporte')}><button class="btn ghost" disabled={!data.configurado || !!ocupado}>{ocupado === 'reporte' ? t('Enviando…') : t('Enviar el reporte ahora')}</button></form>
			</div>
		</div>

		<div class="box"><h5>{t('Lo que saldría hoy')} · {e?.plan?.length ?? 0}</h5>
			{#if e?.error}<p class="aviso mal">{e.error}</p>
			{:else}
				{#each e.plan as r (r.id + r.kind)}
					<button type="button" class="fila-p" onclick={() => openFicha(r.id)}>
						<span><b>{r.nombre}</b><small>«{r.accion}» · {fmtYear.format(D(r.due))}{r.lang === 'en' ? ` · ${t('en inglés')}` : ''}</small></span>
						<span class="chip {r.kind === 'antes' ? 'soon' : 'late'}">{t(KIND[/** @type {keyof typeof KIND} */ (r.kind)])}</span>
					</button>
				{:else}<p class="empty-note">{t('Hoy no le toca recordatorio a nadie.')}</p>{/each}
				{#if e.plan.length && !e.activos}<p class="empty-note">{t('El interruptor está apagado: no se van a enviar.')}</p>{/if}
			{/if}
		</div>
	</div>

	<div class="box"><h5>{t('Últimos envíos')}</h5>
		{#each data.log as l (l.id)}
			<div class="log">
				<span class="chip {l.status === 'enviado' ? 'ok' : 'late'}">{l.status === 'enviado' ? t('Enviado') : t('Error')}</span>
				<span class="tx"><b>{t(KIND[/** @type {keyof typeof KIND} */ (l.kind)])}{#if l.person} · <button type="button" class="link" onclick={() => openFicha(/** @type {any} */ (l.person).id)}>{/** @type {any} */ (l.person).first_name} {/** @type {any} */ (l.person).last_name}</button>{/if}</b>
					<small>{hora.format(new Date(l.created_at))} · {l.to_email}{l.status === 'error' && l.detail ? ` · ${l.detail}` : ''}</small></span>
			</div>
		{:else}<p class="empty-note">{t('Todavía no salió ningún email automático.')}</p>{/each}
	</div>
</section>

<style>
	.rc { padding: 20px 16px 96px; display: grid; gap: 16px; max-width: 1100px; margin: 0 auto; }
	.rc > *, .rc-cols > *, .box > * { min-width: 0; }
	.rc h1 { font-size: 46px; line-height: 1; }
	.rc-cols { display: grid; gap: 16px; align-items: start; }
	.box { display: grid; gap: 10px; align-content: start; }
	.falta { border-color: var(--line-2); }
	.falta ol { padding-left: 20px; font-size: 14px; line-height: 1.7; }
	.falta code { font-size: 13px; background: rgba(240, 240, 232, .08); padding: 2px 6px; border-radius: 6px; }
	.rc-para { display: flex; align-items: center; gap: 10px; padding: 0 0 10px 32px; font-size: 13px; color: var(--muted, #8aa0ad); }
	.rc-para .field { flex: 1; min-width: 0; }
	.rc-grupo { display: grid; gap: 4px; padding: 12px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
	.rc-grupo b { font-size: 14px; }
	.rc-grupo small { color: var(--muted); font-size: 12.5px; }
	.rc-fechas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 6px; }
	.rc-fechas label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); min-width: 0; }
	.rc-fechas .field { min-width: 0; width: 100%; font-size: 16px; }
	.rc-sw { display: flex; gap: 12px; align-items: flex-start; padding: 10px 0; cursor: pointer; }
	.rc-sw input { width: 20px; height: 20px; accent-color: var(--gold); margin-top: 2px; flex: none; }
	.rc-sw span { display: grid; gap: 2px; }
	.rc-sw b { font-size: 14px; }
	.rc-sw small { color: var(--muted); font-size: 12.5px; }
	.reglas { padding-left: 18px; font-size: 13px; color: var(--muted); display: grid; gap: 2px; }
	.fila { display: flex; flex-wrap: wrap; gap: 8px; }
	.fila-p { display: flex; gap: 10px; align-items: center; justify-content: space-between; text-align: left; padding: 10px 0; border-bottom: 1px solid var(--line); width: 100%; min-height: 48px; }
	.fila-p span:first-child { display: grid; min-width: 0; }
	.fila-p small { color: var(--muted); font-size: 12px; }
	.log { display: flex; gap: 10px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
	.log .tx { display: grid; min-width: 0; font-size: 13.5px; }
	.log small { color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
	.link { color: var(--gold-2); text-decoration: underline; font-weight: 700; }
	.aviso { padding: 10px 14px; border-radius: 12px; border: 1px solid var(--line); background: rgba(189, 149, 85, .1); font-size: 14px; }
	.aviso.mal { border-color: rgba(240, 122, 107, .4); background: rgba(240, 122, 107, .08); }
	@media (min-width: 900px) { .rc { padding: 28px 32px; } .rc-cols { grid-template-columns: 1fr 1fr; } }
</style>
