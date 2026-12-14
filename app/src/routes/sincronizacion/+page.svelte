<script>
	import { enhance } from '$app/forms';
	import { openFicha } from '#lib/ui.svelte.js';
	import { ST } from '#lib/catalog.js';
	import { t, loc } from '#lib/i18n.svelte.js';
	import { copiarTexto } from '#lib/copiar.js';
	let copiada = $state(false);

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
	const ORIGEN = { boton: 'Con el botón', semanal: 'Automática (lunes)', accion: 'Una elección', auto: 'Sola, por un cambio', hora: 'Sola (cada hora)' };
	const hace = (/** @type {string | null | undefined} */ iso) => {
		if (!iso) return t('nunca');
		const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
		if (min < 1) return t('hace segundos');
		if (min < 60) return t('hace {n} min', { n: min });
		return fecha(iso);
	};
	// estado general del envío automático, en una frase
	const conError = $derived(data.auto.destinos.filter((d) => d.error));
	const estadoAuto = $derived(data.auto.corriendo ? 'corriendo' : conError.length ? 'error' : data.auto.enCola ? 'espera' : 'aldia');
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
				<p class="p-sub">{t('La app, el Pipeline Dashboard (Google Sheet, pestaña Latam) y Notion se mantienen al día solos: cada cambio en la app llega en segundos, y lo que alguien edita a mano en el Sheet o en Notion llega en uno o dos minutos. El Sheet manda en etapa, país, ciudad, email e iglesia; Notion, en los datos extra.')}</p>
			</div>
			<form class="pv-tools sync-tools" method="POST" action="?/sincronizar" use:enhance={enviar('todo')}>
				<button class="btn sync-btn" class:girando={ocupado === 'todo'} disabled={!data.robot || !!ocupado}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /></svg>
					<span>{ocupado === 'todo' ? t('Sincronizando…') : t('Sincronizar ahora')}</span>
				</button>
				<small class="respaldo">{t('Respaldo: normalmente no hace falta.')}</small>
			</form>
		</div>

		<div class="caja avisos-ya">
			<h2>{t('Avisos al instante')}</h2>
			<p>{t('Cuando alguien edita el Sheet o una ficha en Notion, el propio servicio le avisa a la app y la sincronización arranca sola, en uno o dos minutos. La vuelta de cada hora queda de respaldo.')}</p>
			{#if data.claveNotion}
				<p class="nota">{t('Notion: si la suscripción todavía dice «You must verify your endpoint», copia esta clave y pégala en Notion › Developer connections › Pipeline A29 › Webhooks › Verify. Es una sola vez.')}</p>
				<button type="button" class="btn ghost" onclick={async () => { await copiarTexto(/** @type {string} */ (data.claveNotion)); copiada = true; setTimeout(() => (copiada = false), 2500); }}>{copiada ? t('Copiada') : t('Copiar clave de verificación de Notion')}</button>
			{/if}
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

		<div class="caja auto" role="status">
			<p class="frase {estadoAuto}">
				<span class="punto" aria-hidden="true"></span>
				{#if estadoAuto === 'corriendo'}{t('Sincronizando ahora…')}
				{:else if estadoAuto === 'error'}{t('Hubo un error. La app lo reintenta sola, cada vez esperando un poco más.')}
				{:else if estadoAuto === 'espera'}{t('{n} cambios esperando para salir (desde {cuando}).', { n: data.auto.enCola, cuando: hace(data.auto.esperandoDesde) })}
				{:else}{t('Todo al día.')}{/if}
			</p>
			<ul class="destinos">
				{#each data.auto.destinos as d (d.id)}
					<li>
						<b>{t(d.nombre)}</b>
						<span>{t('Última sincronización bien: {cuando}', { cuando: hace(d.ok_at) })}</span>
						{#if d.error}<span class="mal">{t('Último error ({cuando}): {e}', { cuando: hace(d.intento_at), e: d.error })}</span>{/if}
					</li>
				{/each}
			</ul>
		</div>

		<div class="estado">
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
		<p class="p-sub">{t('Están en el Sheet pero ya no les corresponde: son ancianos de su iglesia o salieron del pipeline. Normalmente su fila se quita sola; quedan acá si eran más de 5 de golpe (por las dudas) o si el Sheet no dejó borrarlas.')}</p>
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
		<p class="p-sub">{t('Normalmente se agregan solos al final del Sheet. Quedan acá si ya hay una fila con su nombre o email, o si eran más de 10 a la vez (el resto sale en la próxima).')}</p>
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
				<p>{t('Cuando la clave de la conexión de Notion esté cargada en Cloudflare como')} <code>NOTION_TOKEN</code>{t(', la app sincroniza también la base «Partners, Candidates & Aplicants».')}</p>
			</div>
		{/if}

		{#if avisos.length}
			<h2 class="tit">{t('Avisos')} <span>{avisos.length}</span></h2>
			<p class="p-sub">{t('Se corrigen en el Sheet o en la ficha; desaparecen solos en la próxima sincronización.')}</p>
			<ul class="avisos">
				{#each avisos as x (x.id)}<li>{#if x.person}<b>{nombre(x.person)}:</b> {/if}{#if x.data.nombre && !x.person}<b>{x.data.nombre}:</b> {/if}{x.data.texto}</li>{/each}
			</ul>
		{/if}

		<h2 class="tit">{t('Copias de seguridad')}</h2>
		<div class="caja respaldos">
			<p>{t('Cada día a las 3:30 (hora de Uruguay) la app guarda una copia de toda la base en una carpeta privada del Drive de Acts 29. Quedan las últimas 30 y, de antes, una por mes.')}</p>
			{#if !data.respaldo.carpeta}
				<p class="nota">{t('Falta la carpeta: crea una carpeta privada en la unidad compartida, compártela como editor con la cuenta de servicio y carga su ID en Cloudflare como')} <code>DRIVE_RESPALDOS_ID</code>.</p>
			{:else}
				<p class="frase {data.respaldo.ultimas[0] && !data.respaldo.ultimas[0].ok ? 'error' : 'aldia'}">
					<span class="punto" aria-hidden="true"></span>
					{#if data.respaldo.ultimaBien}{t('Última copia bien: {cuando}', { cuando: hace(data.respaldo.ultimaBien.created_at) })}{:else}{t('Todavía no hay copias.')}{/if}
				</p>
				{#if data.respaldo.ultimas[0] && !data.respaldo.ultimas[0].ok}<p class="mal">{t('Último error ({cuando}): {e}', { cuando: hace(data.respaldo.ultimas[0].created_at), e: data.respaldo.ultimas[0].error })}</p>{/if}
				{#if data.respaldo.ultimas.length}
					<ul class="avisos">
						{#each data.respaldo.ultimas as c (c.id)}
							<li><b class:mal={!c.ok}>{fecha(c.created_at)}</b> · {c.origen === 'boton' ? t('Con el botón') : t('Automática')} ·
								{#if c.ok}{t('{t} tablas, {f} filas, {kb} KB', { t: c.tablas ?? 0, f: c.filas ?? 0, kb: Math.max(1, Math.round((c.bytes ?? 0) / 1024)) })}{#if c.aviso} · {c.aviso}{/if}{:else}{t('falló')}{/if}</li>
						{/each}
					</ul>
				{/if}
				<div class="acciones">
					<form method="POST" action="?/respaldar" use:enhance={enviar('respaldo')}>
						<button class="btn alt" disabled={!!ocupado}>{ocupado === 'respaldo' ? t('Guardando copia…') : t('Hacer una copia ahora')}</button>
					</form>
					<a class="link" href={data.respaldo.carpeta} target="_blank" rel="noopener">{t('Abrir la carpeta en el Drive')}</a>
				</div>
			{/if}
		</div>

		{#if data.runs.length}
			<h2 class="tit">{t('Últimos movimientos')}</h2>
			<ul class="avisos">
				{#each data.runs as r (r.id)}
					<li><b class:mal={!r.ok}>{fecha(r.created_at)}</b> · {t(ORIGEN[/** @type {keyof typeof ORIGEN} */ (r.origin)])} ·
						{#if !r.ok}{t('falló: {e}', { e: r.error })}{:else if r.origin === 'accion'}{r.summary?.accion ?? r.summary?.eleccion ?? t('Listo')}{:else if r.summary?.fuente === 'notion'}{t('Notion: {a} cambios en la app, {b} páginas actualizadas, {c} creadas', { a: r.summary?.actualizadas ?? 0, b: r.summary?.paginas_escritas ?? 0, c: r.summary?.paginas_creadas ?? 0 })}{:else}{t('{a} cambios en la app, {b} en el Sheet, {c} conflictos', { a: r.summary?.actualizadas ?? 0, b: r.summary?.celdas_escritas ?? 0, c: r.summary?.conflictos ?? 0 })}{#if r.summary?.agregadas || r.summary?.sacadas}{t(', {a} filas agregadas y {b} quitadas', { a: r.summary?.agregadas ?? 0, b: r.summary?.sacadas ?? 0 })}{/if}{/if}</li>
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
	/* botón de respaldo: píldora con ícono, centrada en el celular */
	.sync-tools { flex-direction: column; align-items: center; gap: 6px; }
	.sync-tools .sync-btn {
		flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 9px;
		min-height: 44px; padding: 10px 22px; border-radius: 999px; white-space: nowrap;
		background: rgba(226, 193, 133, .08); color: var(--gold-2); border: 1px solid rgba(226, 193, 133, .45);
		font-size: 13.5px; letter-spacing: .01em;
		transition: background .2s, border-color .2s, transform .2s;
	}
	.sync-tools .sync-btn:hover:not(:disabled) { background: rgba(226, 193, 133, .16); border-color: var(--gold-2); transform: translateY(-1px); }
	.sync-tools .sync-btn:focus-visible { outline: 2px solid var(--gold-2); outline-offset: 3px; }
	.sync-btn svg { width: 17px; height: 17px; flex: none; }
	@media (prefers-reduced-motion: no-preference) { .sync-btn.girando svg { animation: girar 1s linear infinite; } }
	@keyframes girar { to { transform: rotate(360deg); } }
	.respaldo { font-size: 12px; color: var(--muted); text-align: center; }
	@media (max-width: 900px) { .sync-tools .sync-btn { min-width: 230px; } }
	.auto { margin-top: 16px; }
	.frase { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600; }
	.punto { width: 10px; height: 10px; border-radius: 50%; flex: none; background: var(--ok); }
	.frase.espera .punto, .frase.corriendo .punto { background: var(--gold-2); }
	.frase.error { color: var(--danger); }
	.frase.error .punto { background: var(--danger); }
	@media (prefers-reduced-motion: no-preference) { .frase.corriendo .punto { animation: latido 1.2s ease-in-out infinite; } }
	@keyframes latido { 50% { opacity: .3; } }
	.destinos { list-style: none; margin-top: 10px; display: grid; gap: 8px; }
	.destinos li { display: flex; flex-direction: column; gap: 2px; font-size: 13px; color: var(--muted); }
	.destinos b { color: var(--ink); font-size: 13.5px; }
	.destinos .mal { color: var(--danger); overflow-wrap: anywhere; }
	.estado { display: grid; grid-template-columns: 1fr; gap: 10px; margin-top: 16px; }
	.estado > div { display: flex; flex-direction: column; gap: 3px; border: 1px solid var(--line); border-radius: 12px; padding: 12px; }
	.estado b { font-size: 16px; }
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
	.respaldos { display: flex; flex-direction: column; gap: 8px; }
	.respaldos .mal { color: var(--danger); font-size: 13px; overflow-wrap: anywhere; }
	.respaldos .acciones { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
	.respaldos .acciones .link { min-height: 44px; display: inline-flex; align-items: center; font-size: 13.5px; }
	.aviso { margin-top: 12px; padding: 10px 14px; border-radius: 10px; font-size: 13.5px; }
	.aviso.bien { background: rgba(115, 201, 160, .12); color: var(--ok); }
	.aviso.mal { background: rgba(240, 122, 107, .12); color: var(--danger); }
	b.mal { color: var(--danger); }
	.avisos { margin-top: 8px; padding-left: 18px; font-size: 13px; line-height: 1.6; color: var(--muted); }
	.avisos b { color: var(--ink); }
	code { font-size: 12px; overflow-wrap: anywhere; }
	@media (min-width: 720px) {
		.estado { grid-template-columns: repeat(3, 1fr); }
		.dos { grid-template-columns: 1fr 1fr; }
		.fila { flex-direction: row; justify-content: space-between; align-items: center; }
	}
</style>
