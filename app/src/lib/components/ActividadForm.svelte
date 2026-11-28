<script>
	// §9b: registrar o editar una actividad. País de la región elegida; la ciudad se escribe
	// libremente, con sugerencias de las ya usadas. Al crearla, la app abre su carpeta en el Drive.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { REGIONS, RG, COUNTRY_REGION } from '#lib/catalog.js';
	import { TIPOS_ACT } from '#lib/actividades.js';
	import { LUGAR } from '#lib/paquete.js';
	import { toast } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ a?: any, actividades: any[], regiones: string[], onCerrar: () => void, onGuardada: (id: number) => void }} */
	let { a = null, actividades, regiones, onCerrar, onGuardada } = $props();

	const hoy = new Date().toISOString().slice(0, 10);
	let region = $state('');
	let pais = $state('');
	let ciudad = $state('');
	let desde = $state(hoy);
	let hasta = $state(hoy);
	let ocupado = $state(false);
	let error = $state('');
	let abierto = $state(false);
	/** @type {Element | null} */ let foco = null;

	const regionesPosibles = $derived(regiones.length ? REGIONS.filter((r) => regiones.includes(r.id)) : REGIONS);
	const paises = $derived(Object.entries(COUNTRY_REGION).filter(([, r]) => r === region).map(([c]) => c));
	const ciudades = $derived([...new Set([...Object.keys(/** @type {any} */ (RG[region])?.cities?.[pais] ?? {}), ...actividades.filter((x) => x.country === pais).map((x) => x.city)])].sort());

	onMount(() => {
		foco = document.activeElement;
		region = a?.region_id ?? regionesPosibles[0]?.id ?? 'mex';
		pais = a?.country ?? paises[0] ?? '';
		ciudad = a?.city ?? '';
		desde = a?.start_date ?? hoy; hasta = a?.end_date ?? a?.start_date ?? hoy;
		requestAnimationFrame(() => (abierto = true));
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); cerrar(); } };
		addEventListener('keydown', esc, true);
		return () => removeEventListener('keydown', esc, true);
	});
	function cerrar() { abierto = false; setTimeout(() => { onCerrar(); /** @type {HTMLElement | null} */ (foco)?.focus?.({ preventScroll: true }); }, 250); }
	function alCambiarRegion() { pais = paises[0] ?? ''; ciudad = ''; }
	const enviar = () => { ocupado = true; error = ''; return async (/** @type {any} */ { result, update }) => {
		ocupado = false;
		if (result.type === 'failure') { error = result.data?.error ?? t('No se pudo guardar.'); return; }
		await update({ reset: false });
		if (result.type === 'success') { toast(result.data?.ok ?? t('Guardado.')); onGuardada(Number(result.data?.id)); }
	}; };
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div id="ficha" class:open={abierto} onclick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
	<div class="f-card" role="dialog" aria-modal="true" aria-labelledby="af-titulo" style="max-width:760px">
		<form class="form" method="POST" action="?/guardar" use:enhance={enviar}>
			{#if a}<input type="hidden" name="id" value={a.id} />{/if}
			<div class="span2" style="display:flex;align-items:flex-start;gap:12px">
				<div style="flex:1"><div class="eyebrow">{t('Actividades')}</div><h2 class="bebas" id="af-titulo" style="font-size:46px;line-height:1.05;margin-top:10px">{a ? t('Editar actividad') : t('Registrar actividad')}</h2></div>
				<button type="button" class="close" aria-label={t('Cerrar formulario')} onclick={cerrar}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
			</div>
			<div class="fld span2"><label for="af-t">{t('Nombre')}</label><input id="af-t" name="name" required maxlength="160" value={a?.name ?? ''} placeholder={t('Ej.: Retiro de pastores y esposas')} /></div>
			<div class="fld"><label for="af-ty">{t('Tipo')}</label><select id="af-ty" name="type" value={a?.type ?? 'conference'}>{#each TIPOS_ACT as [id, n] (id)}<option value={id}>{t(n)}</option>{/each}</select></div>
			<div class="fld"><label for="af-r">{t('Región')}</label><select id="af-r" bind:value={region} onchange={alCambiarRegion}>{#each regionesPosibles as r (r.id)}<option value={r.id}>{t(r.name)}</option>{/each}</select></div>
			<div class="fld"><label for="af-co">{t('País')}</label><select id="af-co" name="country" bind:value={pais}>{#each paises as c (c)}<option value={c}>{t(c)}</option>{/each}</select></div>
			<div class="fld"><label for="af-c">{t('Ciudad')}</label><input id="af-c" name="city" list="af-cl" required bind:value={ciudad} placeholder={t('Escribe la ciudad')} autocomplete="off" /><datalist id="af-cl">{#each ciudades as c (c)}<option value={c}></option>{/each}</datalist></div>
			<div class="fld"><label for="af-vt">{t('Tipo de lugar')}</label><select id="af-vt" name="venue_type" value={a?.venue_type ?? ''}><option value="">—</option>{#each Object.entries(LUGAR) as [k, l] (k)}<option value={k}>{t(l)}</option>{/each}</select></div>
			<div class="fld"><label for="af-v">{t('Nombre del lugar')}</label><input id="af-v" name="venue_name" value={a?.venue_name ?? ''} placeholder={t('Ej.: Iglesia Gracia, Hotel Plaza')} autocomplete="off" /></div>
			<div class="fld span2"><label for="af-a">{t('Dirección (opcional)')}</label><input id="af-a" name="venue_address" value={a?.venue_address ?? ''} placeholder={t('Calle, número, barrio')} autocomplete="off" /></div>
			<div class="fld"><label for="af-s">{t('Desde')}</label><input id="af-s" name="start_date" type="date" required bind:value={desde} onchange={() => { if (!hasta || hasta < desde) hasta = desde; }} /></div>
			<div class="fld"><label for="af-e">{t('Hasta')}</label><input id="af-e" name="end_date" type="date" min={desde} bind:value={hasta} /></div>
			<div class="fld"><label for="af-p">{t('Asistentes (aprox.)')}</label><input id="af-p" name="attendees" type="number" min="0" inputmode="numeric" value={a?.attendees ?? ''} placeholder="0" /></div>
			<div class="fld span2"><label for="af-d">{t('Descripción breve')}</label><textarea id="af-d" name="description" placeholder={t('¿Qué se hizo? ¿Quiénes participaron?')}>{a?.description ?? ''}</textarea></div>
			{#if !a}<p class="g-note span2" style="margin:0">{t('Las fotos y videos se suben después de guardarla, desde la actividad. Se guardan en su carpeta del Drive de Acts 29.')}</p>{/if}
			{#if error}<p class="span2" style="color:var(--danger);font-size:13px" role="alert">{error}</p>{/if}
			<div class="span2" style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap"><button type="button" class="btn ghost" onclick={cerrar}>{t('Cancelar')}</button><button class="btn" type="submit" disabled={ocupado}>{ocupado ? t('Guardando…') : t('Guardar actividad')}</button></div>
		</form>
	</div>
</div>
