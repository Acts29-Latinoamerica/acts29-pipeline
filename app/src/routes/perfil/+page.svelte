<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { RG, MEMBER_TYPES } from '#lib/catalog.js';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import AddressEditor from '#lib/components/AddressEditor.svelte';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	const p = $derived(data.p);
	const c = $derived(p?.church ?? null);
	/** @type {{ name: string, age: number | string | null }[]} */
	let hijos = $state([]);
	let sucio = $state(false);
	let guardando = $state(false);
	let dir = $state(false);
	/** @type {HTMLFormElement | undefined} */ let formEl = $state();
	$effect(() => { hijos = (p?.children ?? []).map((/** @type {any} */ h) => ({ name: h.name ?? '', age: h.age ?? '' })); sucio = false; });

	const REDES_P = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['linkedin', 'LinkedIn'], ['otra', 'Otra red']];
	const REDES_C = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['otra', 'Otra red']];
	const tipo = $derived(MEMBER_TYPES.find((t) => t.id === c?.kind));
	const guardarDir = (/** @type {any} */ patch) => sb().rpc('mi_direccion_iglesia', { p_texto: patch.address_text, p_lat: patch.address_lat, p_lng: patch.address_lng, p_place: patch.address_place_id });
	const enviar = () => { guardando = true; return async (/** @type {any} */ { update, result }) => { await update({ reset: false }); guardando = false; if (result.type === 'success') { sucio = false; toast(result.data?.ok ?? 'Guardado.'); } }; };
	function descartar() { formEl?.reset(); hijos = (p?.children ?? []).map((/** @type {any} */ h) => ({ name: h.name ?? '', age: h.age ?? '' })); sucio = false; }
</script>

