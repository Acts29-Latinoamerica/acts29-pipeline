<script>
	import { enhance } from '$app/forms';
	import { toast } from '#lib/ui.svelte.js';
	import { copiarTexto } from '#lib/copiar.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	const NIVEL = { lectura: 'Lectura', lectura_equipo: 'Lectura con «Solo equipo»', escritura: 'Lectura y escritura', gestion: 'Gestión: además cierra tareas' };
	const DESC = { lectura: 'Pipeline, evaluaciones, actividades y fotos aptas. No ve «Solo equipo».', lectura_equipo: 'Además ve «Solo equipo» (resúmenes, fortalezas, preguntas, red flags).', escritura: 'Además guarda resúmenes de IA en «Solo equipo» y notas en el historial.', gestion: 'Además cierra y carga próximas acciones, anota contactos, propone decisiones y agrega notas a «Confidencial» (sin poder leerlas).' };
	const hora = $derived(new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
	const nombreDe = (/** @type {number} */ id) => data.llaves.find((l) => l.id === id)?.nombre ?? '—';
	const simple = () => async (/** @type {any} */ { update, result }) => { await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else if (result.data?.ok) toast(result.data.ok); };
	const f = $derived(/** @type {any} */ (form));
	const mcpJson = $derived(f?.llave ? JSON.stringify({ mcpServers: { 'pipeline-a29': { type: 'http', url: `${data.origen}/api/mcp`, headers: { Authorization: `Bearer ${f.llave}` } } } }, null, 2) : '');
	/** @param {string} txt */
	async function copiar(txt) { toast((await copiarTexto(txt)) ? t('Copiado.') : t('El navegador no dejó copiar: toca el cuadro, que ya queda seleccionado, y cópialo con Ctrl+C.')); }
	/** selecciona todo el contenido al tocar el cuadro, para copiarlo a mano si hace falta @param {Event} e */
	const seleccionar = (e) => /** @type {HTMLInputElement | HTMLTextAreaElement} */ (e.currentTarget).select();
</script>

<svelte:head><title>{t('Bots')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv bt">
		<div class="eyebrow">{t('Gestión')}</div>
		<h1 class="bebas">{t('Bots y asistentes')}</h1>
		<p class="p-sub">{t('OpenBot, BrokBot y Claude se conectan a la app con su propia llave, por la API o por MCP. Cada llave tiene un nivel, se puede revocar en cualquier momento y todo lo que hace queda registrado. Conviene empezar con «Lectura» y subir de a poco.')}</p>

		{#if f?.error}<p class="bt-aviso mal" role="alert">{f.error}</p>{/if}
		{#if f?.llave}
			<div class="bt-caja bt-nueva" role="status">
				<h2>{t('Llave de {nombre}', { nombre: f.nombre })}</h2>
				<p>{t('Cópiala ahora:')} <b>{t('no se vuelve a mostrar')}</b>. {t('Guárdala en el gestor de contraseñas o en la configuración del bot, nunca en un documento compartido.')}</p>
				<div class="bt-llave"><input class="field" readonly value={f.llave} aria-label={t('Llave del bot')} onfocus={seleccionar} onclick={seleccionar} /><button type="button" class="btn" onclick={() => copiar(f.llave)}>{t('Copiar llave')}</button></div>
				<details><summary>{t('Para Claude Code (MCP)')}</summary><textarea class="field bt-conf" readonly rows="9" aria-label={t('Configuración para Claude Code')} onfocus={seleccionar} onclick={seleccionar}>{mcpJson}</textarea><button type="button" class="btn ghost" onclick={() => copiar(mcpJson)}>{t('Copiar configuración')}</button></details>
			</div>
		{/if}

		<form class="bt-caja bt-crear" method="POST" action="?/crear" use:enhance={() => async ({ update }) => { await update({ reset: true }); }}>
			<h2>{t('Nueva llave')}</h2>
			<label>{t('Nombre del bot')}<input class="field" name="nombre" maxlength="60" placeholder="OpenBot, BrokBot, Claude…" required /></label>
			<label>{t('Nivel')}<select class="field" name="nivel">{#each Object.entries(NIVEL) as [k, n] (k)}<option value={k}>{t(n)}</option>{/each}</select></label>
			<button class="btn">{t('Crear llave')}</button>
		</form>

		<div class="bt-caja"><h2>{t('Llaves')}</h2>
			{#each data.llaves as l (l.id)}
				<div class="bt-fila" class:off={!l.activa}>
					<div class="bt-tx"><b>{l.nombre}</b> <code>{l.pista}</code>
						<small>{l.activa ? (l.usada_at ? t('Usada por última vez el {fecha}', { fecha: hora.format(new Date(l.usada_at)) }) : t('Todavía no se usó')) : t('Revocada')} · {t(DESC[/** @type {keyof typeof DESC} */ (l.nivel)])}</small></div>
					<form method="POST" action="?/nivel" use:enhance={simple}><input type="hidden" name="id" value={l.id} />
						<select class="field" name="nivel" value={l.nivel} aria-label={t('Nivel de {nombre}', { nombre: l.nombre })} disabled={!l.activa} onchange={(e) => e.currentTarget.form?.requestSubmit()}>{#each Object.entries(NIVEL) as [k, n] (k)}<option value={k}>{t(n)}</option>{/each}</select></form>
					{#if l.nivel === 'escritura' || l.nivel === 'gestion'}
						<form method="POST" action="?/programar" use:enhance={simple}><input type="hidden" name="id" value={l.id} />
							<label class="bt-prog"><input type="checkbox" name="puede" checked={l.puede_programar} disabled={!l.activa} onchange={(e) => { if (e.currentTarget.checked && !confirm(t('¿Dejar que {nombre} programe y publique en las redes sin pasar por la app?', { nombre: l.nombre }))) { e.currentTarget.checked = false; return; } e.currentTarget.form?.requestSubmit(); }} />{t('Puede programar y publicar')}</label></form>
					{/if}
					<form method="POST" action="?/revocar" use:enhance={() => { if (l.activa && !confirm(t('¿Revocar la llave de {nombre}? Deja de funcionar al momento.', { nombre: l.nombre }))) return; return simple(); }}>
						<input type="hidden" name="id" value={l.id} /><input type="hidden" name="activa" value={String(!l.activa)} />
						<button class="btn ghost">{l.activa ? t('Revocar') : t('Reactivar')}</button></form>
				</div>
			{:else}<p class="g-note">{t('Todavía no hay llaves.')}</p>{/each}
		</div>

		<div class="bt-caja"><h2>{t('Cómo se conectan')}</h2>
			<ul class="bt-lista">
				<li><b>{t('MCP (Claude y asistentes):')}</b> <code>{data.origen}/api/mcp</code>, {t('con el encabezado')} <code>Authorization: Bearer a29_…</code>.</li>
				<li><b>{t('API (OpenBot, BrokBot):')}</b> <code>POST {data.origen}/api/v1/&lbrace;{t('herramienta')}&rbrace;</code> {t('con los argumentos en JSON y el mismo encabezado. La lista:')} <code>GET {data.origen}/api/v1/herramientas</code>.</li>
			</ul>
			<h3 class="bt-sub">{t('Herramientas')}</h3>
			{#each data.herramientas as h (h.name)}<p class="bt-h"><code>{h.name}</code> <span class="chip">{h.nivel === 'gestion' ? t('gestión') : h.nivel === 'escritura' ? t('escritura') : t('lectura')}</span>{#if h.permiso} <span class="chip">{t('con permiso')}</span>{/if} {h.description}</p>{/each}
		</div>

		<div class="bt-caja"><h2>{t('Registro')}</h2>
			{#each data.log as x (x.id)}
				<div class="bt-log"><span>{hora.format(new Date(x.created_at))}</span><b>{nombreDe(/** @type {number} */ (x.bot_id))}</b><code>{x.herramienta}</code><small>{x.detalle && x.detalle !== '{}' ? x.detalle : ''}</small></div>
			{:else}<p class="g-note">{t('Todavía no hubo llamadas.')}</p>{/each}
		</div>
	</div>
</section>

<style>
	.bt { max-width: 900px; padding-bottom: 80px; }
	.bt h1 { font-size: 50px; line-height: 1; margin: 6px 0 8px; }
	.bt-caja { border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; margin-top: 14px; background: rgba(0, 26, 41, .35); display: grid; gap: 10px; }
	.bt-caja h2 { font-size: 15px; }
	.bt-nueva { border-color: var(--gold); background: rgba(189, 149, 85, .1); }
	.bt-llave { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
	.bt-llave .field { flex: 1 1 280px; min-width: 0; font-family: ui-monospace, Consolas, monospace; font-size: 14px; }
	.bt-conf { display: block; width: 100%; font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; margin: 8px 0; resize: vertical; }
	.bt-nueva summary { cursor: pointer; font-weight: 700; color: var(--gold-2); min-height: 32px; }
	.bt-crear { grid-template-columns: 1fr; }
	.bt-crear label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.bt-crear .field { font-size: 16px; }
	.bt-fila { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 10px 0; border-top: 1px solid var(--line); }
	.bt-fila.off { opacity: .6; }
	.bt-prog { display: flex; gap: 8px; align-items: center; min-height: 44px; font-size: 13px; cursor: pointer; }
	.bt-prog input { width: 20px; height: 20px; accent-color: var(--gold); }
	.bt-tx { flex: 1 1 260px; display: grid; gap: 2px; font-size: 14px; }
	.bt-tx small { color: var(--muted); font-size: 12px; }
	.bt-tx code, .bt-lista code, .bt-h code, .bt-log code { font-size: 12px; color: var(--gold-2); overflow-wrap: anywhere; }
	.bt-lista { padding-left: 18px; font-size: 13.5px; line-height: 1.7; }
	.bt-sub { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin-top: 6px; }
	.bt-h { font-size: 13px; line-height: 1.5; }
	.bt-log { display: flex; gap: 10px; flex-wrap: wrap; align-items: baseline; font-size: 12.5px; padding: 6px 0; border-top: 1px solid var(--line); }
	.bt-log span { color: var(--muted); }
	.bt-log small { color: var(--muted); overflow-wrap: anywhere; }
	.bt-aviso { padding: 10px 14px; border-radius: 12px; border: 1px solid var(--line); margin-top: 10px; font-size: 14px; }
	.bt-aviso.mal { border-color: rgba(240, 122, 107, .4); background: rgba(240, 122, 107, .08); }
	@media (min-width: 640px) { .bt-crear { grid-template-columns: 1fr 1fr auto; align-items: end; } .bt-crear h2 { grid-column: 1 / -1; } }
</style>
