<script>
	import { goto, invalidateAll } from '$app/navigation';
	import { ST, ASS_STEPS } from '#lib/catalog.js';
	import { norm, shortName, initials, fmt } from '#lib/format.js';
	import { sb } from '#lib/supabase-browser.js';
	import { openFicha } from '#lib/ui.svelte.js';
	import VistaPlantador from '#lib/components/VistaPlantador.svelte';
	import PlantadorAjustes from '#lib/components/PlantadorAjustes.svelte';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	let q = $state('');
	let soloMensajes = $state(false);
	/** @type {string[]} */ let crecimiento = $state([]);
	const conv = $derived(data.modo === 'equipo' ? data.conv : {});
	const lista = $derived(data.modo !== 'equipo' ? [] : data.personas
		.filter((x) => (!soloMensajes || conv[x.id]) && (!q || norm(`${x.first_name} ${x.last_name} ${x.city}`).includes(norm(q))))
		.sort((a, b) => (conv[b.id]?.noLeidos ?? 0) - (conv[a.id]?.noLeidos ?? 0) || (conv[b.id]?.ultimo ?? '').localeCompare(conv[a.id]?.ultimo ?? '') || a.last_name.localeCompare(b.last_name)));
	const p = $derived(/** @type {any} */ (data.modo === 'sin-ficha' ? null : data.p));
	const noLeidos = $derived(Object.values(conv).reduce((n, c) => n + c.noLeidos, 0));

	/** @type {HTMLElement | undefined} */ let det = $state();
	/** @param {number} id */
	async function elegir(id) {
		await goto(`?id=${id}`, { reset: false });
		// en el celular la vista queda debajo de la lista
		if (innerWidth < 1000) det?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
	}

	// áreas de crecimiento de la ficha (solo equipo), como punto de partida para compartir
	$effect(() => {
		crecimiento = [];
		if (data.modo === 'equipo' && p && p.pipeline_status !== 'active')
			sb().from('person_private').select('growth_areas').eq('person_id', p.id).maybeSingle().then(({ data: x }) => { crecimiento = x?.growth_areas ?? []; });
	});
</script>

<svelte:head><title>{t('Vista del plantador')} · Pipeline A29</title></svelte:head>

