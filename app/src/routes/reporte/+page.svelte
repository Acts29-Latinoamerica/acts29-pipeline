<script>
	import { goto } from '$app/navigation';
	import { STAGES, REGIONS, MEMBER_TYPES } from '#lib/catalog.js';
	import { rangeTxt } from '#lib/format.js';
	import { TIPOS_ACT, MESES } from '#lib/actividades.js';
	import { usd } from '#lib/presupuesto.js';
	import { downloadPDF } from '#lib/pdf.js';
	import { toast } from '#lib/ui.svelte.js';
	import { t, lang as uiLang } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
	// idioma del PDF: se elige con los botones ES/EN, aparte del idioma de la app
	let lang = $state(/** @type {'es'|'en'} */ ('es'));
	const usdUi = (/** @type {number} */ n) => usd(n, uiLang());

	const S = $derived.by(() => {
		const evaluados = data.evaluaciones.reduce((s, e) => s + e.n, 0);
		const rec = data.evaluaciones.reduce((s, e) => s + e.rec, 0);
		const pastores = data.iglesias.reduce((s, c) => s + c.pastores.length, 0);
		const fotos = data.actividades.reduce((s, a) => s + a.fotos, 0);
		const totB = REGIONS.reduce((s, r) => s + (data.presupuesto[r.id] ?? 0), 0);
		const totS = data.gastos.reduce((s, g) => s + g.amount_usd, 0);
		const gastoDe = (/** @type {string} */ r) => data.gastos.filter((g) => g.region_id === r).reduce((s, g) => s + g.amount_usd, 0);
		return { evaluados, rec, pastores, fotos, totB, totS, gastoDe };
	});
	const etapas = $derived(STAGES.map((s) => ({ id: s.id, l: s.name, v: data.activos.filter((p) => p.stage === s.id).length, c: s.hex })));
	const regiones = $derived(REGIONS.map((r) => ({ id: r.id, l: r.name, v: data.activos.filter((p) => p.region_id === r.id).length, c: r.color })));
	const tipos = $derived(TIPOS_ACT.map(([id, n]) => ({ id, l: n, v: data.actividades.filter((a) => a.type === id).length, c: 'var(--gold)' })).filter((r) => r.v).sort((a, b) => b.v - a.v));
	const actReg = $derived(REGIONS.map((r) => ({ id: r.id, l: r.name, v: data.actividades.filter((a) => a.region_id === r.id).length, c: r.color })));
	const meses = $derived(MESES.map((_, i) => data.actividades.filter((a) => +a.start_date.slice(5, 7) === i + 1).length));
	const mmax = $derived(Math.max(1, ...meses));
	const bmax = $derived(Math.max(1, ...REGIONS.map((r) => Math.max(data.presupuesto[r.id] ?? 0, S.gastoDe(r.id)))));
	const max = (/** @type {{ v: number }[]} */ a) => Math.max(1, ...a.map((r) => r.v));

	// ---------- PDF (español o inglés, para la red global) ----------
	const T = {
		es: { t: 'Reporte anual', sub: 'Acts 29 América Latina', sum: 'Resumen del año', contacts: 'Nuevos contactos', pipe: 'Personas en el pipeline', evald: 'Evaluados', rec: 'Recomendados', nm: 'Nuevas iglesias miembro', pastors: 'pastores', acts: 'Actividades', photos: 'fotos y videos', spent: 'Gastado', of: 'de', bystage: 'Pipeline por etapa', byreg: 'Pipeline por región', evals: 'Evaluaciones presenciales', evaluated: 'evaluados', recd: 'recomendados', none: 'Ninguna en este año.', actmonth: 'Actividades por mes', acttype: 'Actividades por tipo', actreg: 'Actividades por región', budget: 'Presupuesto por región', assigned: 'asignado', spentL: 'gastado', left: 'disponible', note: 'El pipeline muestra el estado actual.', foot: 'Confidencial · uso interno de Acts 29 América Latina', page: 'Página', ofp: 'de', brand: 'ACTS 29 AMÉRICA LATINA' },
		en: { t: 'Annual report', sub: 'Acts 29 Latin America', sum: 'Year at a glance', contacts: 'New contacts', pipe: 'People in the pipeline', evald: 'Assessed', rec: 'Recommended', nm: 'New member churches', pastors: 'pastors', acts: 'Activities', photos: 'photos and videos', spent: 'Spent', of: 'of', bystage: 'Pipeline by stage', byreg: 'Pipeline by region', evals: 'In-person assessments', evaluated: 'assessed', recd: 'recommended', none: 'None this year.', actmonth: 'Activities by month', acttype: 'Activities by type', actreg: 'Activities by region', budget: 'Budget by region', assigned: 'assigned', spentL: 'spent', left: 'available', note: 'The pipeline shows its current state.', foot: 'Confidential · internal use of Acts 29 Latin America', page: 'Page', ofp: 'of', brand: 'ACTS 29 LATIN AMERICA' }
	};
	const EN_STAGE = /** @type {Record<string, string>} */ ({ rec: 'Recruitment', ent: 'Training', ass: 'Assessment', c1: 'Conditions · Cohort 1', c2: 'Cohort 2' });
	const EN_REG = /** @type {Record<string, string>} */ ({ mex: 'Mexico', car: 'Caribbean', cam: 'Central America', atl: 'Atlantic', and: 'Andean', cs: 'Southern Cone' });
	const EN_TYPE = /** @type {Record<string, string>} */ ({ conference: 'Conference', training: 'Training', retreat: 'Retreat', cohort_meeting: 'Cohort gathering', acts_en_tu_ciudad: 'Acts en tu ciudad (one-day workshops)', simeon_trust: 'Simeon Trust workshop', rlt_meeting: 'RLT meeting', appointment: 'Commissioning', internship: 'Internship', residency: 'Pastoral residency', assessment: 'In-person assessment', visit: 'Regional visit', other: 'Other' });
	const EN_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	const fEn = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
	// rango en español para el PDF (rangeTxt sigue el idioma de la app, el PDF no)
	const mesEs = (/** @type {Date} */ d) => new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
	const rangoEs = (/** @type {string} */ a, /** @type {string} */ b) => {
		const x = new Date(a + 'T12:00:00Z'), z = new Date(b + 'T12:00:00Z');
		const yr = x.getUTCFullYear() !== new Date().getUTCFullYear() ? ' ' + x.getUTCFullYear() : '';
		if (a === b) return `${x.getUTCDate()} ${mesEs(x)}${yr}`;
		return x.getUTCMonth() === z.getUTCMonth() ? `${x.getUTCDate()}–${z.getUTCDate()} ${mesEs(x)}${yr}` : `${x.getUTCDate()} ${mesEs(x)} – ${z.getUTCDate()} ${mesEs(z)}${yr}`;
	};

	function pdf() {
		const L = T[lang], en = lang === 'en', y = data.anio;
		const reg = (/** @type {string} */ id, /** @type {string} */ n) => (en ? EN_REG[id] : n);
		const rango = (/** @type {any} */ e) => (en ? `${fEn.format(new Date(e.start_date + 'T12:00:00Z'))}${e.end_date !== e.start_date ? ' – ' + fEn.format(new Date(e.end_date + 'T12:00:00Z')) : ''}` : rangoEs(e.start_date, e.end_date));
		/** @type {import('#lib/pdf.js').Block[]} */
		const B = [
			{ t: 'h2', s: L.sum },
			{ t: 'li', s: `${L.contacts}: ${data.contactos}` }, { t: 'li', s: `${L.pipe}: ${data.activos.length}` },
			{ t: 'li', s: `${L.evald}: ${S.evaluados} (${data.evaluaciones.length} ${L.evals.toLowerCase()})` }, { t: 'li', s: `${L.rec}: ${S.rec}` },
			{ t: 'li', s: `${L.nm}: ${data.iglesias.length} (${S.pastores} ${L.pastors})` },
			{ t: 'li', s: `${L.acts}: ${data.actividades.length} · ${S.fotos} ${L.photos}` },
			{ t: 'li', s: `${L.spent}: ${usd(S.totS, lang)} ${L.of} ${usd(S.totB, lang)}` },
			{ t: 'h2', s: L.bystage }, ...etapas.map((r) => /** @type {const} */ ({ t: 'li', s: `${en ? EN_STAGE[r.id] : r.l}: ${r.v}` })),
			{ t: 'meta', s: L.note },
			{ t: 'h2', s: L.byreg }, ...regiones.map((r) => /** @type {const} */ ({ t: 'li', s: `${reg(r.id, r.l)}: ${r.v}` })),
			{ t: 'h2', s: L.evals }, ...(data.evaluaciones.length ? data.evaluaciones.map((e) => /** @type {const} */ ({ t: 'li', s: `${e.city}, ${e.country} (${rango(e)}): ${e.n} ${L.evaluated}, ${e.rec} ${L.recd}` })) : [/** @type {const} */ ({ t: 'p', s: L.none })]),
			{ t: 'h2', s: L.nm }, ...(data.iglesias.length ? data.iglesias.map((c) => /** @type {const} */ ({ t: 'li', s: `${c.name} · ${c.city}, ${c.country}${c.pastores.length ? ' · ' + c.pastores.join(', ') : ''}` })) : [/** @type {const} */ ({ t: 'p', s: L.none })]),
			{ t: 'h2', s: L.actmonth }, { t: 'p', s: meses.map((v, i) => `${en ? EN_MON[i] : MESES[i]}: ${v}`).join(' · ') },
			{ t: 'h2', s: L.acttype }, ...(tipos.length ? tipos.map((r) => /** @type {const} */ ({ t: 'li', s: `${en ? EN_TYPE[r.id] : r.l}: ${r.v}` })) : [/** @type {const} */ ({ t: 'p', s: L.none })]),
			{ t: 'h2', s: L.actreg }, ...actReg.map((r) => /** @type {const} */ ({ t: 'li', s: `${reg(r.id, r.l)}: ${r.v}` })),
			{ t: 'h2', s: L.budget }, ...REGIONS.map((r) => { const b = data.presupuesto[r.id] ?? 0, s = S.gastoDe(r.id); return /** @type {const} */ ({ t: 'li', s: `${reg(r.id, r.name)}: ${usd(b, lang)} ${L.assigned} · ${usd(s, lang)} ${L.spentL} · ${usd(b - s, lang)} ${L.left}` }); })
		];
		downloadPDF(`${en ? 'annual-report' : 'reporte-anual'}-${y}.pdf`, `${L.t} ${y}`, L.sub, B, L.brand, L.foot, L.page, L.ofp);
		toast(en ? t('Se descargó el reporte anual en PDF, en inglés.') : t('Se descargó el reporte anual en PDF.'));
	}
