<script>
	// §7: lo que ve el plantador. Solo lo suyo: etapa, próximo paso, formularios, su iglesia,
	// documentos que se le pidieron, agenda y mensajes. Nunca notas internas, informes ni red flags.
	// Con `equipo` es la vista previa que ve un administrador (puede escribirle, no subir por él).
	import { STAGES, ST, ASS_STEPS, FORMS, FORM_LBL } from '#lib/catalog.js';
	import { D, fmtYear, initials } from '#lib/format.js';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { LINKS } from '#lib/emails-ficha.js';
	import Conversacion from './Conversacion.svelte';
	import AddressEditor from './AddressEditor.svelte';

	/**
	 * @type {{ p: any, forms: any[], docs: any[], equipo?: boolean, coordinador?: string, cuenta?: string,
	 *   onCambio?: () => void, onLeido?: () => void }}
	 */
	let { p, forms, docs, equipo = false, coordinador = 'Facundo', cuenta = '', onCambio, onLeido } = $props();

	const FUERA = $derived(p.pipeline_status === 'paused' || p.pipeline_status === 'not_recommended');
	const idx = $derived(p.stage ? STAGES.findIndex((s) => s.id === p.stage) : -1);
	const suyo = $derived(p.action_owner === 'planter' && !!p.next_action);
	const iglesia = $derived(p.church ?? null);
	const nombreIglesia = $derived(iglesia?.name ?? p.church_name ?? '');
	const FCLS = { pending: '', following: 'soon', approved: 'apg' };
	const formsOrden = $derived(FORMS.map((f) => forms.find((x) => x.form === f)).filter(Boolean));

	let editandoDir = $state(false);
	let subiendo = $state(/** @type {number | null} */ (null));

	/** @param {any} d @param {Event} e */
	async function subir(d, e) {
		const inp = /** @type {HTMLInputElement} */ (e.currentTarget);
		const f = inp.files?.[0];
		inp.value = '';
		if (!f) return;
		if (f.size > 15 * 1024 * 1024) { toast('El archivo pesa más de 15 MB. Prueba con uno más liviano.'); return; }
		subiendo = d.id;
		const limpio = f.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(-80);
		const path = `${p.id}/${d.id}-${Date.now()}-${limpio}`;
		const up = await sb().storage.from('documentos').upload(path, f, { contentType: f.type || undefined });
		if (up.error) { subiendo = null; toast('No se pudo subir el archivo: ' + up.error.message); return; }
		const { error } = await sb().rpc('entregar_documento', { p_doc: d.id, p_path: path, p_nombre: f.name, p_tamano: f.size });
		subiendo = null;
		if (error) { toast('No se pudo guardar: ' + error.message); return; }
		toast('¡Gracias! Recibimos tu documento.');
		onCambio?.();
	}
	/** @param {any} patch */
	const guardarDir = (patch) => sb().rpc('mi_direccion_iglesia', { p_texto: patch.address_text, p_lat: patch.address_lat, p_lng: patch.address_lng, p_place: patch.address_place_id });
</script>

