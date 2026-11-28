<script>
	import { enhance } from '$app/forms';
	import { COUNTRY_REGION, RG } from '#lib/catalog.js';
	import { TIPOS_ACT, TIPO_ACT, MESES } from '#lib/actividades.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	let ocupado = $state('');
	let editando = $state(/** @type {number | null} */ (null));
	/** @type {number[]} */ let elegidas = $state([]);
	let ver = $state(/** @type {'revisar'|'listo'|'importada'|'ignorada'} */ ('revisar'));
	const enviar = (/** @type {string} */ k) => () => { ocupado = k; return async (/** @type {any} */ { update, result }) => { await update({ reset: false }); ocupado = ''; if (result.type === 'success' && k === 'editar') editando = null; if (k === 'importar') elegidas = []; }; };
	const grupos = $derived({ revisar: data.items.filter((i) => i.status === 'revisar'), listo: data.items.filter((i) => i.status === 'listo'), importada: data.items.filter((i) => i.status === 'importada'), ignorada: data.items.filter((i) => i.status === 'ignorada') });
	const NOMBRE = { revisar: 'Para revisar', listo: 'Listas', importada: 'Importadas', ignorada: 'Ignoradas' };
	const lista = $derived(grupos[ver]);
	const mesTxt = (/** @type {string | null} */ f) => (f ? `${t(MESES[+f.slice(5, 7) - 1])} ${f.slice(0, 4)}` : t('Sin mes'));
	const fotos = (/** @type {number} */ n) => (n < 0 ? t('fotos en subcarpetas') : t(n === 1 ? '{n} archivo' : '{n} archivos', { n }));
</script>

<svelte:head><title>{t('Importar desde Drive')} · {t('Actividades')}</title></svelte:head>

