<script>
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { REGIONS, RG } from '#lib/catalog.js';
	import { rangeTxt } from '#lib/format.js';
	import { CATEGORIAS, CAT, usd as usdLang } from '#lib/presupuesto.js';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { t, lang, loc } from '#lib/i18n.svelte.js';

	const usd = (/** @type {number} */ n) => usdLang(n, lang());
	const rn = (/** @type {string} */ id) => t(RG[id]?.name ?? '');

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	let foco = $state('all');
	let editar = $state(false);
	let nuevo = $state(false);
	let ocupado = $state(false);
	const lider = $derived(!data.admin && data.regiones.length ? data.regiones : null);
	const regs = $derived(lider ? REGIONS.filter((r) => lider.includes(r.id)) : REGIONS);
	$effect(() => { if (lider && lider.length === 1) foco = lider[0]; });

	const gastado = (/** @type {string} */ r) => data.gastos.filter((g) => g.region_id === r).reduce((s, g) => s + g.amount_usd, 0);
	const totB = $derived(regs.reduce((s, r) => s + (data.presupuesto[r.id] ?? 0), 0));
	const totS = $derived(data.gastos.reduce((s, g) => s + g.amount_usd, 0));
	const alcance = $derived(data.gastos.filter((g) => foco === 'all' || g.region_id === foco));
	const porCat = $derived(CATEGORIAS.map((c) => ({ ...c, v: alcance.filter((g) => g.category === c.id).reduce((s, g) => s + g.amount_usd, 0) })).filter((c) => c.v));
	const sumCat = $derived(porCat.reduce((s, c) => s + c.v, 0));
	const cls = (/** @type {number} */ p) => (p > 1 ? 'over' : p > 0.85 ? 'warn' : '');
	const actividad = (/** @type {number | null} */ id) => data.actividades.find((a) => a.id === id) ?? null;

	/** gastos agrupados por evento, con lo que le quedó a la región después */
	const eventos = $derived.by(() => {
		/** @type {Record<string, number>} */
		const saldo = Object.fromEntries(REGIONS.map((r) => [r.id, data.presupuesto[r.id] ?? 0]));
		/** @type {Map<string, any>} */
		const g = new Map();
		for (const x of [...data.gastos].sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.id - b.id)) {
			saldo[x.region_id] -= x.amount_usd;
			const k = `${x.region_id}|${x.activity_id ?? 'general'}`;
			const e = g.get(k) ?? /** @type {any} */ ({ rid: x.region_id, act: actividad(x.activity_id), lista: [], fecha: x.spent_on, total: 0, queda: 0 });
			e.lista.push(x); e.total += x.amount_usd; e.fecha = x.spent_on; e.queda = saldo[x.region_id];
			g.set(k, e);
		}
		return [...g.values()].filter((e) => foco === 'all' || e.rid === foco).sort((a, b) => b.fecha.localeCompare(a.fecha));
	});

	/** @param {any} x */
	async function verRecibo(x) {
		const { data: u, error } = await sb().storage.from('recibos').createSignedUrl(x.receipt_path, 120);
		if (error || !u) { toast(t('No se pudo abrir el recibo.')); return; }
		window.open(u.signedUrl, '_blank', 'noopener');
	}

	// ---------- registrar gasto ----------
	let gRegion = $state('');
	let gActividad = $state('');
	let gFecha = $state(new Date().toISOString().slice(0, 10));
	/** @type {HTMLInputElement | undefined} */ let gArchivo = $state();
	let gNombre = $state('');
	let reciboPath = $state('');
	let reciboNombre = $state('');
	/** @type {HTMLFormElement | undefined} */ let formGasto = $state();
	const actsRegion = $derived(data.actividades.filter((a) => a.region_id === gRegion));
	function abrirNuevo() { gRegion = foco !== 'all' ? foco : regs[0]?.id ?? 'mex'; gActividad = ''; gNombre = ''; reciboPath = ''; nuevo = true; }
	/** sube el recibo (si hay) y después manda el formulario */
	async function guardarGasto() {
		if (!formGasto?.reportValidity()) return;
		const f = gArchivo?.files?.[0];
		ocupado = true;
		if (f) {
			if (f.size > 10 * 1024 * 1024) { ocupado = false; toast(t('El recibo pesa más de 10 MB.')); return; }
			const limpio = f.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(-60);
			const path = `${gRegion}/${gFecha.slice(0, 4)}/${Date.now()}-${limpio}`;
			const up = await sb().storage.from('recibos').upload(path, f, { contentType: f.type || undefined });
			if (up.error) { ocupado = false; toast(t('No se pudo subir el recibo: {e}', { e: up.error.message })); return; }
			reciboPath = path; reciboNombre = f.name;
		} else { reciboPath = ''; reciboNombre = ''; }
		await Promise.resolve();
		formGasto?.requestSubmit();
	}
	const alGuardarGasto = () => async (/** @type {any} */ { result, update }) => {
		ocupado = false;
		if (result.type === 'failure') { toast(result.data?.error ?? t('No se pudo guardar.')); return; }
		await update({ reset: false });
		nuevo = false;
		const y = result.data?.anio;
		if (y && y !== data.anio) goto(`?anio=${y}`, { reset: false });
		toast(t('Gasto registrado. A {region} le quedan {monto} en {anio}.', { region: rn(gRegion), monto: usd((data.presupuesto[gRegion] ?? 0) - gastado(gRegion)), anio: data.anio }));
	};
	const simple = () => { ocupado = true; return async (/** @type {any} */ { update, result }) => { ocupado = false; await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else { editar = false; if (result.data?.ok) toast(result.data.ok); } }; };

	onMount(() => {
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape' && (editar || nuevo)) { e.stopImmediatePropagation(); editar = false; nuevo = false; } };
		addEventListener('keydown', esc, true);
		return () => removeEventListener('keydown', esc, true);
	});
