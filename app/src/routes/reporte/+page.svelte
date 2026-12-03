<script>
	import { goto, invalidateAll } from '$app/navigation';
	import { enhance } from '$app/forms';
	import Boletin from '#lib/components/Boletin.svelte';
	import { toast } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
	// idioma del boletín: se elige con ES/EN, aparte del idioma de la app
	let lang = $state(/** @type {'es'|'en'} */ ('es'));
	let editar = $state(false);
	let verLinks = $state(false);
	const textos = $derived(data.d?.textos?.[lang] ?? {});
	const medio = (/** @type {string} */ id, /** @type {number} */ tam) => `/api/drive/medio/${id}?tam=${tam}`;
	const linkDe = (/** @type {string} */ token) => `${data.origen}/p/${token}`;

	const guardar = () => async (/** @type {{ result: any }} */ { result }) => {
		if (result.type === 'success') { toast(String(result.data?.ok ?? t('Guardado.'))); editar = false; await invalidateAll(); }
		else if (result.type === 'failure') toast(String(result.data?.message ?? t('No se pudo guardar.')));
	};
	/** @param {string} token */
	async function copiar(token) {
		try { await navigator.clipboard.writeText(linkDe(token)); toast(t('Link copiado.')); }
		catch { toast(linkDe(token)); }
	}
</script>

<svelte:head><title>{t('Reporte anual {anio}', { anio: data.anio })} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head no-print">
			<div><div class="eyebrow">{t('Gestión')} · {t('Boletín para sustentadores')}</div><h1 class="bebas">{t('Reporte anual {anio}', { anio: data.anio })}</h1></div>
			<div class="pv-tools">
				<div class="years" role="group" aria-label={t('Año')} style="margin:0">{#each data.anios.slice(0, 5) as y (y)}<button type="button" aria-pressed={y === data.anio} onclick={() => goto(`?anio=${y}`, { reset: false })}>{y}</button>{/each}</div>
				<div class="seg" role="group" aria-label={t('Idioma del boletín')}><button type="button" aria-pressed={lang === 'es'} onclick={() => (lang = 'es')}>ES</button><button type="button" aria-pressed={lang === 'en'} onclick={() => (lang = 'en')}>EN</button></div>
				{#if data.puedeEditar}
					<button class="btn ghost" type="button" aria-expanded={editar} onclick={() => { editar = !editar; verLinks = false; }}>{t('Escribir carta del año')}</button>
					<button class="btn ghost" type="button" aria-expanded={verLinks} onclick={() => { verLinks = !verLinks; editar = false; }}>{t('Link público')}</button>
				{/if}
				<button class="btn" type="button" onclick={() => print()}>{t('Imprimir o guardar PDF')}</button>
			</div>
		</div>

		{#if editar}
			<form class="rp-panel no-print" method="POST" action="?/textos" use:enhance={guardar}>
				<input type="hidden" name="anio" value={data.anio} /><input type="hidden" name="lang" value={lang} />
				<p class="g-note" style="margin:0">{t('Lo que escribas reemplaza el texto automático del boletín de {anio}, en {idioma}. Si lo dejas vacío, se arma solo con los datos.', { anio: data.anio, idioma: lang === 'en' ? t('inglés') : t('español') })}</p>
				<label>{t('Carta de apertura')}<textarea class="field" name="intro" rows="6" placeholder={t('Querida familia: …')}>{textos.intro ?? ''}</textarea></label>
				<label>{t('Cierre')}<textarea class="field" name="cierre" rows="4" placeholder={t('Gracias por orar, dar y acompañar…')}>{textos.cierre ?? ''}</textarea></label>
				<div class="rp-acc"><button class="btn" type="submit">{t('Guardar textos')}</button><button class="btn ghost" type="button" onclick={() => (editar = false)}>{t('Cancelar')}</button></div>
			</form>
		{/if}

		{#if verLinks}
			<div class="rp-panel no-print">
				<p class="g-note" style="margin:0">{t('Quien tenga el link ve, sin crear cuenta: la Red (números del pipeline e iglesias miembro con sus pastores), las Actividades con sus fotos y este boletín sin el presupuesto. Nunca ve fichas, nombres de aplicantes ni gastos. Puedes apagar un link cuando quieras.')}</p>
				{#each data.links as l (l.id)}
					<div class="rp-link">
						<span><b>{l.label}</b><small>{linkDe(l.token)}</small></span>
						<button class="btn ghost" type="button" onclick={() => copiar(l.token)}>{t('Copiar')}</button>
						<a class="btn ghost" href={linkDe(l.token)} target="_blank" rel="noopener">{t('Abrir')}<span aria-hidden="true">↗</span></a>
						<form method="POST" action="?/apagarLink" use:enhance={guardar}><input type="hidden" name="id" value={l.id} /><button class="btn ghost" type="submit">{t('Apagar')}</button></form>
					</div>
				{:else}<p class="empty-note">{t('Todavía no hay links activos.')}</p>{/each}
				<form class="rp-acc" method="POST" action="?/crearLink" use:enhance={guardar}>
					<input class="field" name="label" placeholder={t('Para quién es (ej.: Sustentadores 2026)')} aria-label={t('Nombre del link')} />
					<button class="btn" type="submit">{t('Crear link')}</button>
				</form>
			</div>
		{/if}

		{#if data.d}<Boletin d={data.d} {lang} {medio} />{/if}
	</div>
</section>

<style>
	.rp-panel { display: grid; gap: 12px; max-width: 860px; margin: 0 auto 18px; padding: 16px 18px; border-radius: 16px; border: 1px solid rgba(255, 255, 255, .1); background: rgba(255, 255, 255, .03); }
	.rp-panel label { display: grid; gap: 6px; font-size: 13px; font-weight: 600; }
	.rp-panel textarea { resize: vertical; font: inherit; }
	.rp-acc { display: flex; flex-wrap: wrap; gap: 8px; }
	.rp-acc .field { flex: 1 1 240px; }
	.rp-link { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 12px; background: rgba(255, 255, 255, .04); }
	.rp-link > span { flex: 1 1 240px; min-width: 0; display: grid; }
	.rp-link small { color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
	@media print {
		:global(header), :global(nav), :global(.no-print), :global(.toast) { display: none !important; }
		:global(html), :global(body), :global(main), :global(.view), :global(.pv) { background: #fff !important; overflow: visible !important; height: auto !important; padding: 0 !important; margin: 0 !important; }
		@page { size: A4; margin: 10mm; }
	}
</style>