<div class="phone">
	<div class="ph-top"><img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" /><span class="me" style="display:grid">{initials(p)}</span></div>
	<h2 class="bebas ph-hi">Hola, <em>{p.first_name}</em></h2>

	{#if FUERA}
		<div class="pcard hl"><h5>Sobre tu evaluación</h5>
			{#if p.planter_note}<p class="txt">{p.planter_note}</p>
			{:else}
				<p class="txt">Gracias por caminar este proceso con nosotros, {p.first_name}. Después de orar y conversar como equipo, creemos que todavía no es el momento de plantar como parte de Acts 29. No es un «no» a tu llamado ni a tu ministerio: queremos seguir acompañándote.</p>
			{/if}
			<p class="verse">«Yo planté, Apolos regó, pero Dios ha dado el crecimiento» (1 Corintios 3:6 NBLA).</p>
		</div>
		{#if p.shared_growth?.length || p.reevaluation_date}
			<div class="pcard"><h5>Áreas para seguir creciendo</h5>
				{#if p.shared_growth?.length}<ul class="lista">{#each p.shared_growth as g}<li>{g}</li>{/each}</ul>{/if}
				{#if p.reevaluation_date}<div class="prow" style="margin-top:8px"><span>Podrías volver a evaluarte desde</span><b>{fmtYear.format(/** @type {Date} */ (D(p.reevaluation_date)))}</b></div>{/if}
			</div>
		{/if}
	{:else if p.pipeline_status !== 'active' || !p.stage}
		<div class="pcard"><h5>Tu proceso</h5><p class="txt">Por ahora no tienes pasos pendientes en el proceso de evaluación. Si tienes una duda, escríbele a {coordinador}.</p></div>
	{:else}
		<div class="pcard"><h5>Tu camino</h5>
			<div class="mt" aria-hidden="true">{#each STAGES as s, i (s.id)}<span class={i < idx ? 'on' : i === idx ? 'now' : ''}></span>{/each}</div>
			<div class="mt-l"><span>Etapa: <b>{ST[p.stage].name}</b></span><span>{p.stage === 'ass' ? `Paso ${p.assessment_step ?? 1} de 3 · ${ASS_STEPS[(p.assessment_step ?? 1) - 1]}` : ''}</span></div>
		</div>
		<div class="pcard hl"><h5>Tu próximo paso</h5>
			{#if suyo}
				<div class="big">{p.next_action}</div>
				{#if p.due_date}<div class="cuando">Para el {fmtYear.format(/** @type {Date} */ (D(p.due_date)))}</div>{/if}
			{:else}
				<div class="big">{coordinador} está revisando tu proceso. Te avisaremos cuando haya un nuevo paso.</div>
			{/if}
		</div>
		{#if p.stage === 'c1' && p.recommendation_conditions}
			<div class="pcard"><h5>Tus condiciones</h5><p class="txt">{p.recommendation_conditions}</p></div>
		{/if}
		{#if p.stage === 'ass' && formsOrden.length}
			<div class="pcard"><h5>Tus formularios</h5>
				{#each formsOrden as f (f.form)}<div class="prow"><span>{f.form}</span><span class="chip {FCLS[/** @type {keyof typeof FCLS} */ (f.status)]}">{FORM_LBL[/** @type {keyof typeof FORM_LBL} */ (f.status)]}</span></div>{/each}
			</div>
		{/if}
		<div class="pcard"><h5>Tu iglesia</h5>
			<div class="prow"><span>{nombreIglesia || 'Tu plantación'}</span><span class="muted">{p.city}, {p.country}</span></div>
			<div class="prow"><span>Dónde se reúnen</span>
				{#if iglesia?.address_text}<span class="muted" style="text-align:right">{iglesia.address_text}{iglesia.address_lat != null ? ' ✓' : ''}</span>{:else}<span class="muted">Sin lugar todavía</span>{/if}
			</div>
			{#if !equipo}<button class="btn ghost" style="margin-top:8px" onclick={() => (editandoDir = true)}>{iglesia?.address_text ? 'Cambiar la dirección' : 'Cargar dónde se reúnen'}</button>{/if}
		</div>
	{/if}

	{#if docs.length}
		<div class="pcard"><h5>Documentos que te pedimos</h5>
			{#each docs as d (d.id)}
				<div class="prow"><span>{d.title}</span>
					{#if d.uploaded_at}<span class="chip apg">Recibido</span>
					{:else if equipo}<span class="chip soon">Pendiente</span>
					{:else}<label class="btn ghost subir">{subiendo === d.id ? 'Subiendo…' : 'Subir'}<input type="file" hidden accept=".pdf,.doc,.docx,image/*" disabled={subiendo !== null} onchange={(e) => subir(d, e)} /></label>{/if}
				</div>
			{/each}
		</div>
	{/if}

	<a class="btn ghost agenda" href={LINKS.agenda} target="_blank" rel="noopener">Agendar una reunión con {coordinador}</a>

	<div class="pcard"><h5>Mensajes con {equipo ? p.first_name : coordinador}</h5>
		<Conversacion personId={p.id} {equipo} plantador={{ first_name: p.first_name, email: p.email }} {coordinador} {cuenta} {onLeido} />
	</div>
</div>

{#if editandoDir}
	<AddressEditor church={{ id: iglesia?.id ?? 0, name: nombreIglesia || 'Tu iglesia', kind: iglesia?.kind ?? null, city: p.city, country: p.country, address_text: iglesia?.address_text ?? '', address_lat: iglesia?.address_lat ?? null }}
		guardar={guardarDir} nota="Escribe la dirección donde se reúnen y elígela de la lista. Así tu iglesia aparece en el mapa de la red."
		onclose={() => (editandoDir = false)} onsaved={() => { editandoDir = false; onCambio?.(); }} />
{/if}

<style>
	.txt { font-size: 14.5px; line-height: 1.6; }
	.phone :global(.mt-l) { flex-direction: column; gap: 3px; font-size: 12.5px; }
	.lista { padding-left: 18px; font-size: 14px; line-height: 1.6; }
	.cuando { margin-top: 8px; font-size: 13px; color: var(--gold-2); }
	.muted { color: var(--muted); font-size: 13px; }
	.subir { padding: 7px 12px; font-size: 12px; cursor: pointer; min-height: 36px; display: inline-flex; align-items: center; }
	.agenda { text-align: center; text-decoration: none; }
	.phone .me { width: 36px; height: 36px; border-radius: 50%; place-items: center; background: var(--gold); color: var(--deep); font-weight: 800; font-size: 13px; }
</style>
