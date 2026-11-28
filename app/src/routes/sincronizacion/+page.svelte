<script>
	import { enhance } from '$app/forms';
	import { openFicha } from '#lib/ui.svelte.js';
	import { ST } from '#lib/catalog.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	let ocupado = $state('');
	/** @param {string} clave */
	const enviar = (clave) => /** @type {import('./$types').SubmitFunction} */ (() => {
		ocupado = clave;
		return async ({ update }) => { await update({ reset: false }); ocupado = ''; };
	});

	const nombre = (/** @type {any} */ p) => (p ? `${p.first_name} ${p.last_name}`.trim() : '—');
	const fecha = (/** @type {string} */ iso) => new Date(iso).toLocaleString(loc() === 'es' ? 'es-UY' : loc(), { timeZone: 'America/Montevideo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	const ORIGEN = { boton: 'Con el botón', semanal: 'Automática (lunes)', accion: 'Una elección' };
	const ultima = $derived(data.runs.find((r) => r.origin !== 'accion'));
	const filas = $derived(data.pending.filter((x) => x.kind === 'nueva' || x.kind === 'dudosa'));
	const faltan = $derived(data.pending.filter((x) => x.kind === 'falta'));
	const espera = $derived(data.pending.filter((x) => x.kind === 'espera'));
	const sacar = $derived(data.pending.filter((x) => x.kind === 'sacar'));
	const quitadas = $derived(data.pending.filter((x) => x.kind === 'quitada'));
	const etapa = (/** @type {string | null | undefined} */ s) => (s ? t(ST[s]?.name ?? s) : t('sin etapa'));
	const avisos = $derived([...data.pending.filter((x) => x.kind === 'aviso'), ...data.notionPending.filter((x) => x.kind === 'aviso').map((x) => ({ ...x, id: `n${x.id}` }))]);
	const nDudosas = $derived(data.notionPending.filter((x) => x.kind === 'dudosa' || x.kind === 'vieja'));
	const nStatus = $derived(data.notionPending.filter((x) => x.kind === 'status'));
</script>

<svelte:head><title>{t('Sincronización')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv sy">
		<div class="pv-head">
			<div>
				<div class="eyebrow">{t('Gestión')}</div>
				<h1 class="bebas">{t('Sincronización')}</h1>
				<p class="p-sub">{t('La app, el Pipeline Dashboard (Google Sheet, pestaña Latam) y Notion se mantienen al día. El Sheet manda en etapa, país, ciudad, email e iglesia; Notion, en los datos extra. Corre sola los lunes a las 6:00 y cuando presionas el botón.')}</p>
			</div>
			<form class="pv-tools" method="POST" action="?/sincronizar" use:enhance={enviar('todo')}>
				<button class="btn" disabled={!data.robot || !!ocupado}>{ocupado === 'todo' ? t('Sincronizando…') : t('Sincronizar ahora')}</button>
			</form>
		</div>

		{#if form?.error}<p class="aviso mal" role="alert">{form.error}</p>{/if}
		{#if form?.ok}<p class="aviso bien" role="status">{form.ok}</p>{/if}

		{#if !data.robot}
			<div class="caja">
				<h2>{t('Falta conectar el Sheet')}</h2>
				<p>{t('La app todavía no tiene la llave de la cuenta de servicio (el usuario robot de Google de Acts 29). Cuando esté cargada en Cloudflare como')} <code>GOOGLE_SERVICE_ACCOUNT_KEY</code>{t(', este botón se activa.')}</p>
			</div>
		{:else}
			<p class="p-sub">{t('El Sheet tiene que estar compartido como')} <b>{t('editor')}</b> {t('con')} <code>{data.robot}</code>.</p>
		{/if}

		<div class="estado">
			<div><span class="eyebrow">{t('Última sincronización')}</span>
				{#if ultima}
					<b class:mal={!ultima.ok}>{fecha(ultima.created_at)} · {ultima.ok ? t('bien') : t('falló')}</b>
					<small>{t(ORIGEN[/** @type {keyof typeof ORIGEN} */ (ultima.origin)])}{#if ultima.error} — {ultima.error}{/if}</small>
				{:else}<b>{t('Nunca')}</b>{/if}
			</div>
			<div><span class="eyebrow">{t('Unidas a su fila del Sheet')}</span><b>{data.vinculadas}</b></div>
			<div><span class="eyebrow">{t('Unidas a su ficha de Notion')}</span><b>{data.notion ? data.vinculadasNotion : t('sin conectar')}</b></div>
			<div><span class="eyebrow">{t('Para elegir')}</span><b>{data.conflicts.length}</b></div>
		</div>

		<h2 class="tit">{t('Conflictos')} <span>{data.conflicts.length}</span></h2>
		<p class="p-sub">{t('Los dos lados dicen cosas distintas y la app no pisa nada sola. Elige cuál queda: el otro lado se actualiza.')}</p>
		{#each data.conflicts as k (k.id)}
			<article class="caja conf">
				<div class="cab">
					<button type="button" class="link" onclick={() => k.person && openFicha(k.person.id)}>{nombre(k.person)}</button>
					<span class="chip">{k.source === 'notion' ? 'Notion' : 'Sheet'} · {t(k.campo)}</span>
				</div>
				{#if k.reason}<p class="p-sub">{k.reason}</p>{/if}
				<form method="POST" action="?/resolver" use:enhance={enviar(`k${k.id}`)}>
					<input type="hidden" name="id" value={k.id} />
					<input type="hidden" name="source" value={k.source} />
					<div class="dos">
						<div class="lado"><span class="eyebrow">{t('En la app')}</span><b>{t(k.app)}</b>
							<button class="btn alt" name="eleccion" value="app" disabled={!!ocupado}>{t('Quedarme con este')}</button></div>
						<div class="lado"><span class="eyebrow">{k.source === 'notion' ? t('En Notion') : t('En el Sheet')}</span><b>{t(k.sheet)}</b>
							<button class="btn alt" name="eleccion" value="sheet" disabled={!!ocupado}>{t('Quedarme con este')}</button></div>
					</div>
					<button class="link chico" name="eleccion" value="dismissed" disabled={!!ocupado}>{t('Dejar cada lado como está')}</button>
				</form>
			</article>
		{:else}<p class="vacio">{t('No hay conflictos.')}</p>{/each}

		<h2 class="tit">{t('Filas del Sheet sin ficha en la app')} <span>{filas.length}</span></h2>
		{#each filas as x (x.id)}
			<article class="caja fila">
				<div>
					<b>{x.data.nombre}</b>
					<small>{[x.data.email, [x.data.ciudad, x.data.pais && t(x.data.pais)].filter(Boolean).join(', '), x.etapa && t(x.etapa)].filter(Boolean).join(' · ')} · {t('fila {n}', { n: x.data.fila })}</small>
					{#if x.kind === 'dudosa' && x.candidate}<p class="p-sub">{t('¿Es')} <button type="button" class="link" onclick={() => openFicha(x.candidate.id)}>{nombre(x.candidate)}</button> ({x.candidate.city}, {t(x.candidate.country)})? {t('El nombre se parece.')}</p>{/if}
				</div>
				<form method="POST" action="?/pendiente" use:enhance={enviar(`p${x.id}`)}>
					<input type="hidden" name="id" value={x.id} />
					{#if x.kind === 'dudosa'}<button class="btn" name="accion" value="vincular" disabled={!!ocupado}>{t('Es la misma persona')}</button>{/if}
					<button class="btn {x.kind === 'dudosa' ? 'alt' : ''}" name="accion" value="crear" disabled={!!ocupado}>{t('Crear en la app')}</button>
					<button class="link chico" name="accion" value="ignorar" disabled={!!ocupado}>{t('No sincronizar')}</button>
				</form>
			</article>
		{:else}<p class="vacio">{t('Todas las filas del Sheet tienen su ficha.')}</p>{/each}

		{#if quitadas.length}
			<h2 class="tit">{t('Quitadas del Sheet por otra persona')} <span>{quitadas.length}</span></h2>
			<p class="p-sub">{t('Alguien borró su fila en el Sheet. La app lo respetó: salieron del pipeline y están en el Archivo. Confirma por qué salieron.')}</p>
			{#each quitadas as x (x.id)}
				<article class="caja fila">
					<div>
						<button type="button" class="link" onclick={() => x.person && openFicha(x.person.id)}><b>{nombre(x.person)}</b></button>
						<small>{x.person?.city}, {t(x.person?.country ?? '')}{x.data.etapa ? ' · ' + t('estaba en {etapa}', { etapa: etapa(x.data.etapa) }) : ''}{x.data.fila ? ' · ' + t('fila {n}', { n: x.data.fila }) : ''}</small>
					</div>
					<form method="POST" action="?/pendiente" use:enhance={enviar(`p${x.id}`)}>
						<input type="hidden" name="id" value={x.id} />
						<button class="btn alt" name="accion" value="m_abandono" disabled={!!ocupado}>{t('Abandonó')}</button>
						<button class="btn alt" name="accion" value="m_transicion" disabled={!!ocupado}>{t('Transición / ex pastor')}</button>
						<button class="btn alt" name="accion" value="m_establecida" disabled={!!ocupado}>{t('Pasó a iglesia establecida')}</button>
						<button class="btn alt" name="accion" value="m_pausa" disabled={!!ocupado}>{t('En pausa')}</button>
						<button class="btn alt" name="accion" value="m_no_recomendado" disabled={!!ocupado}>{t('No recomendado')}</button>
						<button class="link chico" name="accion" value="m_error" disabled={!!ocupado}>{t('Fue un error: vuelve al pipeline y al Sheet')}</button>
					</form>
				</article>
			{/each}
		{/if}

		<h2 class="tit">{t('Para sacar del Sheet')} <span>{sacar.length}</span></h2>
		<p class="p-sub">{t('Están en el Sheet pero ya no les corresponde: son ancianos de su iglesia o salieron del pipeline.')}</p>
		{#each sacar as x (x.id)}
			<article class="caja fila">
				<div>
					<button type="button" class="link" onclick={() => x.person && openFicha(x.person.id)}><b>{nombre(x.person)}</b></button>
					<small>{x.data.motivo} {t('Fila {n}.', { n: x.data.fila })}</small>
				</div>
				<form method="POST" action="?/pendiente" use:enhance={enviar(`p${x.id}`)}>
					<input type="hidden" name="id" value={x.id} />
					<button class="btn" name="accion" value="quitar" disabled={!!ocupado}
						onclick={(e) => { if (!confirm(t('¿Borrar la fila {n} ({name}) del Pipeline Dashboard? En la app la ficha queda.', { n: x.data.fila, name: nombre(x.person) }))) e.preventDefault(); }}>{t('Quitar del Sheet')}</button>
					{#if x.data.accion === 'volver'}<button class="btn alt" name="accion" value="volver" disabled={!!ocupado}>{t('Volvió al pipeline')}</button>{/if}
					{#if x.data.accion === 'si'}<button class="btn alt" name="accion" value="si" disabled={!!ocupado}>{t('Sí va al Dashboard')}</button>{/if}
					<button class="link chico" name="accion" value="ignorar" disabled={!!ocupado}>{t('No sincronizar esta fila')}</button>
				</form>
			</article>
		{:else}<p class="vacio">{t('Nadie para sacar.')}</p>{/each}

		<h2 class="tit">{t('Van al Dashboard pero no están en el Sheet')} <span>{faltan.length}</span></h2>
		{#each faltan as x (x.id)}
			<article class="caja fila">
				<div>
					<button type="button" class="link" onclick={() => x.person && openFicha(x.person.id)}><b>{nombre(x.person)}</b></button>
					<small>{x.person?.city}, {t(x.person?.country ?? '')} · {etapa(x.person?.stage)}</small>
				</div>
				<form method="POST" action="?/pendiente" use:enhance={enviar(`p${x.id}`)}>
					<input type="hidden" name="id" value={x.id} />
					<button class="btn" name="accion" value="agregar" disabled={!!ocupado}>{t('Agregar al Sheet')}</button>
					<button class="btn alt" name="accion" value="todavia" disabled={!!ocupado}>{t('Todavía no')}</button>
					<button class="btn alt" name="accion" value="anciano" disabled={!!ocupado}>{t('Es anciano de su iglesia')}</button>
				</form>
			</article>
		{:else}<p class="vacio">{t('Todos los que van al Dashboard están en el Sheet.')}</p>{/each}

		<h2 class="tit">{t('Esperando para el Sheet')} <span>{espera.length}</span></h2>
		<p class="p-sub">{t('En el pipeline, pero marcados «todavía no» (por ejemplo, faltan datos o el formulario inicial). Pásalos cuando estén listos.')}</p>
		{#each espera as x (x.id)}
			<article class="caja fila">
				<div>
					<button type="button" class="link" onclick={() => x.person && openFicha(x.person.id)}><b>{nombre(x.person)}</b></button>
					<small>{x.person?.city}, {t(x.person?.country ?? '')} · {etapa(x.person?.stage)}</small>
				</div>
				<form method="POST" action="?/pendiente" use:enhance={enviar(`p${x.id}`)}>
					<input type="hidden" name="id" value={x.id} />
					<button class="btn" name="accion" value="agregar" disabled={!!ocupado}>{t('Agregar al Sheet')}</button>
					<button class="btn alt" name="accion" value="anciano" disabled={!!ocupado}>{t('Es anciano de su iglesia')}</button>
				</form>
			</article>
		{:else}<p class="vacio">{t('Nadie esperando.')}</p>{/each}

		{#if data.notion}
			{#if nStatus.length}
				<h2 class="tit">{t('Notion: cambios de Status')} <span>{nStatus.length}</span></h2>
				<p class="p-sub">{t('Alguien cambió a mano el Status en Notion. ¿Se registra en la app?')}</p>
				{#each nStatus as x (x.id)}
					<article class="caja fila">
						<div>
							<button type="button" class="link" onclick={() => x.person && openFicha(x.person.id)}><b>{nombre(x.person)}</b></button>
							<small>{t('En Notion pasó de «{antes}» a', { antes: x.data.antes || '—' })} <b>«{x.data.status}»</b>. {t('En la app corresponde «{app}».', { app: x.data.app })}</small>
						</div>
						<form method="POST" action="?/notion" use:enhance={enviar(`n${x.id}`)}>
							<input type="hidden" name="id" value={x.id} />
							{#if x.data.status === 'Transición'}<button class="btn" name="accion" value="s_transicion" disabled={!!ocupado}>{t('Registrar salida: transición')}</button>
							{:else if x.data.status === 'Ancianos'}<button class="btn" name="accion" value="anciano" disabled={!!ocupado}>{t('Es anciano de su iglesia')}</button>
							{:else}
								<button class="btn" name="accion" value="s_abandono" disabled={!!ocupado}>{t('Abandonó')}</button>
								<button class="btn alt" name="accion" value="s_pausa" disabled={!!ocupado}>{t('En pausa')}</button>
								<button class="btn alt" name="accion" value="s_no_recomendado" disabled={!!ocupado}>{t('No recomendado')}</button>
							{/if}
							<button class="link chico" name="accion" value="mantener" disabled={!!ocupado}>{t('No, dejar como en la app')}</button>
						</form>
					</article>
				{/each}
			{/if}

			{#if nDudosas.length}
				<h2 class="tit">{t('Notion: fichas para revisar')} <span>{nDudosas.length}</span></h2>
				<p class="p-sub">{t('Fichas de Notion que no se crearon solas: o se parecen a alguien de la app, o son de antes de la importación (que las dejó afuera a propósito).')}</p>
				{#each nDudosas as x (x.id)}
					<article class="caja fila">
						<div>
							<b>{x.data.nombre}</b>
							<small>{[x.data.email, [x.data.ciudad, x.data.pais && t(x.data.pais)].filter(Boolean).join(', '), x.data.status].filter(Boolean).join(' · ')}{x.data.creada ? ' · ' + t('creada el {fecha}', { fecha: x.data.creada }) : ''}</small>
							{#if x.kind === 'dudosa' && x.candidate}<p class="p-sub">{t('¿Es')} <button type="button" class="link" onclick={() => openFicha(x.candidate.id)}>{nombre(x.candidate)}</button> ({x.candidate.city}, {t(x.candidate.country)})? {t('El nombre se parece.')}</p>{/if}
						</div>
						<form method="POST" action="?/notion" use:enhance={enviar(`n${x.id}`)}>
							<input type="hidden" name="id" value={x.id} />
							{#if x.kind === 'dudosa'}<button class="btn" name="accion" value="vincular" disabled={!!ocupado}>{t('Es la misma persona')}</button>{/if}
							<button class="btn {x.kind === 'dudosa' ? 'alt' : ''}" name="accion" value="crear" disabled={!!ocupado}>{t('Crear en la app')}</button>
							<button class="link chico" name="accion" value="ignorar" disabled={!!ocupado}>{t('Dejar afuera')}</button>
						</form>
					</article>
				{/each}
			{/if}
		{:else}
			<div class="caja">
				<h2>{t('Falta conectar Notion')}</h2>
				<p>{t('Cuando la clave de la conexión de Notion esté cargada en Cloudflare como')} <code>NOTION_TOKEN</code>{t(', este mismo botón sincroniza también la base «Partners, Candidates & Aplicants».')}</p>
			</div>
		{/if}

		{#if avisos.length}
			<h2 class="tit">{t('Avisos')} <span>{avisos.length}</span></h2>
			<p class="p-sub">{t('Se corrigen en el Sheet o en la ficha; desaparecen solos en la próxima sincronización.')}</p>
			<ul class="avisos">
				{#each avisos as x (x.id)}<li>{#if x.person}<b>{nombre(x.person)}:</b> {/if}{#if x.data.nombre && !x.person}<b>{x.data.nombre}:</b> {/if}{x.data.texto}</li>{/each}
			</ul>
		{/if}

		{#if data.runs.length}
			<h2 class="tit">{t('Últimos movimientos')}</h2>
			<ul class="avisos">
				{#each data.runs as r (r.id)}
					<li><b class:mal={!r.ok}>{fecha(r.created_at)}</b> · {t(ORIGEN[/** @type {keyof typeof ORIGEN} */ (r.origin)])} ·
						{#if !r.ok}{t('falló: {e}', { e: r.error })}{:else if r.origin === 'accion'}{r.summary?.accion ?? r.summary?.eleccion ?? t('Listo')}{:else}{t('{a} cambios en la app, {b} en el Sheet, {c} conflictos', { a: r.summary?.actualizadas ?? 0, b: r.summary?.celdas_escritas ?? 0, c: r.summary?.conflictos ?? 0 })}{/if}</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>

<style>
	.sy { max-width: 920px; }
	.sy h1 + .p-sub { max-width: 60ch; }
	.tit { font-size: 15px; font-weight: 700; margin: 28px 0 4px; display: flex; gap: 8px; align-items: center; }
	.tit span { font-size: 12px; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 1px 8px; }
	.caja { border: 1px solid var(--line); border-radius: 14px; padding: 14px; margin-top: 10px; background: linear-gradient(160deg, rgba(240, 240, 232, .05), rgba(240, 240, 232, .015)); }
	.caja h2 { font-size: 15px; margin-bottom: 6px; }
	.caja p { font-size: 13.5px; line-height: 1.5; }
	.estado { display: grid; grid-template-columns: 1fr; gap: 10px; margin-top: 16px; }
	.estado > div { display: flex; flex-direction: column; gap: 3px; border: 1px solid var(--line); border-radius: 12px; padding: 12px; }
	.estado b { font-size: 16px; }
	.estado small { font-size: 12px; color: var(--muted); }
	.conf .cab { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
	.dos { display: grid; grid-template-columns: 1fr; gap: 8px; margin: 10px 0 6px; }
	.lado { display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 10px; background: rgba(0, 26, 41, .45); }
	.lado b { font-size: 15px; overflow-wrap: anywhere; }
	.fila { display: flex; flex-direction: column; gap: 10px; }
	.fila small { display: block; color: var(--muted); font-size: 12.5px; margin-top: 2px; overflow-wrap: anywhere; }
	.fila form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
	.btn.alt { background: transparent; color: var(--gold-2); border: 1px solid var(--line-2); }
	.btn:disabled { opacity: .5; cursor: default; }
	.link { color: var(--gold-2); text-decoration: underline; text-underline-offset: 3px; font: inherit; text-align: left; }
	.link.chico { font-size: 12.5px; color: var(--muted); min-height: 44px; }
	.vacio { font-size: 13px; color: var(--dim); margin-top: 8px; }
	.aviso { margin-top: 12px; padding: 10px 14px; border-radius: 10px; font-size: 13.5px; }
	.aviso.bien { background: rgba(115, 201, 160, .12); color: var(--ok); }
	.aviso.mal { background: rgba(240, 122, 107, .12); color: var(--danger); }
	b.mal { color: var(--danger); }
	.avisos { margin-top: 8px; padding-left: 18px; font-size: 13px; line-height: 1.6; color: var(--muted); }
	.avisos b { color: var(--ink); }
	code { font-size: 12px; overflow-wrap: anywhere; }
	@media (min-width: 720px) {
		.estado { grid-template-columns: 2fr 1fr 1fr 1fr; }
		.dos { grid-template-columns: 1fr 1fr; }
		.fila { flex-direction: row; justify-content: space-between; align-items: center; }
	}
</style>
