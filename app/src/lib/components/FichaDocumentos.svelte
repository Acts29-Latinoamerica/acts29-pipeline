<script>
	// §6: documentos de la ficha (solo equipo). Los administradores suben los PDF del portal,
	// los informes de evaluación u otros; también se ven los que entregó el plantador.
	// Se guardan en el almacenamiento privado de Supabase y se abren con un enlace temporal.
	import { onMount } from 'svelte';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { fmtYear } from '#lib/format.js';

	/** @type {{ personId: number, admin: boolean }} */
	let { personId, admin } = $props();

	const TIPOS = { portal: 'Formularios del portal', informe: 'Informe de evaluación', otro: 'Otro', pedido: 'Pedido al plantador' };
	/** @type {any[]} */ let docs = $state([]);
	let tipo = $state('portal');
	let titulo = $state('');
	let subiendo = $state(false);
	/** @type {HTMLInputElement | undefined} */ let archivo = $state();

	async function cargar() {
		const { data } = await sb().from('person_documents').select('id, kind, title, path, file_name, size_bytes, uploaded_at, created_at').eq('person_id', personId).order('created_at', { ascending: false });
		docs = data ?? [];
	}
	onMount(cargar);

	/** @param {any} d */
	async function abrir(d) {
		const { data, error } = await sb().storage.from('documentos').createSignedUrl(d.path, 120);
		if (error || !data) { toast('No se pudo abrir el documento.'); return; }
		window.open(data.signedUrl, '_blank', 'noopener');
	}
	async function subir() {
		const f = archivo?.files?.[0];
		if (!f) { toast('Elige un archivo.'); return; }
		if (f.size > 15 * 1024 * 1024) { toast('El archivo pesa más de 15 MB.'); return; }
		subiendo = true;
		const limpio = f.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(-80);
		const path = `${personId}/equipo/${Date.now()}-${limpio}`;
		const up = await sb().storage.from('documentos').upload(path, f, { contentType: f.type || undefined });
		if (up.error) { subiendo = false; toast('No se pudo subir: ' + up.error.message); return; }
		const { data: u } = await sb().auth.getUser();
		const ins = await sb().from('person_documents').insert({ person_id: personId, kind: tipo, title: titulo.trim() || TIPOS[/** @type {keyof typeof TIPOS} */ (tipo)], path, file_name: f.name, size_bytes: f.size, uploaded_by: u.user?.id, uploaded_at: new Date().toISOString() });
		if (ins.error) { await sb().storage.from('documentos').remove([path]); subiendo = false; toast('No se pudo guardar: ' + ins.error.message); return; }
		await sb().from('person_events').insert({ person_id: personId, kind: 'document', summary: `Documento subido: ${titulo.trim() || TIPOS[/** @type {keyof typeof TIPOS} */ (tipo)]}.` });
		subiendo = false; titulo = ''; if (archivo) archivo.value = '';
		toast('Documento subido.');
		cargar();
	}
	const peso = (/** @type {number} */ b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
	const conArchivo = $derived(docs.filter((d) => d.path));
</script>

<div class="docs"><h6>Documentos</h6>
	{#each conArchivo as d (d.id)}
		<div class="fd-doc">
			<span class="tx"><b>{d.title}</b><small>{TIPOS[/** @type {keyof typeof TIPOS} */ (d.kind)]} · {d.file_name ?? ''}{d.size_bytes ? ` · ${peso(d.size_bytes)}` : ''} · {fmtYear.format(new Date(d.uploaded_at))}</small></span>
			<button class="btn ghost" onclick={() => abrir(d)}>Ver</button>
		</div>
	{:else}<p class="empty">Todavía no hay documentos.</p>{/each}
	{#if docs.some((d) => d.kind === 'pedido' && !d.path)}<p class="empty-note">Pendientes de que los suba el plantador: {docs.filter((d) => d.kind === 'pedido' && !d.path).map((d) => d.title).join(', ')}.</p>{/if}
	{#if admin}
		<div class="subir">
			<select class="field" bind:value={tipo} aria-label="Tipo de documento">{#each ['portal', 'informe', 'otro'] as k (k)}<option value={k}>{TIPOS[/** @type {keyof typeof TIPOS} */ (k)]}</option>{/each}</select>
			<input class="field" placeholder="Título (opcional)" aria-label="Título del documento" bind:value={titulo} />
			<input class="field" type="file" accept=".pdf,.doc,.docx,image/*" bind:this={archivo} aria-label="Archivo" />
			<button class="btn" disabled={subiendo} onclick={subir}>{subiendo ? 'Subiendo…' : 'Subir documento'}</button>
		</div>
		<p class="empty-note">Solo los ven administradores y evaluadores. El plantador nunca ve estos documentos.</p>
	{/if}
</div>

<style>
	.fd-doc { display: flex; gap: 10px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
	.fd-doc .tx { flex: 1; min-width: 0; display: grid; font-size: 13.5px; }
	.fd-doc small { color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
	.empty { font-size: 12.5px; color: var(--muted); font-style: italic; }
	.subir { display: grid; gap: 8px; margin-top: 10px; }
	.subir .field { width: 100%; font-size: 16px; }
	@media (min-width: 700px) { .subir { grid-template-columns: 1fr 1fr; } }
</style>
