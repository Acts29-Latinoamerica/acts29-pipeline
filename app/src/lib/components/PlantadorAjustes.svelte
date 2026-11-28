<script>
	// Lo que el administrador ajusta de la vista de un plantador (§7): acceso a la app,
	// documentos que se le piden y lo que se comparte si no fue recomendado o está en pausa.
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';

	/** @type {{ p: any, docs: any[], crecimiento?: string[], onCambio: () => void }} */
	let { p, docs, crecimiento = [], onCambio } = $props();

	let ocupado = $state(false);
	let nuevoDoc = $state('');
	const SUGERIDOS = ['Carta de recomendación de tu pastor', 'Foto para tu ficha', 'Plan de la plantación', 'Presupuesto de la plantación'];
	const fuera = $derived(p.pipeline_status === 'paused' || p.pipeline_status === 'not_recommended');
	let areas = $state('');
	let nota = $state('');
	$effect(() => { areas = (p.shared_growth ?? []).join('\n'); nota = p.planter_note ?? ''; });

	async function invitar() {
		ocupado = true;
		const { data, error } = await sb().rpc('invitar_plantador', { p_person: p.id });
		ocupado = false;
		if (error) { toast(error.message); return; }
		toast(data === 'vinculada' ? 'Listo: ya tiene acceso con su cuenta.' : `Invitación creada para ${p.email}. Mándale el email «Tu acceso a la app» desde Email tipo en su ficha.`);
		onCambio();
	}
	/** @param {string} t */
	async function pedir(t) {
		const title = t.trim();
		if (!title) return;
		ocupado = true;
		const { error } = await sb().from('person_documents').insert({ person_id: p.id, kind: 'pedido', title });
		ocupado = false;
		if (error) { toast('No se pudo pedir: ' + error.message); return; }
		nuevoDoc = '';
		toast(`Pedido: «${title}». Lo ve en su vista.`);
		onCambio();
	}
	/** @param {any} d */
	async function quitar(d) {
		const { error } = await sb().from('person_documents').delete().eq('id', d.id);
		if (error) { toast(error.message); return; }
		onCambio();
	}
	async function guardarCompartido() {
		ocupado = true;
		const shared_growth = areas.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12);
		const { error } = await sb().from('people').update({ shared_growth, planter_note: nota.trim() || null }).eq('id', p.id);
		ocupado = false;
		if (error) { toast(error.message); return; }
		toast('Guardado. Es lo que ve en su vista.');
		onCambio();
	}
</script>

<div class="aj">
	<div class="box"><h5>Acceso a la app</h5>
		{#if p.user_id}<p class="ok">✓ Tiene acceso con su cuenta.</p>
		{:else if !p.email}<p class="empty-note">No tiene email cargado: cárgalo en su ficha (Editar datos) para invitarlo.</p>
		{:else}
			<p class="empty-note">Todavía no entró. Al invitarlo, puede entrar con {p.email} (con Google o con un link por email).</p>
			<button class="btn" disabled={ocupado} onclick={invitar}>Invitar a la app</button>
		{/if}
	</div>

	<div class="box"><h5>Documentos que se le piden</h5>
		{#each docs as d (d.id)}
			<div class="prow"><span>{d.title}</span><span>{#if d.uploaded_at}<span class="chip apg">Recibido</span>{:else}<span class="chip soon">Pendiente</span> <button class="link chico" onclick={() => quitar(d)}>Quitar</button>{/if}</span></div>
		{:else}<p class="empty-note">No se le pidió ningún documento.</p>{/each}
		<div class="sug">{#each SUGERIDOS.filter((s) => !docs.some((d) => d.title === s)) as s (s)}<button class="chip-t" disabled={ocupado} onclick={() => pedir(s)}>＋ {s}</button>{/each}</div>
		<form class="fila" onsubmit={(e) => { e.preventDefault(); pedir(nuevoDoc); }}>
			<input class="field" placeholder="Otro documento" aria-label="Otro documento para pedir" bind:value={nuevoDoc} />
			<button class="btn ghost" disabled={ocupado || !nuevoDoc.trim()}>Pedir</button>
		</form>
	</div>

	{#if fuera}
		<div class="box"><h5>Lo que ve sobre su evaluación</h5>
			<label>Mensaje pastoral (si lo dejas vacío, ve el texto de siempre)<textarea class="field" rows="4" bind:value={nota}></textarea></label>
			<label>Áreas de crecimiento que compartes con él (una por línea)<textarea class="field" rows="4" bind:value={areas}></textarea></label>
			{#if crecimiento.length && !areas.trim()}<button class="link chico" onclick={() => (areas = crecimiento.join('\n'))}>Partir de las áreas de crecimiento de su ficha (revísalas antes)</button>{/if}
			<p class="empty-note">Nunca ve el informe, las notas internas ni las red flags.</p>
			<button class="btn" disabled={ocupado} onclick={guardarCompartido}>Guardar</button>
		</div>
	{/if}
</div>

<style>
	.aj { display: grid; gap: 14px; }
	.aj label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.aj textarea { resize: vertical; font: inherit; font-size: 16px; }
	.ok { color: var(--ok); font-weight: 700; font-size: 14px; }
	.sug { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
	.fila { display: flex; gap: 8px; }
	.fila .field { flex: 1; min-width: 0; }
	.box { display: grid; gap: 8px; }
	.link.chico { font-size: 12.5px; color: var(--muted); text-decoration: underline; justify-self: start; }
</style>