<svelte:head><title>Mi perfil · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv mp">
		<div class="eyebrow">Tu perfil en la red</div>
		<h1 class="bebas">Mi perfil</h1>
		{#if !p}
			<p class="p-sub">Tu cuenta todavía no está vinculada a una ficha de pastor. Escríbele al coordinador para que la vincule.</p>
		{:else}
			<p class="p-sub">Mantén al día tus datos y los de tu iglesia. Los cambios se aplican al momento y el equipo recibe un aviso. El email de tu cuenta ({data.email}) no se cambia acá.</p>
			{#if data.otros.length}<p class="mp-comp">Compartes esta iglesia con <b>{data.otros.join(', ')}</b>: los datos de la iglesia son de todos; los tuyos y los de tu familia, solo tuyos.</p>{/if}
			{#if form?.error}<p class="mp-aviso mal" role="alert">{form.error}</p>{/if}

			<form method="POST" action="?/guardar" bind:this={formEl} use:enhance={enviar} oninput={() => (sucio = true)}>
				{#if c}<input type="hidden" name="tiene_iglesia" value="1" />{/if}
				<div class="mp-caja"><h2>Tus datos</h2>
					<div class="mp-grid">
						<div class="fld"><label for="mp-fn">Nombre</label><input id="mp-fn" name="first_name" value={p.first_name} required maxlength="80" /></div>
						<div class="fld"><label for="mp-ln">Apellido</label><input id="mp-ln" name="last_name" value={p.last_name} required maxlength="80" /></div>
						<div class="fld"><label for="mp-wa">WhatsApp</label><input id="mp-wa" name="whatsapp" type="tel" value={p.whatsapp ?? ''} placeholder="+598 99 123 456" /></div>
						<div class="fld"><label for="mp-bd">Fecha de nacimiento</label><input id="mp-bd" name="birth_date" type="date" value={p.birth_date ?? ''} /></div>
						<div class="fld span2"><label for="mp-ad">Dirección personal</label><input id="mp-ad" name="personal_address" value={p.personal_address ?? ''} maxlength="300" /></div>
					</div>
				</div>

				<div class="mp-caja"><h2>Familia</h2>
					<div class="mp-grid">
						<div class="fld"><label for="mp-sn">Esposa</label><input id="mp-sn" name="spouse_name" value={p.spouse_name ?? ''} maxlength="120" /></div>
						<div class="fld"><label for="mp-se">Email de tu esposa</label><input id="mp-se" name="spouse_email" type="email" value={p.spouse_email ?? ''} /></div>
						<div class="fld"><label for="mp-sp">Teléfono de tu esposa</label><input id="mp-sp" name="spouse_phone" type="tel" value={p.spouse_phone ?? ''} /></div>
					</div>
					<h3 class="mp-sub">Hijos</h3>
					{#each hijos as h, i (i)}
						<div class="mp-hijo">
							<div class="fld"><label for="mp-h{i}">Nombre</label><input id="mp-h{i}" name="hijo_nombre" bind:value={h.name} maxlength="80" /></div>
							<div class="fld mp-edad"><label for="mp-e{i}">Edad</label><input id="mp-e{i}" name="hijo_edad" type="number" min="0" max="60" inputmode="numeric" bind:value={h.age} /></div>
							<button type="button" class="mp-link" onclick={() => { hijos.splice(i, 1); sucio = true; }}>Quitar</button>
						</div>
					{:else}<p class="g-note">Sin hijos cargados.</p>{/each}
					<button type="button" class="mp-link" onclick={() => { hijos.push({ name: '', age: '' }); sucio = true; }}>＋ Agregar hijo o hija</button>
				</div>

				{#if c}
					<div class="mp-caja"><h2>Tu iglesia{#if tipo} <span class="chip" style="margin-left:6px">{tipo.one} · miembro de pacto</span>{/if}</h2>
						<div class="mp-grid">
							<div class="fld span2"><label for="mp-cn">Nombre de la iglesia</label><input id="mp-cn" name="c_name" value={c.name} required maxlength="160" /></div>
							<div class="fld"><label for="mp-cc">Ciudad</label><input id="mp-cc" name="c_city" value={c.city} maxlength="80" /></div>
							<div class="fld"><label for="mp-ct">Teléfono</label><input id="mp-ct" name="c_phone" type="tel" value={c.phone ?? ''} /></div>
							<div class="fld"><label for="mp-cw">Sitio web</label><input id="mp-cw" name="c_website" value={c.website ?? ''} placeholder="https://" /></div>
							<div class="fld"><label for="mp-ch">Horario de reuniones</label><input id="mp-ch" name="c_schedule" value={c.meeting_schedule ?? ''} placeholder="Domingos 10:30" /></div>
							<div class="fld"><label for="mp-ca">Asistencia promedio</label><input id="mp-ca" name="c_attendance" type="number" min="0" inputmode="numeric" value={c.avg_attendance ?? ''} /></div>
							<div class="fld"><label for="mp-ce">Cantidad de ancianos</label><input id="mp-ce" name="c_elders" type="number" min="0" inputmode="numeric" value={c.elders_count ?? ''} /></div>
						</div>
						<div class="mp-dir">
							<div><span class="mp-lbl">Dirección</span>
								{#if c.address_text}<span>{c.address_text}{c.address_lat != null ? ' ✓ en el mapa' : ' · sin ubicar en el mapa'}</span>{:else}<span class="g-note">Sin dirección cargada</span>{/if}</div>
							<button type="button" class="btn ghost" onclick={() => (dir = true)}>{c.address_text ? 'Cambiar la dirección' : 'Cargar la dirección'}</button>
						</div>
						<p class="g-note" style="margin:6px 0 0">País y región ({c.country} · {RG[c.region_id]?.name}) los define el equipo.</p>
					</div>
				{/if}

				<div class="mp-caja"><h2>Redes</h2>
					<h3 class="mp-sub">Tuyas</h3>
					<div class="mp-grid">{#each REDES_P as [k, n] (k)}<div class="fld"><label for="mp-p{k}">{n}</label><input id="mp-p{k}" name="p_{k}" value={p.social?.[k] ?? ''} placeholder="Usuario o enlace" /></div>{/each}</div>
					{#if c}
						<h3 class="mp-sub">De la iglesia</h3>
						<div class="mp-grid">{#each REDES_C as [k, n] (k)}<div class="fld"><label for="mp-c{k}">{n}</label><input id="mp-c{k}" name="c_{k}" value={c.social?.[k] ?? ''} placeholder="Usuario o enlace" /></div>{/each}</div>
					{/if}
				</div>

				<div class="mp-barra" class:activa={sucio}>
					<span>{sucio ? 'Tienes cambios sin guardar' : 'Todo guardado'}</span>
					<button type="button" class="btn ghost" disabled={!sucio || guardando} onclick={descartar}>Descartar</button>
					<button class="btn" disabled={!sucio || guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
				</div>
			</form>
		{/if}
	</div>
</section>

{#if dir && c}
	<AddressEditor church={c} guardar={guardarDir} nota="La dirección es de la iglesia: la ven también los otros pastores y aparece en el mapa de la red."
		onclose={() => (dir = false)} onsaved={() => { dir = false; invalidateAll(); }} />
{/if}

<style>
	.mp { max-width: 760px; padding-bottom: 120px; }
	.mp h1 { font-size: 52px; line-height: 1; margin: 6px 0 8px; }
	.mp-caja { border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; margin-top: 14px; background: rgba(0, 26, 41, .35); }
	.mp-caja h2 { font-size: 15px; margin-bottom: 12px; display: flex; align-items: center; flex-wrap: wrap; }
	.mp-sub { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin: 16px 0 8px; }
	.mp-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
	.mp-grid :global(input), .mp-hijo :global(input) { font-size: 16px; }
	.mp-hijo { display: flex; gap: 10px; align-items: flex-end; margin-bottom: 8px; }
	.mp-hijo .fld:first-child { flex: 1; min-width: 0; }
	.mp-edad { width: 90px; }
	.mp-link { font-size: 12.5px; color: var(--gold-2); text-decoration: underline; min-height: 40px; }
	.mp-dir { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 13.5px; }
	.mp-dir > div { display: grid; gap: 2px; }
	.mp-lbl { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
	.mp-comp { font-size: 13.5px; padding: 10px 14px; border-radius: 12px; border: 1px solid var(--line-2); background: rgba(189, 149, 85, .08); margin-top: 10px; }
	.mp-aviso { padding: 10px 14px; border-radius: 12px; border: 1px solid var(--line); margin-top: 10px; font-size: 14px; }
	.mp-aviso.mal { border-color: rgba(240, 122, 107, .4); background: rgba(240, 122, 107, .08); }
	/* §13: la barra «Descartar / Guardar cambios» queda siempre visible, arriba del menú en el celular */
	.mp-barra { position: sticky; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 5; display: flex; gap: 8px; align-items: center; margin-top: 16px; padding: 8px 10px; border-radius: 16px; border: 1px solid var(--line-2); background: rgba(0, 26, 41, .92); backdrop-filter: blur(6px); }
	.mp-barra span { flex: 1; font-size: 13px; color: var(--muted); min-width: 140px; }
	.mp-barra.activa span { color: var(--gold-2); font-weight: 700; }
	.mp-barra .btn:disabled { opacity: .5; }
	@media (max-width: 900px) { .mp-barra { bottom: calc(84px + env(safe-area-inset-bottom, 0px)); } }
	@media (max-width: 480px) { .mp-barra span { display: none; } .mp-barra .btn { flex: 1; } }
	@media (min-width: 640px) { .mp-grid { grid-template-columns: 1fr 1fr; } }
</style>
