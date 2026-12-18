<script>
	// Ficha de una iglesia de la red (plantación o establecida), esté o no en el pipeline.
	// La ve el equipo; edita quien tiene caps.admin (la base lo vuelve a revisar: RLS de churches).
	// Cambiar el nombre llega solo al Sheet y a Notion (trigger churches_sync).
	import { onMount, tick } from 'svelte';
	import { sb } from '#lib/supabase-browser.js';
	import { MEMBER_TYPES, ST, RG } from '#lib/catalog.js';
	import { D, fmtYear, today, shortName } from '#lib/format.js';
	import { closeIglesia, openFicha, toast } from '#lib/ui.svelte.js';
	import { invalidateAll } from '$app/navigation';
	import AddressEditor from './AddressEditor.svelte';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ id: number, caps: { admin: boolean, team: boolean } }} */
	let { id, caps } = $props();

	/** @type {any} */ let c = $state(null);
	/** @type {any[]} */ let pastores = $state([]);
	let err = $state('');
	let open = $state(false);
	let editando = $state(false);
	let dir = $state(false);
	let guardando = $state(false);
	/** @type {HTMLElement | undefined} */ let card = $state();
	/** @type {Element | null} */ let lastFocus = null;

	const COLS = 'id, name, kind, region_id, country, city, address_text, address_lat, address_lng, phone, website, social, meeting_schedule, avg_attendance, elders_count, launch_date, established_on, member_on, member_since, autos, is_example';
	const REDES = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['otra', 'Otra red']];
	const ESTADO = { paused: 'en pausa', not_recommended: 'no recomendado', former_member: 'transición / ex pastor', archived: 'abandonó el pipeline' };

	async function load(/** @type {number} */ cid) {
		err = '';
		const s = sb();
		const [{ data, error }, { data: ps }] = await Promise.all([
			s.from('churches').select(COLS).eq('id', cid).maybeSingle(),
			s.from('people').select('id, first_name, last_name, stage, pipeline_status, dashboard').eq('church_id', cid).order('last_name')
		]);
		if (error || !data) { err = t('No encontramos esta iglesia o no tienes acceso a ella.'); return; }
		c = data; pastores = ps ?? [];
	}

	onMount(() => {
		lastFocus = document.activeElement;
		requestAnimationFrame(() => (open = true));
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape' && !dir) { e.stopImmediatePropagation(); if (editando) editando = false; else close(); } };
		addEventListener('keydown', esc, true);
		return () => removeEventListener('keydown', esc, true);
	});
	$effect(() => { load(id).then(() => tick()).then(() => /** @type {HTMLElement | null | undefined} */ (card?.querySelector('.close'))?.focus({ preventScroll: true })); });

	function close() {
		open = false;
		setTimeout(() => { closeIglesia(); /** @type {HTMLElement | null} */ (lastFocus)?.focus?.({ preventScroll: true }); }, 250);
	}
	/** @param {KeyboardEvent} e */
	function trap(e) {
		if (e.key !== 'Tab' || !card) return;
		const f = [...card.querySelectorAll('button, a[href], input, select, textarea, [tabindex="0"]')].filter((x) => !(/** @type {HTMLElement} */ (x).hidden));
		if (!f.length) return;
		const first = /** @type {HTMLElement} */ (f[0]), last = /** @type {HTMLElement} */ (f.at(-1));
		if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
		else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
	}

	const tipo = $derived(MEMBER_TYPES.find((m) => m.id === c?.kind) ?? null);
	const autos = $derived(Object.keys(c?.autos ?? {}).length);
	const redes = $derived(/** @type {[string, string][]} */ (Object.entries(c?.social ?? {}).filter(([, v]) => v)));
	const fecha = (/** @type {string | null} */ d) => (d ? fmtYear.format(/** @type {Date} */ (D(d))) : null);
	const lanzada = $derived(!c?.launch_date || /** @type {Date} */ (D(c.launch_date)) <= today());
	/** Enlace seguro para la web de la iglesia. @param {string} w */
	const url = (w) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);

	// ---------- editar ----------
	/** @type {Record<string, string>} */
	let f = $state({});
	function editar() {
		f = {
			name: c.name ?? '', city: c.city ?? '', phone: c.phone ?? '', website: c.website ?? '', meeting_schedule: c.meeting_schedule ?? '',
			avg_attendance: c.avg_attendance != null ? String(c.avg_attendance) : '', elders_count: c.elders_count != null ? String(c.elders_count) : '',
			launch_date: c.launch_date ?? '', member_on: c.member_on ?? '',
			...Object.fromEntries(REDES.map(([k]) => [`red_${k}`, c.social?.[k] ?? '']))
		};
		editando = true;
		tick().then(() => /** @type {HTMLInputElement | null | undefined} */ (card?.querySelector('#fi-name'))?.focus());
	}
	const num = (/** @type {string} */ v) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))));
	async function guardar() {
		if (!f.name.trim()) { toast(t('La iglesia necesita un nombre.')); return; }
		if (!f.city.trim()) { toast(t('La iglesia necesita una ciudad.')); return; }
		for (const k of ['avg_attendance', 'elders_count']) if (f[k].trim() && !Number.isFinite(Number(f[k]))) { toast(t('Asistencia y ancianos van en números.')); return; }
		const social = { ...(c.social ?? {}) };
		for (const [k] of REDES) { const v = f[`red_${k}`].trim(); if (v) social[k] = v; else delete social[k]; }
		const patch = {
			name: f.name.trim(), city: f.city.trim(), phone: f.phone.trim() || null, website: f.website.trim() || null,
			meeting_schedule: f.meeting_schedule.trim() || null, avg_attendance: num(f.avg_attendance), elders_count: num(f.elders_count),
			launch_date: f.launch_date || null, social
		};
		guardando = true;
		const { data, error } = await sb().from('churches').update(patch).eq('id', c.id).select('id');
		// la fecha de membresía pasa por su función: la lleva a Notion y a las fichas de sus pastores
		const fm = !error && data?.length && f.member_on && f.member_on !== (c.member_on ?? '')
			? await sb().rpc('fijar_fecha_miembro', { p_church: c.id, p_fecha: f.member_on }) : { error: null };
		guardando = false;
		if (error || fm.error) { toast(t('No se pudo guardar: {e}', { e: (error ?? fm.error)?.message ?? '' })); return; }
		if (!data?.length) { toast(t('Solo el equipo de dirección puede editar las iglesias.')); return; }
		editando = false;
		toast(patch.name !== c.name ? t('Guardado. El nombre nuevo llega al Sheet y a Notion en uno o dos minutos.') : t('Guardado.'));
		await load(c.id);
		await invalidateAll();
	}
