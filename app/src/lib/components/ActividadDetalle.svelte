<script>
	// §9b: detalle de una actividad: portada, datos, galería y subida de fotos y videos al Drive.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { RG } from '#lib/catalog.js';
	import { rangeTxt } from '#lib/format.js';
	import { TIPO_ACT } from '#lib/actividades.js';
	import { LUGAR } from '#lib/paquete.js';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import Visor from './Visor.svelte';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ a: any, admin: boolean, puedeSubir: boolean, drive: boolean, onCerrar: () => void, onEditar: () => void }} */
	let { a, admin, puedeSubir, drive, onCerrar, onEditar } = $props();

	let abierto = $state(false);
	let visor = $state(/** @type {number | null} */ (null));
	/** @type {{ nombre: string, pct: number, error?: string }[]} */
	let subidas = $state([]);
	let encima = $state(false);
	let borrando = $state(false);
	let actualizando = $state(false);
	/** @type {Element | null} */ let foco = null;
	const medios = $derived(/** @type {any[]} */ (a.media ?? []));
	const portada = $derived(medios.find((m) => m.id === a.cover_media_id && m.kind === 'img') ?? medios.find((m) => m.kind === 'img'));
	const miniatura = (/** @type {string} */ id, tam = 400) => `/api/drive/medio/${encodeURIComponent(id)}?tam=${tam}`;
	const PLAY = '<svg class="cam" width="38" height="38" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>';

	onMount(() => {
		foco = document.activeElement;
		requestAnimationFrame(() => (abierto = true));
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape' && visor === null) { e.stopImmediatePropagation(); cerrar(); } };
		addEventListener('keydown', esc, true);
		return () => removeEventListener('keydown', esc, true);
	});
	function cerrar() { abierto = false; setTimeout(() => { onCerrar(); /** @type {HTMLElement | null} */ (foco)?.focus?.({ preventScroll: true }); }, 250); }

	/** Sube un archivo directo al Drive (la app solo abre la subida). @param {File} f @param {number} k */
	function subirUno(f, k) {
		return new Promise(async (ok) => {
			try {
				const r = await fetch('/api/drive/subida', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actividad: a.id, nombre: f.name, tipo: f.type, tamano: f.size }) });
				if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message ?? t('No se pudo abrir la subida.'));
				const { subida } = await r.json();
				const x = new XMLHttpRequest();
				x.open('PUT', subida);
				x.setRequestHeader('Content-Type', f.type);
				x.upload.onprogress = (e) => { if (e.lengthComputable) subidas[k].pct = Math.round((e.loaded / e.total) * 100); };
				x.onerror = () => { subidas[k].error = t('Se cortó la conexión.'); ok(null); };
				x.onload = async () => {
					if (x.status < 200 || x.status >= 300) { subidas[k].error = t('El Drive respondió {s}.', { s: x.status }); ok(null); return; }
					const d = JSON.parse(x.responseText);
					const meta = d.imageMediaMetadata ?? d.videoMediaMetadata ?? {};
					const ins = await sb().from('activity_media').insert({ activity_id: a.id, drive_file_id: d.id, name: d.name ?? f.name, mime_type: d.mimeType ?? f.type, kind: f.type.startsWith('video/') ? 'video' : 'img', width: meta.width ?? null, height: meta.height ?? null });
					if (ins.error) subidas[k].error = t('Subió al Drive pero no quedó en la galería: {e}', { e: ins.error.message });
					else subidas[k].pct = 100;
					ok(null);
				};
				x.send(f);
			} catch (e) { subidas[k].error = /** @type {Error} */ (e).message; ok(null); }
		});
	}
	/** @param {FileList | null | undefined} lista */
	async function subir(lista) {
		const fs = [...(lista ?? [])].filter((f) => /^(image|video)\//.test(f.type));
		if (!fs.length) { toast(t('Elige fotos o videos.')); return; }
		const base = subidas.length;
		subidas.push(...fs.map((f) => ({ nombre: f.name, pct: 0 })));
		// de a dos a la vez, para no saturar la conexión del celular
		for (let i = 0; i < fs.length; i += 2) await Promise.all(fs.slice(i, i + 2).map((f, j) => subirUno(f, base + i + j)));
		const bien = subidas.slice(base).filter((s) => !s.error).length;
		toast(bien === fs.length ? t(bien === 1 ? '{n} archivo subido al Drive.' : '{n} archivos subidos al Drive.', { n: bien }) : t('Subieron {n} de {total}. Mira el detalle.', { n: bien, total: fs.length }));
		await invalidateAll();
		subidas = subidas.filter((s) => s.error);
	}
	const lugar = $derived(a.venue_name ? `${a.venue_type ? t(LUGAR[/** @type {keyof typeof LUGAR} */ (a.venue_type)]) + ': ' : ''}${a.venue_name}${a.venue_address ? `, ${a.venue_address}` : ''}` : '');
	const simple = () => async (/** @type {any} */ { update, result }) => { await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); };
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div id="ficha" class:open={abierto} onclick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
	<div class="f-card" role="dialog" aria-modal="true" aria-labelledby="ad-titulo" style="max-width:900px;padding:0">
		<div class="a-hero">
			<div class="ph" style="--h:{(a.id * 47) % 360}">{#if portada}<img src={miniatura(portada.drive_file_id, 1200)} alt="" />{/if}</div>
			<div class="ov">
				<div class="eyebrow">{t(TIPO_ACT[a.type])} · <span style="color:{RG[a.region_id]?.color}">●</span> {t(RG[a.region_id]?.name ?? '')}{a.source === 'drive' ? ` · ${t('importada del Drive')}` : ''}</div>
				<h2 class="bebas" id="ad-titulo">{a.name}</h2>
				<div class="meta">{a.city}, {t(a.country)} · {rangeTxt(a.start_date, a.end_date ?? a.start_date)}{a.attendees ? ` · ${t('{n} asistentes', { n: a.attendees })}` : ''}</div>
			</div>
			<button class="close a-x" aria-label={t('Cerrar actividad')} onclick={cerrar} style="position:absolute;top:14px;right:14px;z-index:3"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
		</div>
		<div class="a-body">
			{#if lugar}<div class="venue"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg><span>{lugar}</span></div>{/if}
			{#if a.description}<p>{a.description}</p>{/if}
			<div class="acc-fila">
				{#if a.assessment_event_id}<a class="btn ghost" href="/evaluaciones?id={a.assessment_event_id}">{t('Ver evaluación presencial')}</a>{/if}
				{#if a.drive_folder_id}<a class="btn ghost" href="https://drive.google.com/drive/folders/{a.drive_folder_id}" target="_blank" rel="noopener">{t('Abrir carpeta en el Drive')}</a>{/if}
				{#if puedeSubir}<button class="btn ghost" onclick={onEditar}>{t('Editar datos')}</button>{/if}
				{#if admin && a.drive_folder_id && drive}
					<form method="POST" action="?/actualizar" use:enhance={() => { actualizando = true; return async ({ update, result }) => { await update({ reset: false }); actualizando = false; const r = /** @type {any} */ (result); toast(r.type === 'failure' ? r.data?.error ?? t('No se pudo.') : r.data?.ok ?? t('Listo.')); }; }}>
						<input type="hidden" name="id" value={a.id} /><button class="btn ghost" disabled={actualizando}>{actualizando ? t('Buscando en el Drive…') : t('Actualizar fotos desde el Drive')}</button>
					</form>
				{/if}
			</div>

			<div><h5 class="sec">{t('Fotos y videos')} · {medios.length}</h5>
				<div class="gallery">
					{#each medios as m, i (m.id)}
						<div class="ad-tile">
							<button type="button" class="ph" style="--h:{(m.id * 37) % 360}" aria-label={t(m.kind === 'video' ? 'Ver video {n}' : 'Ver foto {n}', { n: i + 1 })} onclick={() => (visor = i)}>
								<img src={miniatura(m.drive_file_id)} alt="" loading="lazy" />{#if m.kind === 'video'}{@html PLAY}{/if}
							</button>
							{#if admin}
								<div class="ad-acc">
									<form method="POST" action="?/apta" use:enhance={simple}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="medio" value={m.id} /><input type="hidden" name="v" value={String(!m.apta_redes)} />
										<button class="ad-chip" class:on={m.apta_redes} title={t('Se puede publicar en redes (por ejemplo, las personas dieron su permiso)')}>{m.apta_redes ? `✓ ${t('Apta para redes')}` : t('Apta para redes')}</button></form>
									{#if m.kind === 'img' && a.cover_media_id !== m.id}<form method="POST" action="?/portada" use:enhance={simple}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="medio" value={m.id} /><button class="ad-chip">{t('Portada')}</button></form>{/if}
								</div>
							{/if}
						</div>
					{:else}<p class="g-note">{t('Todavía no hay fotos.')}</p>{/each}
				</div>
			</div>

			{#if puedeSubir}
				{#if drive && a.drive_folder_id}
					<label class="drop" class:over={encima} ondragover={(e) => { e.preventDefault(); encima = true; }} ondragleave={() => (encima = false)} ondrop={(e) => { e.preventDefault(); encima = false; subir(e.dataTransfer?.files); }}>
						<input type="file" accept="image/*,video/*" multiple hidden onchange={(e) => { subir(/** @type {HTMLInputElement} */ (e.currentTarget).files); /** @type {HTMLInputElement} */ (e.currentTarget).value = ''; }} />
						<span class="di"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E2C185" stroke-width="2"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg></span>
						<span><b>{t('Subir fotos o videos')}</b><span>{t('Arrastra los archivos aquí o haz clic. Se guardan en la carpeta de la actividad en el Drive de Acts 29.')}</span></span>
					</label>
					{#each subidas as s, k (k)}
						<div class="ad-sub"><span>{s.nombre}</span>{#if s.error}<b class="mal">{s.error}</b>{:else}<progress max="100" value={s.pct} aria-label={t('Subiendo {nombre}', { nombre: s.nombre })}></progress>{/if}</div>
					{/each}
				{:else}
					<p class="g-note">{drive ? t('Esta actividad todavía no tiene carpeta en el Drive.') : t('Las fotos se podrán subir cuando esté conectada la carpeta de eventos del Drive.')}</p>
				{/if}
			{/if}
			{#if admin}
				<form method="POST" action="?/borrar" use:enhance={() => { if (!confirm(t('¿Borrar «{nombre}» de la app? Las fotos siguen en el Drive.', { nombre: a.name }))) return; borrando = true; return async ({ update }) => { await update(); borrando = false; cerrar(); }; }}>
					<input type="hidden" name="id" value={a.id} /><button class="link chico borrar" disabled={borrando}>{t('Borrar actividad')}</button>
				</form>
			{/if}
		</div>
	</div>
</div>

{#if visor !== null}<Visor lista={medios} inicio={visor} titulo={a.name} onCerrar={() => (visor = null)} />{/if}

<style>
	.acc-fila { display: flex; flex-wrap: wrap; gap: 8px; }
	.acc-fila .btn { text-decoration: none; }
	.ad-tile { display: grid; gap: 6px; }
	.ad-tile .ph { position: relative; }
	.ad-acc { display: flex; flex-wrap: wrap; gap: 4px; }
	.ad-chip { font-size: 11.5px; font-weight: 700; padding: 5px 9px; border-radius: 999px; border: 1px solid var(--line); color: var(--muted); min-height: 30px; }
	.ad-chip.on { color: var(--ok); border-color: rgba(115, 201, 160, .45); background: rgba(115, 201, 160, .1); }
	.ad-sub { display: flex; gap: 10px; align-items: center; font-size: 12.5px; }
	.ad-sub span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.ad-sub progress { width: 120px; accent-color: var(--gold); }
	.ad-sub .mal { color: var(--danger); font-weight: 600; }
	.borrar { color: var(--danger); text-decoration: underline; font-size: 12.5px; }
	@media (max-width: 900px) { .a-hero :global(h2) { font-size: 38px; } }
</style>