</script>

<svelte:head><title>{t('Reporte anual {anio}', { anio: data.anio })} · Pipeline A29</title></svelte:head>

{#snippet barras(/** @type {{ id: string, l: string, v: number, c: string }[]} */ filas, /** @type {number} */ m)}
	<div class="hb">{#each filas as r, i (r.id)}<div><span>{t(r.l)}</span><span class="bar"><i style="width:{(100 * r.v) / m}%;background:{r.c};animation-delay:{i * 60}ms"></i></span><b>{r.v}</b></div>{/each}</div>
{/snippet}

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div><div class="eyebrow">{t('Red')} · {t('Acts 29 América Latina')}</div><h1 class="bebas">{t('Reporte anual {anio}', { anio: data.anio })}</h1></div>
			<div class="pv-tools">
				<div class="years" role="group" aria-label={t('Año')} style="margin:0">{#each data.anios.slice(0, 5) as y (y)}<button type="button" aria-pressed={y === data.anio} onclick={() => goto(`?anio=${y}`, { reset: false })}>{y}</button>{/each}</div>
				<div class="seg" role="group" aria-label={t('Idioma del PDF')}><button type="button" aria-pressed={lang === 'es'} onclick={() => (lang = 'es')}>ES</button><button type="button" aria-pressed={lang === 'en'} onclick={() => (lang = 'en')}>EN</button></div>
				<button class="btn" type="button" onclick={pdf}>{t('Descargar reporte (PDF)')}</button>
			</div>
		</div>

		<div class="rp-kpis">
			<div class="kpi"><div class="n">{data.contactos}</div><div class="l">{t('Nuevos contactos')}</div></div>
			<div class="kpi"><div class="n">{data.activos.length}</div><div class="l">{data.anio === data.hoy ? t('Personas en el pipeline hoy') : t('Personas en el pipeline')}</div></div>
			<div class="kpi"><div class="n">{S.evaluados}</div><div class="l">{data.evaluaciones.length === 1 ? t('Evaluados en 1 evaluación presencial') : t('Evaluados en {n} evaluaciones presenciales', { n: data.evaluaciones.length })}</div></div>
			<div class="kpi gold"><div class="n">{S.rec}</div><div class="l">{t('Recomendados')}</div></div>
			<div class="kpi gold"><div class="n">{data.iglesias.length}</div><div class="l">{t('Nuevas iglesias miembro')} · {S.pastores === 1 ? t('1 pastor') : t('{n} pastores', { n: S.pastores })}</div></div>
			<div class="kpi"><div class="n">{data.actividades.length}</div><div class="l">{t('Actividades')} · {t('{n} fotos y videos', { n: S.fotos })}</div></div>
			<div class="kpi"><div class="n" style="font-size:34px">{usdUi(S.totS)}</div><div class="l">{t('Gastado de {total}', { total: usdUi(S.totB) })}</div></div>
		</div>

		<div class="rp-grid">
			<div class="box"><h5>{t('Pipeline por etapa')}</h5>{@render barras(etapas, max(etapas))}<p class="rp-note">{data.anio !== data.hoy ? t('Estado actual: el pipeline de años anteriores todavía no tiene cierre guardado.') : t('Estado actual.')}</p></div>
			<div class="box"><h5>{t('Pipeline por región')}</h5>{@render barras(regiones, max(regiones))}</div>
			<div class="box"><h5>{t('Evaluaciones presenciales')} · {data.evaluaciones.length}</h5>
				{#if data.evaluaciones.length}<ul class="tl">{#each data.evaluaciones as e (e.id)}<li>{e.city}, {t(e.country)} · {t('{n} evaluados, {r} recomendados', { n: e.n, r: e.rec })}<small>{rangeTxt(e.start_date, e.end_date)}</small></li>{/each}</ul>
				{:else}<p class="g-note">{t('No hubo evaluaciones presenciales este año.')}</p>{/if}</div>
			<div class="box"><h5>{t('Nuevas iglesias miembro')} · {data.iglesias.length}</h5>
				{#if data.iglesias.length}<div class="rp-igl">{#each data.iglesias as c (c.id)}
					{@const mt = MEMBER_TYPES.find((x) => x.id === c.kind)}
					<div class="rp-ig"><span class="av" style="background:{mt?.hex}"><span style="color:var(--deep);font-size:10px">{c.kind === 'plantation' ? 'PL' : 'ES'}</span></span><span style="flex:1"><b>{c.name}</b><small>{c.pastores.join(', ') || t('Sin pastor cargado')} · {c.city}, {t(c.country)}</small></span><span class="chip">{t(mt?.one ?? '')}</span></div>
				{/each}</div>
				{:else}<p class="g-note">{t('No hay nuevas iglesias miembro registradas este año.')}</p>{/if}</div>
			<div class="box span2"><h5>{t('Actividades por mes')} · {data.actividades.length}</h5>
				<div class="rp-meses">{#each meses as v, i (i)}<div>{#if v}<b>{v}</b>{/if}<i style="height:{(100 * v) / mmax}%;animation-delay:{i * 40}ms"></i>{t(MESES[i]).slice(0, 3)}</div>{/each}</div></div>
			<div class="box"><h5>{t('Actividades por tipo')}</h5>{#if tipos.length}{@render barras(tipos, max(tipos))}{:else}<p class="g-note">{t('Sin actividades.')}</p>{/if}</div>
			<div class="box"><h5>{t('Actividades por región')}</h5>{@render barras(actReg, max(actReg))}</div>
			<div class="box span2"><h5>{t('Presupuesto por región · asignado y gastado')}</h5>
				{#if S.totB || S.totS}
					<div class="dual">{#each REGIONS as r (r.id)}{@const b = data.presupuesto[r.id] ?? 0}{@const s = S.gastoDe(r.id)}
						<div class="r"><span>{t(r.name)}<br /><small style="color:var(--muted)">{t('{gastado} de {total}', { gastado: usdUi(s), total: usdUi(b) })}</small></span><span class="bars"><span style="width:{(100 * b) / bmax}%;background:rgba(240,240,232,.18)"></span><span style="width:{(100 * s) / bmax}%;background:{r.color}"></span></span></div>
					{/each}</div>
					<div class="legend2"><span><i style="background:rgba(240,240,232,.35)"></i>{t('Asignado')}</span><span><i style="background:var(--gold)"></i>{t('Gastado (color de la región)')}</span></div>
				{:else}<p class="g-note">{t('No hay presupuesto cargado para este año.')}</p>{/if}</div>
		</div>
		<p class="rp-note">{t('Todos los números salen de la app: pipeline, evaluaciones presenciales, miembros, actividades y presupuesto.')}</p>
	</div>
</section>

<style>
	/* gráfico de meses (no se usa la clase «cols» de la maqueta para no chocar con otras pantallas) */
	.rp-meses { display: grid; grid-template-columns: repeat(12, 1fr); gap: 6px; align-items: end; height: 150px; padding-top: 10px; }
	.rp-meses div { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 4px; height: 100%; font-size: 10.5px; color: var(--muted); }
	.rp-meses i { width: 100%; max-width: 26px; border-radius: 6px 6px 2px 2px; background: linear-gradient(var(--gold-2), var(--gold)); transform-origin: bottom; animation: growy 1s var(--ease) both; }
	.rp-meses b { font-family: 'Bebas Neue'; font-size: 15px; color: var(--ink); font-weight: 400; }
	.rp-igl { display: grid; }
	.rp-ig { display: flex; gap: 10px; align-items: center; padding: 8px 0; font-size: 13.5px; }
	.rp-ig small { display: block; color: var(--muted); font-size: 12px; }
</style>