<section class="view scroll active">
	<div class="pv im">
		<a class="volver" href="/actividades">← {t('Actividades')}</a>
		<div class="eyebrow">{t('Actividades')}</div>
		<h1 class="bebas">{t('Importar desde Drive')}</h1>
		<p class="p-sub">{t('La app recorre la carpeta de eventos del Drive de Acts 29 (una carpeta por año, más el Archivo 2018-2023) y propone una actividad por carpeta. Del nombre saca el mes, el país (y con él la región) y, si aparecen, la ciudad y el tipo. Las fotos y videos quedan enlazados, no copiados. Lo que no reconoce queda «Para revisar».')}</p>

		{#if form?.error}<p class="aviso mal" role="alert">{form.error}</p>{:else if form?.ok}<p class="aviso" role="status">{form.ok}</p>{/if}

		{#if !data.configurado}
			<div class="box"><h5>{t('Falta conectar la carpeta de eventos')}</h5>
				<ol class="pasos">
					<li>{t('En Google Cloud (proyecto')} <code>pipeline-a29-latinoamerica</code>{t('), habilitar la')} <b>Google Drive API</b>.</li>
					<li>{t('En el Drive de Acts 29, compartir la carpeta de eventos con')} <code>{data.robot ?? t('la cuenta de servicio')}</code> {t('como')} <b>{t('Editor')}</b> {t('(para leer las fotos y crear las carpetas nuevas).')} {t('Para que se puedan')} <b>{t('subir')}</b> {t('fotos desde la app, la carpeta tiene que estar en una')} <b>{t('unidad compartida')}</b> {t('de Acts 29: Google no deja que la cuenta de servicio guarde archivos en «Mi unidad» de una persona. Leer e importar funciona en los dos casos.')}</li>
					<li>{t('Copiar el ID de la carpeta (lo que va después de')} <code>/folders/</code> {t('en la dirección) y cargarlo en Cloudflare como variable')} <code>DRIVE_EVENTOS_ID</code>{t('; volver a publicar.')}</li>
				</ol>
			</div>
		{:else}
			<div class="barra">
				<form method="POST" action="?/escanear" use:enhance={enviar('escanear')}><button class="btn" disabled={!!ocupado}>{ocupado === 'escanear' ? t('Recorriendo el Drive…') : data.items.length ? t('Volver a recorrer el Drive') : t('Recorrer el Drive')}</button></form>
				{#if data.raiz}<a class="btn ghost" href={data.raiz} target="_blank" rel="noopener">{t('Abrir la carpeta de eventos')}</a>{/if}
				{#if grupos.importada.length}<form method="POST" action="?/limpiar" use:enhance={enviar('limpiar')}><button class="btn ghost" disabled={!!ocupado}>{ocupado === 'limpiar' ? t('Revisando…') : t('Revisar fotos de carpetas privadas')}</button></form>{/if}
			</div>
			<p class="empty-note">{t('No se importan las subcarpetas de gastos (recibos, facturas) ni el material confidencial de las evaluaciones (formularios, reportes, archivos para evaluadores): las fotos de Actividades las ven los miembros de la red.')}</p>
		{/if}

		{#if data.items.length}
			<div class="tabs-im" role="tablist">
				{#each Object.entries(NOMBRE) as [k, n] (k)}<button role="tab" aria-selected={ver === k} onclick={() => (ver = /** @type {any} */ (k))}>{t(n)} <b>{grupos[/** @type {keyof typeof grupos} */ (k)].length}</b></button>{/each}
			</div>

			{#if ver === 'listo' && lista.length}
				<form method="POST" action="?/importar" use:enhance={enviar('importar')} class="barra">
					{#each elegidas as id (id)}<input type="hidden" name="ids" value={id} />{/each}
					<button type="button" class="btn ghost" onclick={() => (elegidas = elegidas.length === lista.length ? [] : lista.map((i) => i.id))}>{elegidas.length === lista.length ? t('Quitar todas') : t('Elegir todas')}</button>
					<button class="btn" disabled={!elegidas.length || !!ocupado}>{ocupado === 'importar' ? t('Importando…') : t(elegidas.length === 1 ? 'Importar {n} seleccionada' : 'Importar {n} seleccionadas', { n: elegidas.length || '' })}</button>
				</form>
			{/if}

			<div class="lista-im">
				{#each lista as it (it.id)}
					{@const p = /** @type {any} */ (it.parsed)}
					<div class="it">
						<div class="cab">
							{#if ver === 'listo'}<input type="checkbox" aria-label={t('Elegir {nombre}', { nombre: it.name })} value={it.id} bind:group={elegidas} />{/if}
							<div class="tx">
								<code>{it.path}</code>
								<b>{p.titulo ?? it.name}</b>
								<small>{mesTxt(p.fecha)} · {p.pais ? t(p.pais) : t('sin país')}{p.ciudad ? ` · ${p.ciudad}` : ''} · {p.region ? t(RG[p.region]?.name ?? '') : t('sin región')} · {TIPO_ACT[p.tipo] ? t(TIPO_ACT[p.tipo]) : t('sin tipo')} · {fotos(it.files_count)}</small>
								{#if p.faltan?.length && it.status === 'revisar'}<small class="falta">{t('Falta: {lista}', { lista: p.faltan.map((/** @type {string} */ x) => t(x)).join(', ') })}</small>{/if}
							</div>
							<div class="it-acc">
								{#if it.status === 'importada'}<a class="btn ghost" href="/actividades">{t('Ver')}</a>
								{:else if it.status === 'ignorada'}<form method="POST" action="?/ignorar" use:enhance={enviar('ignorar')}><input type="hidden" name="id" value={it.id} /><input type="hidden" name="volver" value="1" /><button class="link chico">{t('Volver a revisar')}</button></form>
								{:else}
									<button class="btn ghost" onclick={() => (editando = editando === it.id ? null : it.id)}>{it.status === 'revisar' ? t('Completar') : t('Corregir')}</button>
									<form method="POST" action="?/ignorar" use:enhance={enviar('ignorar')}><input type="hidden" name="id" value={it.id} /><button class="link chico">{t('Ignorar')}</button></form>
								{/if}
							</div>
						</div>
						{#if editando === it.id}
							<form class="ed" method="POST" action="?/editar" use:enhance={enviar('editar')}>
								<input type="hidden" name="id" value={it.id} />
								<label>{t('Nombre')}<input class="field" name="titulo" value={p.titulo ?? ''} /></label>
								<label>{t('Tipo')}<select class="field" name="tipo" value={p.tipos?.length === 1 || p.editado ? p.tipo : ''}><option value="" disabled>{t('Elige…')}</option>{#each TIPOS_ACT as [id, n] (id)}<option value={id}>{t(n)}</option>{/each}</select></label>
								<label>{t('País')}<select class="field" name="pais" value={p.pais ?? ''}><option value="" disabled>{t('Elige…')}</option>{#each Object.keys(COUNTRY_REGION) as c (c)}<option value={c}>{t(c)}</option>{/each}</select></label>
								<label>{t('Ciudad')}<input class="field" name="ciudad" value={p.ciudad ?? ''} /></label>
								<label>{t('Fecha')}<input class="field" type="date" name="fecha" value={p.fecha ?? (it.year ? `${it.year}-01-01` : '')} /></label>
								{#if p.tipos?.length > 1}<p class="empty-note">{t('Esta carpeta tiene dos tipos ({tipos}). Elige uno; si fueron dos actividades distintas, impórtala con uno y registra la otra a mano.', { tipos: p.tipos.map((/** @type {string} */ x) => t(TIPO_ACT[x])).join(t(' y ')) })}</p>{/if}
								<div class="barra"><button class="btn" disabled={!!ocupado}>{t('Guardar')}</button><button type="button" class="btn ghost" onclick={() => (editando = null)}>{t('Cancelar')}</button></div>
							</form>
						{/if}
					</div>
				{:else}<p class="empty-note">{t('No hay carpetas en «{nombre}».', { nombre: t(NOMBRE[ver]) })}</p>{/each}
			</div>
		{:else if data.configurado}
			<p class="empty-note">{t('Todavía no se recorrió el Drive.')}</p>
		{/if}
	</div>
</section>

<style>
	.im { max-width: 1000px; display: grid; gap: 14px; }
	.im h1 { font-size: 48px; line-height: 1; }
	.volver { color: var(--muted); font-size: 13px; text-decoration: none; }
	.barra { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
	.pasos { padding-left: 20px; font-size: 14px; line-height: 1.7; }
	.pasos code, .it code { font-size: 12.5px; background: rgba(240, 240, 232, .08); padding: 2px 6px; border-radius: 6px; color: var(--gold-2); overflow-wrap: anywhere; }
	.aviso { padding: 10px 14px; border-radius: 12px; border: 1px solid var(--line); background: rgba(189, 149, 85, .1); font-size: 14px; }
	.aviso.mal { border-color: rgba(240, 122, 107, .4); background: rgba(240, 122, 107, .08); }
	.tabs-im { display: flex; flex-wrap: wrap; gap: 6px; }
	.tabs-im button { padding: 8px 14px; border-radius: 999px; border: 1px solid var(--line); font-size: 13px; font-weight: 600; color: var(--muted); min-height: 40px; }
	.tabs-im button[aria-selected='true'] { background: var(--gold); color: var(--deep); border-color: var(--gold); }
	.lista-im { display: grid; gap: 8px; }
	.it { border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; background: rgba(0, 26, 41, .35); }
	.cab { display: flex; gap: 12px; align-items: flex-start; }
	.cab input[type='checkbox'] { width: 20px; height: 20px; accent-color: var(--gold); margin-top: 4px; flex: none; }
	.cab .tx { flex: 1; min-width: 0; display: grid; gap: 3px; font-size: 14px; }
	.cab small { color: var(--muted); font-size: 12.5px; }
	.cab .falta { color: var(--gold-2); }
	.cab .it-acc { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: flex-end; }
	.ed { display: grid; gap: 10px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
	.ed label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.ed .field { width: 100%; font-size: 16px; }
	.link.chico { font-size: 12.5px; color: var(--muted); text-decoration: underline; min-height: 36px; }
	@media (min-width: 700px) { .ed { grid-template-columns: 1fr 1fr; } .ed label:first-of-type, .ed p, .ed .barra { grid-column: 1 / -1; } }
	@media (max-width: 600px) { .cab { flex-wrap: wrap; } .cab .it-acc { width: 100%; justify-content: flex-start; } }
</style>