{#if data.modo === 'sin-ficha'}
	<section class="view scroll active pl">
		<div class="pcard" style="width:min(520px,100%)"><h5>{t('Tu cuenta')}</h5>
			<p style="font-size:14.5px;line-height:1.6">{t('Entraste como')} <b>{data.cuenta}</b>{t(', pero tu cuenta todavía no está vinculada a tu proceso. Escríbele al coordinador y avísale con qué email entraste.')}</p>
		</div>
	</section>
{:else if data.modo === 'propio'}
	<section class="view scroll active pl">
		{#if p}<VistaPlantador {p} forms={data.forms} docs={data.docs} cuenta={data.cuenta} onCambio={() => invalidateAll()} />{/if}
	</section>
{:else}
	<section class="view scroll active vp">
		<aside class="vp-lista">
			<div class="eyebrow">Pipeline</div>
			<h1 class="bebas">{t('Vista del plantador')}</h1>
			<p class="p-sub">{t('Lo que ve cada plantador en la app, sus mensajes y los documentos que se le piden.')}{noLeidos ? ' ' + (noLeidos === 1 ? t('Tienes 1 mensaje nuevo.') : t('Tienes {n} mensajes nuevos.', { n: noLeidos })) : ''}</p>
			<input class="field" type="search" placeholder={t('Buscar persona')} aria-label={t('Buscar persona')} bind:value={q} />
			<label class="solo"><input type="checkbox" bind:checked={soloMensajes} /> {t('Solo con mensajes')}</label>
			<ul>
				{#each lista as x (x.id)}
					{@const c = conv[x.id]}
					<li><button type="button" class:on={x.id === data.elegido} onclick={() => elegir(x.id)}>
						<span class="av" style="background:{ST[x.stage]?.hex ?? 'var(--dim)'}"><span style="color:var(--deep)">{initials(x)}</span></span>
						<span class="tx"><b>{shortName(x)}</b><small>{c ? `${c.deEl ? '' : t('Tú: ')}${c.texto}` : `${x.city} · ${x.stage === 'ass' ? t(ASS_STEPS[(x.assessment_step ?? 1) - 1]) : t(ST[x.stage]?.name ?? '')}`}</small></span>
						{#if c?.noLeidos}<span class="nuevo" aria-label={t('{n} sin leer', { n: c.noLeidos })}>{c.noLeidos}</span>{:else if c}<small class="fecha">{fmt.format(new Date(c.ultimo))}</small>{/if}
						{#if x.user_id}<span class="vp-acc" title={t('Tiene acceso a la app')}>●</span>{/if}
					</button></li>
				{:else}<li class="p-sub">{t('No hay personas con ese filtro.')}</li>{/each}
			</ul>
		</aside>

		<div class="vp-det" bind:this={det}>
			{#if p}
				<div class="pl-note"><span>{t('Así ve la app')} <b>{p.first_name} {p.last_name}</b>{t('. Solo ve lo suyo: nunca ve notas internas, informes ni red flags. Desde acá puedes escribirle.')}</span>
					<button class="btn ghost" onclick={() => openFicha(p.id)}>{t('Abrir ficha')}</button></div>
				<div class="vp-cols">
					{#key p.id}<VistaPlantador {p} forms={data.forms} docs={data.docs} equipo cuenta={data.cuenta} onLeido={() => invalidateAll()} />{/key}
					<PlantadorAjustes {p} docs={data.docs} {crecimiento} onCambio={() => invalidateAll()} />
				</div>
			{:else}<p class="p-sub">{t('Elige una persona de la lista.')}</p>{/if}
		</div>
	</section>
{/if}

<style>
	.vp { display: grid; grid-template-columns: 1fr; gap: 20px; padding: 20px 16px 96px; }
	.vp-lista h1 { font-size: 44px; line-height: 1; margin: 6px 0 8px; }
	.vp-lista .field { width: 100%; margin-top: 12px; font-size: 16px; }
	.solo { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--muted); margin: 10px 0; }
	.vp-lista ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; max-height: 60vh; overflow-y: auto; }
	.vp-lista li button { width: 100%; display: flex; gap: 10px; align-items: center; text-align: left; padding: 9px 10px; border-radius: 12px; border: 1px solid transparent; min-height: 48px; }
	.vp-lista li button:hover { background: rgba(240, 240, 232, .05); }
	.vp-lista li button.on { border-color: var(--gold); background: rgba(189, 149, 85, .1); }
	.vp-lista .tx { flex: 1; min-width: 0; display: grid; }
	.vp-lista .tx small { color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.nuevo { min-width: 22px; height: 22px; border-radius: 11px; background: var(--gold); color: var(--deep); font-weight: 800; font-size: 12px; display: grid; place-items: center; padding: 0 6px; }
	.fecha { color: var(--muted); font-size: 11.5px; }
	.vp-acc { color: var(--ok); font-size: 10px; }
	.vp-det { display: grid; gap: 16px; align-content: start; min-width: 0; scroll-margin-top: calc(var(--hh, 68px) + 8px); }
	.vp-det .pl-note { width: 100%; }
	.vp-cols { display: grid; gap: 18px; align-items: start; }
	.vp-cols :global(.phone) { width: min(420px, 100%); justify-self: center; }
	@media (min-width: 1000px) {
		.vp { grid-template-columns: 300px 1fr; padding: 28px 32px; }
		.vp-cols { grid-template-columns: minmax(340px, 420px) 1fr; }
		.vp-cols :global(.phone) { justify-self: start; }
	}
</style>