</script>

{#if dir && c}
	<AddressEditor church={c} onclose={() => (dir = false)} onsaved={() => { dir = false; load(c.id); invalidateAll(); }} />
{:else}
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div id="ficha" class:open onclick={(e) => { if (e.target === e.currentTarget) close(); }} onkeydown={trap}>
	<div class="f-card" role="dialog" aria-modal="true" aria-labelledby="fi-titulo" bind:this={card}>
		{#if err}
			<div class="fi-carga"><p>{err}</p><button class="btn ghost close" style="margin-top:16px" onclick={close}>{t('Cerrar')}</button></div>
		{:else if !c}
			<div class="fi-carga" role="status">{t('Cargando la ficha…')}<button class="close" aria-label={t('Cerrar ficha')} onclick={close} style="position:absolute;top:14px;right:14px"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div>
		{:else}
			<div class="f-hero">
				<span class="av" style="background:{tipo?.hex ?? '#BD9555'}"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#001a29" stroke-width="2" aria-hidden="true"><path d="M12 2v6M9 5h6M5 22V12l7-4 7 4v10M9 22v-5h6v5" /></svg></span>
				<div>
					<div class="eyebrow">{RG[c.region_id] ? t(RG[c.region_id].name) : ''} · {tipo ? t(tipo.one) : t('Iglesia')}</div>
					<h2 class="bebas" id="fi-titulo">{c.name}</h2>
					<div class="meta">{c.city}, {t(c.country)}</div>
					{#if c.is_example}<span class="tag">{t('Ficha de ejemplo · datos inventados')}</span>{/if}
				</div>
				<button class="close" aria-label={t('Cerrar ficha')} onclick={close}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
			</div>

			<div class="f-grid">
				{#if caps.admin && !editando}
					<div class="box span2 fi-acc">
						<button class="btn" onclick={editar}>{t('Editar datos')}</button>
						<button class="btn ghost" onclick={() => (dir = true)}>{c.address_text ? t('Cambiar dirección') : t('Cargar dirección')}</button>
					</div>
				{/if}

				{#if editando}
					<form class="box span2 fi-form" onsubmit={(e) => { e.preventDefault(); guardar(); }}>
						<h5>{t('Editar datos de la iglesia')}</h5>
						<div class="fi-dos">
							<label>{t('Nombre de la iglesia')}<input id="fi-name" class="field" bind:value={f.name} required /></label>
							<label>{t('Ciudad')}<input class="field" bind:value={f.city} required /></label>
							<label>{t('Teléfono')}<input class="field" type="tel" bind:value={f.phone} /></label>
							<label>{t('Sitio web')}<input class="field" type="url" inputmode="url" bind:value={f.website} placeholder="https://" /></label>
							<label class="fi-ancho">{t('Reuniones')}<input class="field" bind:value={f.meeting_schedule} placeholder={t('Ej.: domingos 10:00 y 18:00')} /></label>
							<label>{t('Asistencia promedio')}<input class="field" type="number" min="0" inputmode="numeric" bind:value={f.avg_attendance} /></label>
							<label>{t('Ancianos')}<input class="field" type="number" min="0" inputmode="numeric" bind:value={f.elders_count} /></label>
							<label>{t('Lanzamiento')}<input class="field" type="date" bind:value={f.launch_date} /></label>
							<label>{t('Miembro de A29 desde')}<input class="field" type="date" bind:value={f.member_on} /></label>
							{#each REDES as [k, n] (k)}<label>{t(n)}<input class="field" bind:value={f[`red_${k}`]} placeholder={t('Usuario o enlace')} /></label>{/each}
						</div>
						<p class="empty-note">{t('El nombre vale para todos sus pastores y llega al Sheet y a Notion. País y región no se cambian acá.')}</p>
						<div class="fi-fila"><button class="btn" disabled={guardando}>{guardando ? t('Guardando…') : t('Guardar')}</button><button type="button" class="btn ghost" onclick={() => (editando = false)}>{t('Cancelar')}</button></div>
					</form>
				{/if}

				<div class="box"><h5>{t('En la red')}</h5><dl>
					<dt>{t('Tipo')}</dt><dd style="color:var(--gold-2)">{tipo ? t(tipo.one) : '—'}</dd>
					<dt>{t('Miembro de A29 desde')}</dt><dd>{fecha(c.member_on) ?? c.member_since ?? t('Sin fecha')}</dd>
					<dt>{t('Lanzamiento')}</dt><dd>{c.launch_date ? fecha(c.launch_date) + (lanzada ? '' : ' ' + t('(previsto)')) : t('Sin fecha')}</dd>
					{#if c.established_on}<dt>{t('Establecida desde')}</dt><dd>{fecha(c.established_on)}</dd>{/if}
					{#if c.kind === 'plantation'}<dt>{t('Las 3 autos')}</dt><dd>{t('{n} de 3 autos', { n: autos })}</dd>{/if}
				</dl></div>

				<div class="box"><h5>{t('Pastores')}</h5>
					{#if pastores.length}
						<ul class="fi-pastores">
							{#each pastores as x (x.id)}
								<li>
									<button type="button" class="chip fp" onclick={() => openFicha(x.id)}>{shortName(x)}</button>
									<small>{x.pipeline_status !== 'active' ? t('Fuera del pipeline') + ' · ' + t(ESTADO[/** @type {keyof typeof ESTADO} */ (x.pipeline_status)] ?? x.pipeline_status)
										: x.stage ? t('En el pipeline') + ' · ' + t(ST[x.stage]?.name ?? x.stage) : x.dashboard === 'anciano' ? t('Anciano de su iglesia') : t('Pastor de iglesia miembro')}</small>
								</li>
							{/each}
						</ul>
					{:else}<p class="empty-note">{t('Sin pastores vinculados en la app.')}</p>{/if}
				</div>

				<div class="box"><h5>{t('Contacto y reuniones')}</h5><dl>
					<dt>{t('Dirección')}</dt><dd>
						{#if !c.address_text}<span style="color:var(--muted)">{t('Sin dirección cargada')}</span>
						{:else if c.address_lat != null}{c.address_text} <span style="color:var(--ok)">{t('✓ en el mapa')}</span>
						{:else}{c.address_text} <span style="color:var(--gold-2)">{t('⚠ sin ubicar')}</span>{/if}
					</dd>
					<dt>{t('Teléfono')}</dt><dd>{c.phone ?? '—'}</dd>
					<dt>{t('Sitio web')}</dt><dd class="fi-corta">{#if c.website}<a href={url(c.website)} target="_blank" rel="noopener">{c.website}</a>{:else}—{/if}</dd>
					<dt>{t('Reuniones')}</dt><dd>{c.meeting_schedule ?? '—'}</dd>
					<dt>{t('Asistencia promedio')}</dt><dd>{c.avg_attendance ?? '—'}</dd>
					<dt>{t('Ancianos')}</dt><dd>{c.elders_count ?? '—'}</dd>
				</dl></div>

				<div class="box"><h5>{t('Redes')}</h5>
					<div class="links">{#each redes as [k, v] (k)}<span class="lnk">{t(REDES.find((r) => r[0] === k)?.[1] ?? k)} <b>{v}</b></span>{:else}<span class="empty-note">{t('Sin redes cargadas')}</span>{/each}</div>
				</div>
			</div>
		{/if}
	</div>
</div>
{/if}

<style>
	.fi-carga { position: relative; padding: 40px 30px; }
	.fi-acc { display: flex; flex-wrap: wrap; gap: 8px; }
	.fi-form { display: grid; gap: 12px; }
	.fi-form label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.fi-form .field { font-size: 16px; }
	.fi-dos { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; }
	.fi-ancho { grid-column: 1 / -1; }
	.fi-fila { display: flex; flex-wrap: wrap; gap: 8px; }
	.fi-pastores { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
	.fi-pastores li { display: grid; gap: 3px; justify-items: start; }
	.fi-pastores small { font-size: 12px; color: var(--muted); }
	.fi-corta { overflow-wrap: anywhere; }
	.fi-corta a { color: var(--gold-2); }
	.links { display: flex; flex-wrap: wrap; gap: 6px; }
	.lnk { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--line); max-width: 100%; overflow-wrap: anywhere; }
	.lnk b { color: var(--gold-2); font-weight: 700; }
	@media (max-width: 600px) { .fi-dos { grid-template-columns: 1fr; } }
</style>