</script>

<svelte:head><title>{t('Presupuesto')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div><div class="eyebrow">{t('Gestión')}</div><h1 class="bebas">{t('Presupuesto')}</h1></div>
			<div class="pv-tools">
				<div class="years" role="group" aria-label={t('Año')} style="margin:0">{#each data.anios as y (y)}<button type="button" aria-pressed={y === data.anio} onclick={() => goto(`?anio=${y}`, { reset: false })}>{y}</button>{/each}</div>
				{#if data.admin}<button class="btn ghost" type="button" onclick={() => (editar = true)}>{t('Editar presupuesto')}<span class="l-long">&nbsp;{t('anual')}</span></button>{/if}
				{#if data.admin || data.regiones.length}<button class="btn" type="button" onclick={abrirNuevo}>＋ {t('Registrar gasto')}</button>{/if}
			</div>
		</div>

		{#if lider}<div class="role-banner">{lider.length === 1 ? t('Ves el presupuesto asignado a tu región, {region}, y registras lo que gastan en sus eventos y actividades, con su recibo.', { region: rn(lider[0]) }) : t('Ves el presupuesto asignado a tus regiones, y registras lo que gastan en sus eventos y actividades, con su recibo.')}</div>{/if}

		<div class="ac-sum">
			<div><b>{usd(totB)}</b>{lider ? t('presupuesto {anio}', { anio: data.anio }) : t('presupuesto {anio} de la red', { anio: data.anio })}</div>
			<div><b>{usd(totS)}</b>{t('gastado')}</div>
			<div><b style="color:{totB - totS < 0 ? 'var(--danger)' : 'var(--gold-2)'}">{usd(totB - totS)}</b>{t('disponible')}</div>
			<div><b>{totB ? Math.round((100 * totS) / totB) : 0}%</b>{t('usado')}</div>
		</div>
		{#if !totB && data.admin}<p class="g-note">{t('Todavía no hay presupuesto cargado para {anio}. Cárgalo con «Editar presupuesto».', { anio: data.anio })}</p>{/if}

		<div class="sec2"><h3>{lider ? t('Tu región') : t('Por región')}</h3>{#if !lider}<small>{t('Toca una región para ver solo sus gastos')}</small>{/if}</div>
		<div class="bg-regions">
			{#each regs as r, i (r.id)}
				{@const b = data.presupuesto[r.id] ?? 0}
				{@const s = gastado(r.id)}
				{@const p = b ? s / b : s ? 2 : 0}
				{@const nEv = new Set(data.gastos.filter((g) => g.region_id === r.id).map((g) => g.activity_id ?? 'g')).size}
				<button type="button" class="bg-card" aria-pressed={foco === r.id} style="--c:{r.color};animation-delay:{i * 50}ms" onclick={() => { if (!lider) foco = foco === r.id ? 'all' : r.id; }}>
					<div class="nm"><i class="rdot" style="background:{r.color}"></i>{t(r.name)}</div>
					<div class="lbl">{t('Disponible')}</div><div class="big" class:neg={b - s < 0}>{usd(b - s)}</div>
					<div class="meter"><i class={cls(p)} style="width:{Math.min(100, p * 100)}%"></i></div>
					<div class="row"><span>{t('Gastado')} <b>{usd(s)}</b></span><span>{t('de')} <b>{usd(b)}</b></span></div>
					<div class="row" style="margin-top:4px"><span>{nEv === 1 ? t('1 evento con gastos') : t('{n} eventos con gastos', { n: nEv })}</span><span>{b ? Math.round(p * 100) : 0}%</span></div>
				</button>
			{/each}
		</div>

		<div class="box" style="margin-bottom:22px"><h5>{foco === 'all' ? t('En qué se gastó · toda la red') : t('En qué se gastó · {region}', { region: rn(foco) })}{#if foco !== 'all' && !lider} <button type="button" class="chip fp" style="margin-left:8px" onclick={() => (foco = 'all')}>{t('Ver toda la red')}</button>{/if}</h5>
			{#if sumCat}
				<div class="stack">{#each porCat as c (c.id)}<i style="background:{c.hex};width:{(100 * c.v) / sumCat}%" title={t(c.n)}></i>{/each}</div>
				<div class="legend2">{#each porCat as c (c.id)}<span><i style="background:{c.hex}"></i>{t(c.n)} <b>{usd(c.v)}</b></span>{/each}</div>
			{:else}<p class="g-note">{t('Todavía no hay gastos registrados en {anio}.', { anio: data.anio })}</p>{/if}
		</div>

		<div class="sec2"><h3>{t('Gastos por evento')}</h3><small>{t('Lo que se gastó en cada evento y cuánto le quedó a la región después')}</small></div>
		{#each eventos as g, i (g.rid + (g.act?.id ?? 'general'))}
			<details class="bg-ev" style="animation-delay:{Math.min(i, 12) * 30}ms">
				<summary>
					<div class="d"><b>{+g.fecha.slice(8, 10)} {new Intl.DateTimeFormat(loc(), { month: 'short', timeZone: 'UTC' }).format(new Date(g.fecha + 'T12:00:00Z')).replace('.', '')}</b>{g.fecha.slice(0, 4)}</div>
					<div><div class="t">{g.act ? g.act.name : t('Gasto general de la región')}</div>
						<div class="s"><i class="rdot" style="background:{RG[g.rid]?.color}"></i>{rn(g.rid)}{g.act ? ` · ${g.act.city}, ${t(g.act.country)}` : ''} · {g.lista.length === 1 ? t('1 gasto') : t('{n} gastos', { n: g.lista.length })}{#if g.lista.some((/** @type {any} */ x) => !x.receipt_path)} · <span style="color:var(--s-c1)">{t('falta algún recibo')}</span>{/if}</div></div>
					<div class="amt">{usd(g.total)}<small>{t('gastado')}</small></div>
					<div class="left" style={g.queda < 0 ? 'color:var(--danger)' : ''}>{usd(g.queda)}<small>{t('quedó en {region}', { region: rn(g.rid) })}</small></div>
				</summary>
				<div class="bg-lines">
					{#each g.lista as x (x.id)}
						<div class="bg-line"><i style="background:{CAT[x.category]?.hex}"></i>
							<span>{t(CAT[x.category]?.n ?? '')}{x.detail ? ` · ${x.detail}` : ''}{#if data.quien[x.created_by]} <em>· {t('cargado por {nombre}', { nombre: data.quien[x.created_by] })}</em>{/if}</span>
							{#if x.receipt_path}<button type="button" class="link-r" onclick={() => verRecibo(x)}>{t('Ver recibo')}</button>{:else}<em>{t('Sin recibo')}</em>{/if}
							<b>{usd(x.amount_usd)}</b>
							{#if data.admin || data.regiones.includes(x.region_id)}
								<form method="POST" action="?/borrar" use:enhance={() => { if (!confirm(t('¿Borrar este gasto?'))) return; return simple(); }}><input type="hidden" name="id" value={x.id} /><button class="link-r mal" aria-label={t('Borrar gasto')}>{t('Borrar')}</button></form>
							{/if}
						</div>
					{/each}
				</div>
			</details>
		{:else}<div class="ac-empty">{t('No hay gastos en {anio}.', { anio: data.anio })}</div>{/each}
		<p class="rp-note">{t('La app solo registra el presupuesto y los gastos: no realiza pagos, transferencias ni reembolsos. Los montos están en dólares (USD).')}</p>
	</div>
</section>

{#if editar}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div id="ficha" class="open" onclick={(e) => { if (e.target === e.currentTarget) editar = false; }}>
		<div class="f-card" role="dialog" aria-modal="true" aria-labelledby="bge-t" style="max-width:640px">
			<form class="form" method="POST" action="?/presupuesto" use:enhance={simple}>
				<input type="hidden" name="anio" value={data.anio} />
				<div class="span2" style="display:flex;align-items:flex-start;gap:12px"><div style="flex:1"><div class="eyebrow">{t('Presupuesto')}</div><h2 class="bebas" id="bge-t" style="font-size:44px;line-height:1.05;margin-top:10px">{t('Presupuesto {anio} por región', { anio: data.anio })}</h2></div>
					<button type="button" class="close" aria-label={t('Cerrar')} onclick={() => (editar = false)}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div>
				{#each REGIONS as r (r.id)}
					<div class="fld"><label for="bge-{r.id}"><span class="rdot" style="background:{r.color};margin-right:6px"></span>{t(r.name)} (USD)</label><input id="bge-{r.id}" name={r.id} type="number" min="0" step="100" inputmode="numeric" value={data.presupuesto[r.id] ?? 0} /></div>
				{/each}
				<p class="g-note span2">{t('Es el monto anual asignado a cada región. Lo disponible se recalcula con cada gasto registrado.')}</p>
				<div class="span2" style="display:flex;gap:10px;justify-content:flex-end"><button type="button" class="btn ghost" onclick={() => (editar = false)}>{t('Cancelar')}</button><button class="btn" disabled={ocupado}>{t('Guardar')}</button></div>
			</form>
		</div>
	</div>
{/if}

{#if nuevo}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div id="ficha" class="open" onclick={(e) => { if (e.target === e.currentTarget) nuevo = false; }}>
		<div class="f-card" role="dialog" aria-modal="true" aria-labelledby="bgx-t" style="max-width:680px">
			<form class="form" method="POST" action="?/gasto" bind:this={formGasto} use:enhance={alGuardarGasto}>
				<input type="hidden" name="recibo" value={reciboPath} /><input type="hidden" name="recibo_nombre" value={reciboNombre} />
				<div class="span2" style="display:flex;align-items:flex-start;gap:12px"><div style="flex:1"><div class="eyebrow">{t('Presupuesto')}</div><h2 class="bebas" id="bgx-t" style="font-size:44px;line-height:1.05;margin-top:10px">{t('Registrar gasto')}</h2></div>
					<button type="button" class="close" aria-label={t('Cerrar')} onclick={() => (nuevo = false)}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" fill="none"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div>
				<div class="fld"><label for="bx-r">{t('Región')}</label><select id="bx-r" name="region" bind:value={gRegion} onchange={() => (gActividad = '')}>{#each regs as r (r.id)}<option value={r.id}>{t(r.name)}</option>{/each}</select></div>
				<div class="fld"><label for="bx-a">{t('Evento o actividad')}</label><select id="bx-a" name="actividad" bind:value={gActividad}>{#each actsRegion as a (a.id)}<option value={String(a.id)}>{a.name} · {rangeTxt(a.start_date, a.start_date)}</option>{/each}<option value="">{t('Gasto general de la región')}</option></select></div>
				<div class="fld"><label for="bx-c">{t('Categoría')}</label><select id="bx-c" name="categoria">{#each CATEGORIAS as c (c.id)}<option value={c.id}>{t(c.n)}</option>{/each}</select></div>
				<div class="fld"><label for="bx-m">{t('Monto (USD)')}</label><input id="bx-m" name="monto" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0" required /></div>
				<div class="fld"><label for="bx-d">{t('Fecha')}</label><input id="bx-d" name="fecha" type="date" bind:value={gFecha} required /></div>
				<div class="fld"><label for="bx-t">{t('Detalle (opcional)')}</label><input id="bx-t" name="detalle" maxlength="300" placeholder={t('Ej.: pasajes de dos evaluadores')} /></div>
				<div class="fld span2"><label for="bx-f">{t('Recibo o factura')}</label>
					<label class="drop"><input id="bx-f" type="file" accept="image/*,application/pdf" hidden bind:this={gArchivo} onchange={() => (gNombre = gArchivo?.files?.[0]?.name ?? '')} />
						<span class="di"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E2C185" stroke-width="2"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg></span>
						<span><b>{t('Subir recibo')}</b><span>{gNombre || t('Foto o PDF del comprobante (hasta 10 MB).')}</span></span></label></div>
				<div class="span2" style="display:flex;gap:10px;justify-content:flex-end"><button type="button" class="btn ghost" onclick={() => (nuevo = false)}>{t('Cancelar')}</button><button type="button" class="btn" disabled={ocupado} onclick={guardarGasto}>{ocupado ? t('Guardando…') : t('Guardar gasto')}</button></div>
			</form>
		</div>
	</div>
{/if}

<style>
	.link-r { font-size: 12px; font-weight: 700; color: var(--gold-2); text-decoration: underline; min-height: 32px; }
	.link-r.mal { color: var(--danger); }
	.bg-line form { display: contents; }
</style>
