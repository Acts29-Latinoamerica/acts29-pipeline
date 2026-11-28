<script>
	import { onMount } from 'svelte';
	import { MEMBER_TYPES, COUNTRY_CODE } from '#lib/catalog.js';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';

	/**
	 * `guardar`: forma de guardar distinta de la del equipo (el plantador usa mi_direccion_iglesia).
	 * @type {{ church: any, onclose: () => void, onsaved: (c: any) => void, guardar?: (patch: any) => PromiseLike<{ error: any }>, nota?: string }}
	 */
	let { church, onclose, onsaved, guardar, nota } = $props();

	let value = $state('');
	/** @type {{ main: string, sec: string, text: string, lat: number, lng: number, place_id: string }[]} */
	let items = $state([]);
	let ai = $state(-1);
	let listOpen = $state(false);
	/** @type {typeof items[number] | null} */
	let selected = $state(null);
	let status = $state(/** @type {'hint'|'warn'|'ok'|'none'|'err'} */ ('hint'));
	let errMsg = $state('');
	let saving = $state(false);
	let open = $state(false);
	/** @type {HTMLInputElement | undefined} */ let input = $state();
	/** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;
	let seq = 0;

	onMount(() => {
		value = church.address_text ?? '';
		status = value ? 'warn' : 'hint';
		requestAnimationFrame(() => (open = true));
		setTimeout(() => input?.focus(), 300);
	});

	// Espera a que la persona deje de escribir un momento, para no gastar créditos de más
	function onInput() {
		selected = null;
		clearTimeout(timer);
		const v = value.trim();
		if (v.length < 3) { items = []; listOpen = false; status = v ? 'warn' : 'hint'; return; }
		status = 'warn';
		timer = setTimeout(() => search(v), 350);
	}
	/** @param {string} v */
	async function search(v) {
		const my = ++seq;
		const qs = new URLSearchParams({ text: v, cc: COUNTRY_CODE[/** @type {keyof typeof COUNTRY_CODE} */ (church.country)] ?? '', city: church.city });
		try {
			const res = await fetch(`/api/direcciones?${qs}`);
			if (my !== seq) return;
			if (!res.ok) { const e = await res.json().catch(() => ({})); errMsg = e.message ?? t('El buscador no respondió.'); status = 'err'; items = []; listOpen = false; return; }
			items = (await res.json()).results; ai = -1; listOpen = items.length > 0;
			status = items.length ? 'warn' : 'none';
		} catch { if (my === seq) { status = 'err'; errMsg = t('Sin conexión con el buscador.'); } }
	}
	/** @param {number} i */
	function pick(i) {
		const s = items[i];
		selected = s; value = s.text; listOpen = false; ai = -1; status = 'ok';
	}
	/** @param {KeyboardEvent} e */
	function keys(e) {
		if (!listOpen || !items.length) return;
		if (e.key === 'ArrowDown') { e.preventDefault(); ai = (ai + 1) % items.length; }
		else if (e.key === 'ArrowUp') { e.preventDefault(); ai = (ai - 1 + items.length) % items.length; }
		else if (e.key === 'Enter' && ai >= 0) { e.preventDefault(); pick(ai); }
		else if (e.key === 'Escape') { e.stopPropagation(); listOpen = false; }
	}

	/** @param {SubmitEvent} e */
	async function save(e) {
		e.preventDefault();
		if (!selected) { status = 'warn'; input?.focus(); return; }
		saving = true;
		const patch = { address_text: selected.text, address_lat: selected.lat, address_lng: selected.lng, address_place_id: selected.place_id };
		const { error } = await (guardar ? guardar(patch) : sb().from('churches').update(patch).eq('id', church.id));
		saving = false;
		if (error) { toast(t('No se pudo guardar la dirección. Intenta de nuevo.')); return; }
		toast(t('Dirección guardada y ubicada en el mapa: {a}', { a: selected.text }));
		onsaved({ id: church.id, ...patch });
	}
	function close() { open = false; setTimeout(onclose, 250); }
	const type = $derived(MEMBER_TYPES.find((x) => x.id === church.kind));
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && !listOpen) { e.stopImmediatePropagation(); close(); } }} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div id="ficha" class="f-overlay" class:open onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
	<div class="f-card" role="dialog" aria-modal="true" aria-labelledby="ad-name" style="max-width:640px">
		<form class="form" onsubmit={save}>
			<div class="span2" style="display:flex;align-items:flex-start;gap:12px">
				<div style="flex:1"><div class="eyebrow">{type ? t(type.one) : t('Iglesia')} · {church.city}, {church.country}</div><h2 class="bebas" id="ad-name" style="font-size:44px;line-height:1.05;margin-top:10px">{church.name}</h2></div>
				<button type="button" class="close" aria-label={t('Cerrar')} onclick={close}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
			</div>
			<div class="fld" style="grid-column:1/-1">
				<label for="ad-a">{t('Dirección de la iglesia')}</label>
				<div class="addr">
					<input id="ad-a" bind:this={input} type="text" role="combobox" aria-autocomplete="list" aria-expanded={listOpen} aria-controls="ad-a-l"
						aria-activedescendant={ai >= 0 ? `ad-a-o${ai}` : undefined} aria-describedby="ad-a-s" autocomplete="off"
						placeholder={t('Empieza a escribir la calle y el número')} bind:value oninput={onInput} onkeydown={keys} onblur={() => setTimeout(() => (listOpen = false), 150)} />
					<ul class="addr-list" id="ad-a-l" role="listbox" aria-label={t('Direcciones sugeridas')} hidden={!listOpen}>
						{#each items as s, i (s.place_id + i)}
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<li role="option" id="ad-a-o{i}" aria-selected={i === ai} onmousedown={(e) => e.preventDefault()} onclick={() => pick(i)}>
								<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>
								<span><b>{s.main}</b><small>{s.sec}</small></span>
							</li>
						{/each}
						<li class="src" role="presentation">Powered by Geoapify · © {t('colaboradores de OpenStreetMap')}</li>
					</ul>
				</div>
				<!-- Atribución que pide el plan gratis de Geoapify y la licencia de OpenStreetMap -->
				<p class="addr-attr"><a href="https://www.geoapify.com/" target="_blank" rel="noopener">Powered by Geoapify</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">{t('colaboradores de OpenStreetMap')}</a></p>
				<div class="addr-st" id="ad-a-s" aria-live="polite">
					{#if status === 'ok'}<span class="ok">{t('✓ Ubicada en el mapa')}</span>
					{:else if status === 'none'}<span class="warn">{t('No encontramos coincidencias. Prueba solo con el nombre de la calle, o con una esquina o calle cercana.')}</span>
					{:else if status === 'err'}<span class="warn">{errMsg}</span>
					{:else if status === 'warn'}<span class="warn">{t('Elige una opción de la lista para ubicarla en el mapa.')}</span>
					{:else}{t('Escribe la calle y el número, y elige la dirección de la lista.')}{/if}
				</div>
			</div>
			<p class="g-note span2" style="margin:0">{church.address_text && church.address_lat == null ? t('La dirección actual vino escrita a mano y no coincide con un lugar del mapa. Búscala y elígela de la lista.') + ' ' : ''}{nota ?? t('También la podrán actualizar sus pastores desde «Mi perfil».')}</p>
			<div class="span2" style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
				<button type="button" class="btn ghost" onclick={close}>{t('Cancelar')}</button>
				<button class="btn" type="submit" disabled={saving}>{saving ? t('Guardando…') : t('Guardar dirección')}</button>
			</div>
		</form>
	</div>
</div>

<style>
	.addr-attr { margin-top: 6px; font-size: 11px; color: var(--dim); }
	.addr-attr a { color: var(--muted); text-decoration: underline; text-underline-offset: 2px; }
</style>
