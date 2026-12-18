<script>
	// Acciones de administrador sobre una ficha: próxima acción, etapa y datos.
	// La base vuelve a revisar el permiso (mover_etapa, registrar_accion, editar_ficha).
	import { tick } from 'svelte';
	import { sb } from '#lib/supabase-browser.js';
	import { STAGES, ASS_STEPS, OWNER, COUNTRY_REGION } from '#lib/catalog.js';
	import { toast } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ p: any, modo?: ''|'accion'|'etapa'|'datos', botones?: boolean, onCambio: () => Promise<void> | void }} */
	let { p, modo = $bindable(''), botones = true, onCambio } = $props();

	let guardando = $state(false);
	const hoyMas = (/** @type {number} */ d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
	const RESP = { coordinator: 'Coordinador (te toca a ti)', planter: 'Plantador', mentor: 'Mentor', evaluator: 'Evaluador', team: 'Otro del equipo' };

	// ---------- próxima acción ----------
	let hecha = $state(true);
	let nota = $state('');
	let siguiente = $state('');
	let responsable = $state('coordinator');
	let fecha = $state(hoyMas(4)); // §4.2: revisión de tareas en 4 días

	// ---------- etapa ----------
	let etapa = $state('rec');
	let paso = $state(1);
	let notaEtapa = $state('');

	// ---------- datos ----------
	const CAMPOS = /** @type {const} */ (['first_name', 'last_name', 'email', 'whatsapp', 'birth_date', 'personal_address', 'country', 'city',
		'church_name', 'sending_church', 'origin', 'mentor_name', 'spouse_name', 'spouse_email', 'spouse_phone']);
	/** @type {Record<string, string>} */
	let datos = $state({});
	// iglesia de la red: su nombre es de la iglesia (vale para todos sus pastores y viaja al Sheet y a Notion)
	let iglesia = $state('');

	/** @type {HTMLElement | undefined} */ let caja = $state();
	$effect(() => {
		if (!modo) return;
		// al abrir un formulario se carga con lo que tiene la ficha
		if (modo === 'accion') { hecha = !!p.next_action; nota = ''; siguiente = ''; responsable = 'coordinator'; fecha = hoyMas(4); }
		if (modo === 'etapa') { etapa = p.stage ?? 'rec'; paso = p.assessment_step ?? 1; notaEtapa = ''; }
		if (modo === 'datos') { datos = Object.fromEntries(CAMPOS.map((k) => [k, p[k] ?? ''])); iglesia = p.church?.name ?? ''; }
		tick().then(() => caja?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
	});

	/** @param {() => PromiseLike<{ error: any }>} f @param {string} ok */
	async function guardar(f, ok) {
		guardando = true;
		const { error } = await f();
		guardando = false;
		if (error) { toast(error.message); return; }
		toast(ok);
		modo = '';
		await onCambio();
	}

	function guardarAccion() {
		if (!siguiente.trim()) { toast(t('Escribe cuál es la próxima acción.')); return; }
		guardar(() => sb().rpc('registrar_accion', { p_person: p.id, p_hecha: hecha && !!p.next_action, p_nota: nota.trim() || null, p_siguiente: siguiente.trim(), p_responsable: responsable, p_fecha: fecha }),
			t('Guardado. Queda en el historial.'));
	}
	function guardarEtapa() {
		guardar(() => sb().rpc('mover_etapa', { p_person: p.id, p_stage: etapa, p_step: etapa === 'ass' ? Number(paso) : null, p_nota: notaEtapa.trim() || null }),
			t('Etapa cambiada. Llega al Sheet y a Notion en la próxima sincronización.'));
	}
	function guardarDatos() {
		/** @type {Record<string, string>} */
		const cambios = {};
		for (const k of CAMPOS) if ((datos[k] ?? '').trim() !== String(p[k] ?? '').trim()) cambios[k] = datos[k] ?? '';
		const nombreIglesia = iglesia.trim();
		const renombrar = !!p.church_id && !!nombreIglesia && nombreIglesia !== (p.church?.name ?? '');
		if (!Object.keys(cambios).length && !renombrar) { modo = ''; return; }
		if ('country' in cambios) {
			const r = COUNTRY_REGION[/** @type {keyof typeof COUNTRY_REGION} */ (cambios.country)];
			if (!r) { toast(t('Elige un país de la red.')); return; }
			cambios.region_id = r;
		}
		guardar(async () => {
			if (renombrar) {
				const { data, error } = await sb().from('churches').update({ name: nombreIglesia }).eq('id', p.church_id).select('id');
				if (error) return { error };
				if (!data?.length) return { error: { message: t('Solo el administrador puede cambiar el nombre de la iglesia.') } };
			}
			if (!Object.keys(cambios).length) return { error: null };
			return sb().rpc('editar_ficha', { p_person: p.id, p_datos: cambios });
		}, t('Datos guardados. Llegan al Sheet y a Notion en la próxima sincronización.'));
	}
</script>

{#if botones}
	<div class="fa-botones">
		<button class="btn" class:ghost={modo !== 'accion'} disabled={p.pipeline_status !== 'active'} onclick={() => (modo = modo === 'accion' ? '' : 'accion')}>{p.next_action ? t('Marcar hecho') : t('Cargar próxima acción')}</button>
		<button class="btn" class:ghost={modo !== 'etapa'} disabled={p.pipeline_status !== 'active'} onclick={() => (modo = modo === 'etapa' ? '' : 'etapa')}>{t('Mover de etapa')}</button>
		<button class="btn" class:ghost={modo !== 'datos'} onclick={() => (modo = modo === 'datos' ? '' : 'datos')}>{t('Editar datos')}</button>
	</div>
	{#if p.pipeline_status !== 'active'}<p class="empty-note">{t('Está fuera del pipeline: para cambiar su etapa o su próxima acción, primero devuélvela al pipeline (recuadro de arriba).')}</p>{/if}
{/if}

{#if modo}
	<div class="fa-form" bind:this={caja}>
		{#if modo === 'accion'}
			{#if p.next_action}
				<label class="fa-check"><input type="checkbox" bind:checked={hecha} /> {t('Marcar como hecha: «{a}»', { a: p.next_action })}</label>
			{/if}
			<label>{hecha && p.next_action ? t('¿Cómo salió? (opcional, queda en el historial)') : t('Nota (opcional, queda en el historial)')}
				<textarea class="field" rows="2" bind:value={nota} placeholder={t('Ej.: hablamos por WhatsApp; manda los formularios esta semana')}></textarea></label>
			<label>{t('Próxima acción')}<input class="field" type="text" bind:value={siguiente} placeholder={t('Ej.: Revisar sus formularios')} /></label>
			<div class="fa-dos">
				<label>{t('Responsable')}<select class="field" bind:value={responsable}>{#each Object.entries(RESP) as [k, txt] (k)}<option value={k}>{t(txt)}</option>{/each}</select></label>
				<label>{t('Fecha límite')}<input class="field" type="date" bind:value={fecha} /></label>
			</div>
			<div class="fa-fila"><button class="btn" disabled={guardando} onclick={guardarAccion}>{t('Guardar')}</button><button class="btn ghost" onclick={() => (modo = '')}>{t('Cancelar')}</button></div>
		{:else if modo === 'etapa'}
			<div class="fa-dos">
				<label>{t('Etapa')}<select class="field" bind:value={etapa}>{#each STAGES as s (s.id)}<option value={s.id}>{t(s.name)}</option>{/each}</select></label>
				{#if etapa === 'ass'}
					<label>{t('Paso')}<select class="field" bind:value={paso}>{#each ASS_STEPS as st, i (st)}<option value={i + 1}>{i + 1}. {t(st)}</option>{/each}</select></label>
				{/if}
			</div>
			<label>{t('Nota (opcional)')}<input class="field" type="text" bind:value={notaEtapa} placeholder={t('Ej.: aprobado en la evaluación de Guatemala')} /></label>
			<p class="empty-note">{t('Queda en el historial y, si va al Dashboard, cambia en el Sheet en la próxima sincronización. Para que salga del pipeline, usá «Registrar salida».')}</p>
			<div class="fa-fila"><button class="btn" disabled={guardando} onclick={guardarEtapa}>{t('Guardar etapa')}</button><button class="btn ghost" onclick={() => (modo = '')}>{t('Cancelar')}</button></div>
		{:else}
			<div class="fa-dos">
				<label>{t('Nombre')}<input class="field" bind:value={datos.first_name} /></label>
				<label>{t('Apellido')}<input class="field" bind:value={datos.last_name} /></label>
				<label>{t('Email')}<input class="field" type="email" bind:value={datos.email} /></label>
				<label>WhatsApp<input class="field" type="tel" bind:value={datos.whatsapp} /></label>
				<label>{t('País')}<select class="field" bind:value={datos.country}>{#each Object.keys(COUNTRY_REGION) as c (c)}<option value={c}>{t(c)}</option>{/each}</select></label>
				<label>{t('Ciudad')}<input class="field" bind:value={datos.city} /></label>
				<label>{t('Fecha de nacimiento')}<input class="field" type="date" bind:value={datos.birth_date} /></label>
				<label>Mentor<input class="field" bind:value={datos.mentor_name} /></label>
				{#if p.church_id}<label>{t('Nombre de la iglesia')}<input class="field" bind:value={iglesia} /></label>
				{:else}<label>{t('Iglesia (nombre)')}<input class="field" bind:value={datos.church_name} /></label>{/if}
				<label>{t('Iglesia que lo envía')}<input class="field" bind:value={datos.sending_church} /></label>
				<label>{t('Origen')}<input class="field" bind:value={datos.origin} placeholder={t('Conferencia, iglesia A29, web…')} /></label>
				<label>{t('Dirección personal')}<input class="field" bind:value={datos.personal_address} /></label>
				<label>{t('Esposa')}<input class="field" bind:value={datos.spouse_name} /></label>
				<label>{t('Email de la esposa')}<input class="field" type="email" bind:value={datos.spouse_email} /></label>
				<label>{t('Teléfono de la esposa')}<input class="field" type="tel" bind:value={datos.spouse_phone} /></label>
			</div>
			{#if p.church_id}<p class="empty-note">{t('Su iglesia es de la red: el nombre nuevo vale para todos sus pastores. La dirección se cambia en la ficha de la iglesia.')}</p>{/if}
			<div class="fa-fila"><button class="btn" disabled={guardando} onclick={guardarDatos}>{t('Guardar datos')}</button><button class="btn ghost" onclick={() => (modo = '')}>{t('Cancelar')}</button></div>
		{/if}
	</div>
{/if}

<style>
	.fa-botones { display: flex; flex-wrap: wrap; gap: 8px; }
	.fa-botones .btn:disabled { opacity: .45; cursor: default; }
	.fa-form { display: grid; gap: 10px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); }
	.fa-form label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.fa-form .field { width: 100%; }
	.fa-form textarea { resize: vertical; font: inherit; }
	.fa-check { display: flex !important; align-items: center; gap: 8px; font-size: 13px !important; color: var(--ink) !important; }
	.fa-dos { display: grid; grid-template-columns: 1fr; gap: 10px; }
	.fa-fila { display: flex; flex-wrap: wrap; gap: 8px; }
	@media (min-width: 560px) { .fa-dos { grid-template-columns: 1fr 1fr; } }
</style>
