<script>
	// Reporte anual en formato boletín para sustentadores y partners (PRODUCT.md §9d).
	// Lo usan Gestión › Reporte anual (con presupuesto) y el link público (sin presupuesto).
	// El idioma del boletín (es/en) va aparte del idioma de la app. Se imprime o guarda en PDF
	// desde el navegador: los estilos de impresión dejan solo el boletín.
	// Voz: marca/guia-de-voz.md (tú, pastoral, esperanzada y realista; «solo Dios da el crecimiento»).
	import { STAGES, REGIONS, RG } from '#lib/catalog.js';
	import { TIPO_ACT } from '#lib/actividades.js';
	import { tr } from '#lib/i18n/core.js';
	import { usd } from '#lib/presupuesto.js';

	/** @type {{ d: any, lang: 'es'|'en', medio: (id: string, tam: number) => string }} */
	let { d, lang, medio } = $props();

	const EN_STAGE = /** @type {Record<string, string>} */ ({ rec: 'Recruitment', ent: 'Training', ass: 'Assessment', c1: 'Conditions · Cohort 1', c2: 'Cohort 2' });
	const EN_REG = /** @type {Record<string, string>} */ ({ mex: 'Mexico', car: 'Caribbean', cam: 'Central America', atl: 'Atlantic', and: 'Andean', cs: 'Southern Cone' });
	const EN_TYPE = /** @type {Record<string, string>} */ ({ conference: 'Conference', training: 'Training', retreat: 'Retreat', cohort_meeting: 'Cohort gathering', acts_en_tu_ciudad: 'Acts en tu ciudad', simeon_trust: 'Simeon Trust workshop', rlt_meeting: 'RLT meeting', appointment: 'Commissioning', internship: 'Internship', residency: 'Pastoral residency', assessment: 'In-person assessment', visit: 'Regional visit', other: 'Other' });
	const STAGE_TXT = {
		es: { rec: 'primer contacto y conversación', ent: 'pasantía, residencia o escuela de plantadores', ass: 'formularios, entrevistas y evaluación', c1: 'preparación para lanzar, con un mentor', c2: 'iglesia lanzada, camino a las 3 autos' },
		en: { rec: 'first contact and conversations', ent: 'internship, residency or church planting school', ass: 'forms, interviews and assessment', c1: 'preparing to launch, with a mentor', c2: 'church launched, on the way to the three selfs' }
	};

	const en = $derived(lang === 'en');
	const L = $derived((/** @type {string} */ es, /** @type {string} */ e) => (en ? e : es));
	const etapa = (/** @type {string} */ id) => (en ? EN_STAGE[id] : STAGES.find((s) => s.id === id)?.name ?? id);
	const region = (/** @type {string} */ id) => (en ? EN_REG[id] : RG[id]?.name ?? id);
	const tipo = (/** @type {string} */ id) => (en ? EN_TYPE[id] : TIPO_ACT[id]) ?? id;
	const pais = (/** @type {string} */ p) => tr(lang, p);
	const fecha = $derived((/** @type {string} */ a, /** @type {string | null} */ b) => {
		const f = new Intl.DateTimeFormat(en ? 'en-US' : 'es', { day: 'numeric', month: 'long', timeZone: 'UTC' });
		const x = new Date(a + 'T12:00:00Z');
		if (!b || b === a) return f.format(x);
		const z = new Date(b + 'T12:00:00Z');
		if (x.getUTCMonth() === z.getUTCMonth()) {
			const mes = new Intl.DateTimeFormat(en ? 'en-US' : 'es', { month: 'long', timeZone: 'UTC' }).format(x);
			return en ? `${mes} ${x.getUTCDate()}–${z.getUTCDate()}` : `${x.getUTCDate()}–${z.getUTCDate()} de ${mes}`;
		}
		return `${f.format(x)} – ${f.format(z)}`;
	});
	/** lista natural: «a, b y c» */
	const lista = $derived((/** @type {string[]} */ xs) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${en ? 'and' : 'y'} ${xs.at(-1)}`);
	const plural = $derived((/** @type {number} */ n, /** @type {string} */ uno, /** @type {string} */ varios) => `${n} ${n === 1 ? uno : varios}`);

	// ---------- números ----------
	const activos = $derived(/** @type {{ stage: string, region_id: string }[]} */ (d.activos));
	const porEtapa = $derived(STAGES.map((s) => ({ id: s.id, hex: s.hex, n: activos.filter((p) => p.stage === s.id).length })));
	const porRegion = $derived(REGIONS.map((r) => ({ id: r.id, hex: r.color, n: activos.filter((p) => p.region_id === r.id).length })).filter((r) => r.n));
	const maxE = $derived(Math.max(1, ...porEtapa.map((x) => x.n)));
	const maxR = $derived(Math.max(1, ...porRegion.map((x) => x.n)));
	const evaluados = $derived(d.evaluaciones.reduce((/** @type {number} */ s, /** @type {any} */ e) => s + e.n, 0));
	const recomendados = $derived(d.evaluaciones.reduce((/** @type {number} */ s, /** @type {any} */ e) => s + e.rec, 0));
	const pastoresNuevos = $derived(d.iglesias.reduce((/** @type {number} */ s, /** @type {any} */ c) => s + c.pastores.length, 0));
	const asistentes = $derived(d.actividades.reduce((/** @type {number} */ s, /** @type {any} */ a) => s + (a.attendees ?? 0), 0));
	const regionesAct = $derived([...new Set(d.actividades.map((/** @type {any} */ a) => a.region_id))]);
	const tiposAct = $derived(Object.entries(d.actividades.reduce((/** @type {Record<string, number>} */ m, /** @type {any} */ a) => ((m[a.type] = (m[a.type] ?? 0) + 1), m), {}))
		.sort((a, b) => /** @type {number} */ (b[1]) - /** @type {number} */ (a[1])));
	const conFoto = $derived(d.actividades.filter((/** @type {any} */ a) => a.cover));
	const avances = $derived(/** @type {Record<string, number>} */ (d.avances ?? {}));
	const totB = $derived(d.presupuesto ? Object.values(d.presupuesto).reduce((/** @type {number} */ s, v) => s + Number(v), 0) : 0);
	const totS = $derived(d.gastos ? Object.values(d.gastos).reduce((/** @type {number} */ s, v) => s + Number(v), 0) : 0);

	// ---------- textos (los del equipo mandan; si no hay, se arman con los datos) ----------
	const textos = $derived(d.textos?.[lang] ?? {});
	const introAuto = $derived.by(() => {
		const partes = [];
		if (en) {
			partes.push(`Dear friends: in ${d.anio} we kept walking alongside church planters and pastors across Latin America.`);
			const hechos = [];
			if (d.contactos) hechos.push(`we welcomed ${plural(d.contactos, 'new contact', 'new contacts')} into the pipeline`);
			if (d.evaluaciones.length) hechos.push(`held ${plural(d.evaluaciones.length, 'in-person assessment', 'in-person assessments')}`);
			if (d.iglesias.length) hechos.push(`celebrated ${plural(d.iglesias.length, 'new member church', 'new member churches')}`);
			if (d.actividades.length) hechos.push(`gathered pastors in ${plural(d.actividades.length, 'activity', 'activities')}`);
			if (hechos.length) partes.push(`This year ${lista(hechos)}.`);
			partes.push('Behind every number there is a family that said yes to the call and a church that sent them. Thank you for partnering with us: only God gives the growth.');
		} else {
			partes.push(`Querida familia: en ${d.anio} seguimos acompañando a plantadores y pastores en toda América Latina.`);
			const hechos = [];
			if (d.contactos) hechos.push(`recibimos ${plural(d.contactos, 'nuevo contacto', 'nuevos contactos')} en el pipeline`);
			if (d.evaluaciones.length) hechos.push(`hicimos ${plural(d.evaluaciones.length, 'evaluación presencial', 'evaluaciones presenciales')}`);
			if (d.iglesias.length) hechos.push(`celebramos ${plural(d.iglesias.length, 'nueva iglesia miembro', 'nuevas iglesias miembro')}`);
			if (d.actividades.length) hechos.push(`reunimos a pastores en ${plural(d.actividades.length, 'actividad', 'actividades')}`);
			if (hechos.length) partes.push(`Este año ${lista(hechos)}.`);
			partes.push('Detrás de cada número hay una familia que dijo sí al llamado y una iglesia que la envió. Gracias por caminar con nosotros: solo Dios da el crecimiento.');
		}
		return partes.join(' ');
	});
	const cierreAuto = $derived(en
		? 'Thank you for praying, giving and walking with us. Planting is beautiful and it is also hard, and no planter should walk alone. If your church would like to support a church plant in Latin America, write to us at acts29latinos.com and let’s talk.'
		: 'Gracias por orar, dar y acompañar. Plantar es hermoso y también es duro, y ningún plantador debería caminar solo. Si tu iglesia quiere apoyar una plantación en América Latina, escríbenos en acts29latinos.com y conversemos.');
	/** @param {string} s */
	const parrafos = (s) => s.split(/\n{2,}|\n/).map((x) => x.trim()).filter(Boolean);

	const txtPipeline = $derived.by(() => {
		const regs = porRegion.length;
		const a = ['ass', 'c1', 'c2'].filter((k) => avances[k]).map((k) => `${avances[k]} ${en ? 'to' : 'a'} ${etapa(k)}`);
		return en
			? `Today we walk alongside ${plural(activos.length, 'person', 'people')} in ${plural(regs, 'region', 'regions')}, from Mexico to the Southern Cone. Each stage has its pace: some are just starting the conversation and others are already leading a church plant.${a.length ? ` This year, people moved forward ${lista(a)}.` : ''}`
			: `Hoy acompañamos a ${plural(activos.length, 'persona', 'personas')} en ${plural(regs, 'región', 'regiones')}, desde México hasta el Cono Sur. Cada etapa tiene su ritmo: algunos recién empiezan a conversar y otros ya están al frente de una plantación.${a.length ? ` Este año avanzaron ${lista(a)}.` : ''}`;
	});
	const txtEval = $derived(en
		? `An assessment is not an exam meant to disqualify anyone: it is a way to care for the planter, his family and the church about to be born.${d.evaluaciones.length ? ` This year we held ${plural(d.evaluaciones.length, 'in-person assessment', 'in-person assessments')} with ${plural(evaluados, 'candidate', 'candidates')}; ${recomendados} ${recomendados === 1 ? 'was' : 'were'} recommended to move forward.` : ' There were no in-person assessments this year.'}`
		: `La evaluación no es un examen para descalificar a nadie: es una forma de cuidar al plantador, a su familia y a la iglesia que va a nacer.${d.evaluaciones.length ? ` Este año hicimos ${plural(d.evaluaciones.length, 'evaluación presencial', 'evaluaciones presenciales')} con ${plural(evaluados, 'candidato', 'candidatos')}; ${plural(recomendados, 'fue recomendado', 'fueron recomendados')} para seguir.` : ' Este año no hubo evaluaciones presenciales.'}`);
	const txtIglesias = $derived(en
		? `A church plant becomes an established church when it is self-sustaining, self-governing and self-reproducing. ${d.plantaciones.length ? `Today ${plural(d.plantaciones.length, 'church plant is', 'church plants are')} on that road.` : ''}`
		: `Una plantación pasa a ser iglesia establecida cuando es autosustentable, autogobernada y autorreplicante. ${d.plantaciones.length ? `Hoy ${d.plantaciones.length === 1 ? 'hay 1 plantación' : `hay ${d.plantaciones.length} plantaciones`} en ese camino.` : ''}`);
	const txtActs = $derived.by(() => {
		if (!d.actividades.length) return L('Este año no hay actividades registradas.', 'No activities were recorded this year.');
		const top = tiposAct.slice(0, 3).map(([k, n]) => `${n} ${tipo(k).toLowerCase()}`);
		return en
			? `We held ${plural(d.actividades.length, 'activity', 'activities')} in ${plural(regionesAct.length, 'region', 'regions')}${asistentes ? `, with about ${asistentes} participants` : ''}: ${lista(top)}${tiposAct.length > 3 ? ', and more' : ''}. Each one is a chance to train, encourage and care for pastors and their families.`
			: `Hicimos ${plural(d.actividades.length, 'actividad', 'actividades')} en ${plural(regionesAct.length, 'región', 'regiones')}${asistentes ? `, con unos ${asistentes} participantes` : ''}: ${lista(top)}${tiposAct.length > 3 ? ', y más' : ''}. Cada una es una oportunidad para capacitar, animar y cuidar a pastores y sus familias.`;
	});
</script>

<article class="bol" lang={lang}>
	<header class="bol-head">
		<img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" />
		<div>
			<div class="bol-eyebrow">{L('Reporte anual', 'Annual report')} · {d.anio}</div>
			<h1>{L('Más y mejores iglesias', 'More and better churches')}</h1>
			<p class="bol-sub">{L('Acts 29 América Latina · una red de iglesias que plantan iglesias', 'Acts 29 Latin America · a network of churches planting churches')}</p>
		</div>
	</header>

	<section class="bol-carta">
		{#each parrafos(textos.intro || introAuto) as p}<p>{p}</p>{/each}
		<blockquote>{L('«Yo planté, Apolos regó, pero Dios ha dado el crecimiento.» (1 Corintios 3:6 NBLA)', '“I planted, Apollos watered, but God gave the growth.” (1 Corinthians 3:6 ESV)')}</blockquote>
	</section>

	<section class="bol-num" aria-label={L('El año en números', 'The year in numbers')}>
		<h2>{L('El año en números', 'The year in numbers')}</h2>
		<div class="bol-kpis">
			<div><b>{d.contactos}</b><span>{L('nuevos contactos', 'new contacts')}</span></div>
			<div><b>{activos.length}</b><span>{L('personas en el pipeline hoy', 'people in the pipeline today')}</span></div>
			<div><b>{evaluados}</b><span>{L('evaluados', 'assessed')}{d.evaluaciones.length ? ` · ${recomendados} ${L('recomendados', 'recommended')}` : ''}</span></div>
			<div class="oro"><b>{d.iglesias.length}</b><span>{L('nuevas iglesias miembro', 'new member churches')}{pastoresNuevos ? ` · ${plural(pastoresNuevos, L('pastor', 'pastor'), L('pastores', 'pastors'))}` : ''}</span></div>
			<div><b>{d.actividades.length}</b><span>{L('actividades', 'activities')}{asistentes ? ` · ${asistentes} ${L('participantes', 'participants')}` : ''}</span></div>
			<div><b>{d.plantaciones.length}</b><span>{L('plantaciones en Cohort 2', 'church plants in Cohort 2')}</span></div>
		</div>
	</section>

	<section class="bol-sec">
		<h2>{L('El pipeline', 'The pipeline')}</h2>
		<p>{txtPipeline}</p>
		<div class="bol-2col">
			<div>
				<h3>{L('Por etapa', 'By stage')}</h3>
				<ul class="bol-barras">{#each porEtapa as x (x.id)}<li><span class="nom">{etapa(x.id)}<small>{STAGE_TXT[lang][/** @type {'rec'} */ (x.id)]}</small></span><span class="bar"><i style="width:{(100 * x.n) / maxE}%;background:{x.hex}"></i></span><b>{x.n}</b></li>{/each}</ul>
			</div>
			<div>
				<h3>{L('Por región', 'By region')}</h3>
				<ul class="bol-barras">{#each porRegion as x (x.id)}<li><span class="nom">{region(x.id)}</span><span class="bar"><i style="width:{(100 * x.n) / maxR}%;background:{x.hex}"></i></span><b>{x.n}</b></li>{/each}</ul>
			</div>
		</div>
		<p class="bol-nota">{L('Los números del pipeline muestran el estado actual. Por cuidado de cada familia, no publicamos nombres de quienes están en proceso.', 'Pipeline numbers show the current state. To care for each family, we do not publish the names of people in process.')}</p>
	</section>

	<section class="bol-sec">
		<h2>{L('Evaluaciones presenciales', 'In-person assessments')}</h2>
		<p>{txtEval}</p>
		{#if d.evaluaciones.length}
			<ul class="bol-eventos">{#each d.evaluaciones as e (e.id)}<li><b>{e.city}, {pais(e.country)}</b><span>{fecha(e.start_date, e.end_date)}</span><span>{e.n ? `${plural(e.n, L('evaluado', 'assessed'), L('evaluados', 'assessed'))} · ${plural(e.rec, L('recomendado', 'recommended'), L('recomendados', 'recommended'))}` : ''}</span></li>{/each}</ul>
		{/if}
	</section>

	<section class="bol-sec">
		<h2>{L('Iglesias y plantaciones', 'Churches and church plants')}</h2>
		<p>{txtIglesias}</p>
		{#if d.establecidas.length}
			<h3>{L('Llegaron a las 3 autos', 'Reached the three selfs')}</h3>
			<div class="bol-iglesias">{#each d.establecidas as c (c.id)}<div class="ig oro"><b>{c.name}</b><span>{c.city}, {pais(c.country)} · {region(c.region_id)}</span>{#if c.pastores.length}<small>{c.pastores.join(' · ')}</small>{/if}</div>{/each}</div>
		{/if}
		{#if d.iglesias.length}
			<h3>{L('Nuevas iglesias miembro', 'New member churches')}</h3>
			<div class="bol-iglesias">{#each d.iglesias as c (c.id)}<div class="ig"><b>{c.name}</b><span>{c.city}, {pais(c.country)} · {region(c.region_id)}</span>{#if c.pastores.length}<small>{c.pastores.join(' · ')}</small>{/if}</div>{/each}</div>
		{/if}
		{#if d.plantaciones.length}
			<h3>{L('Plantaciones en Cohort 2', 'Church plants in Cohort 2')}</h3>
			<div class="bol-iglesias compacta">{#each d.plantaciones as c (c.id)}<div class="ig"><b>{c.name}</b><span>{c.city}, {pais(c.country)}{c.launch_date ? ` · ${L('lanzada en', 'launched in')} ${c.launch_date.slice(0, 4)}` : ''}</span>{#if c.pastores.length}<small>{c.pastores.join(' · ')}</small>{/if}<span class="autos" aria-label={L('{n} de 3 autos', '{n} of 3 selfs').replace('{n}', c.autos)}>{#each [0, 1, 2] as i}<i class:ok={i < c.autos}></i>{/each}<em>{L('{n} de 3 autos', '{n} of 3 selfs').replace('{n}', c.autos)}</em></span></div>{/each}</div>
		{/if}
	</section>

	<section class="bol-sec">
		<h2>{L('Actividades', 'Activities')}</h2>
		<p>{txtActs}</p>
		{#if d.actividades.length}
			<div class="bol-acts">
				{#each (conFoto.length >= 2 ? conFoto : d.actividades).slice(0, 8) as a (a.id)}
					<figure class="act">
						{#if a.cover}<img src={medio(a.cover, 700)} alt="" loading="lazy" />{/if}
						<figcaption>
							<span class="tipo">{tipo(a.type)} · {region(a.region_id)}</span>
							<b>{a.name}</b>
							<span>{a.city}, {pais(a.country)} · {fecha(a.start_date, a.end_date)}{a.attendees ? ` · ${a.attendees} ${L('participantes', 'participants')}` : ''}</span>
							{#if a.description}<p>{a.description.length > 220 ? a.description.slice(0, 217).trimEnd() + '…' : a.description}</p>{/if}
						</figcaption>
					</figure>
				{/each}
			</div>
			{#if d.actividades.length > 8}<p class="bol-nota">{L('Y {n} actividades más durante el año.', 'And {n} more activities during the year.').replace('{n}', String(d.actividades.length - 8))}</p>{/if}
		{/if}
	</section>

	{#if d.presupuesto}
		<section class="bol-sec bol-interno">
			<h2>{L('Presupuesto', 'Budget')} <span class="tag">{L('solo para el equipo', 'team only')}</span></h2>
			<p>{L(`Se usó ${usd(totS, 'es')} de ${usd(totB, 'es')} asignados para el año.`, `${usd(totS, 'en')} of the ${usd(totB, 'en')} budgeted for the year was used.`)}</p>
			<ul class="bol-barras">{#each REGIONS as r (r.id)}{@const b = Number(d.presupuesto[r.id] ?? 0)}{@const s = Number(d.gastos?.[r.id] ?? 0)}<li><span class="nom">{region(r.id)}<small>{usd(s, lang)} / {usd(b, lang)}</small></span><span class="bar"><i style="width:{b ? Math.min(100, (100 * s) / b) : 0}%;background:{r.color}"></i></span><b>{b ? Math.round((100 * s) / b) : 0}%</b></li>{/each}</ul>
		</section>
	{/if}

	<section class="bol-cierre">
		{#each parrafos(textos.cierre || cierreAuto) as p}<p>{p}</p>{/each}
		<p class="firma">{L('Con gratitud,', 'With gratitude,')}<br /><b>{L('El equipo de Acts 29 América Latina', 'The Acts 29 Latin America team')}</b></p>
		<p class="bol-pie">acts29latinos.com · #Acts29AL</p>
	</section>
</article>

<style>
	.bol { --navy: #00263B; --oro: #BD9555; --papel: #F6F4EC; --gris: #5c6770; background: var(--papel); color: var(--navy); font-family: Montserrat, system-ui, sans-serif; max-width: 860px; margin: 0 auto; border-radius: 18px; overflow: hidden; box-shadow: 0 20px 60px rgba(0, 0, 0, .35); }
	.bol h1, .bol h2 { font-family: 'Bebas Neue', Impact, sans-serif; font-weight: 400; letter-spacing: .02em; margin: 0; }
	.bol-head { display: flex; gap: 22px; align-items: center; padding: 34px 40px 28px; background: var(--navy); color: #F0F0E8; border-bottom: 6px solid var(--oro); }
	.bol-head img { width: 92px; height: auto; flex: none; }
	.bol-eyebrow { font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--oro); }
	.bol-head h1 { font-size: clamp(38px, 7vw, 62px); line-height: .95; margin: 6px 0 8px; }
	.bol-sub { margin: 0; font-size: 14px; opacity: .85; }
	.bol-carta { padding: 32px 40px 8px; font-size: 16px; line-height: 1.7; }
	.bol-carta p { margin: 0 0 14px; }
	.bol-carta blockquote { margin: 18px 0 8px; padding: 12px 18px; border-left: 4px solid var(--oro); font-style: italic; color: var(--gris); background: rgba(189, 149, 85, .08); border-radius: 0 10px 10px 0; }
	.bol-num { padding: 20px 40px 8px; }
	.bol h2 { font-size: 32px; margin-bottom: 12px; color: var(--navy); }
	.bol-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
	.bol-kpis div { background: #fff; border-radius: 14px; padding: 16px 16px 14px; border: 1px solid rgba(0, 38, 59, .08); }
	.bol-kpis div.oro { background: var(--navy); color: #F0F0E8; }
	.bol-kpis b { display: block; font-family: 'Bebas Neue', Impact, sans-serif; font-weight: 400; font-size: 46px; line-height: 1; color: var(--oro); }
	.bol-kpis span { font-size: 13px; font-weight: 600; }
	.bol-sec { padding: 26px 40px 10px; border-top: 1px solid rgba(0, 38, 59, .1); margin-top: 18px; }
	.bol-sec > p { font-size: 15.5px; line-height: 1.7; margin: 0 0 16px; }
	.bol h3 { font-size: 12.5px; letter-spacing: .12em; text-transform: uppercase; color: var(--oro); margin: 18px 0 10px; }
	.bol-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
	.bol-barras { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
	.bol-barras li { display: grid; grid-template-columns: minmax(0, 1.2fr) 1fr auto; gap: 10px; align-items: center; font-size: 13.5px; font-weight: 600; }
	.bol-barras .nom small { display: block; font-weight: 500; font-size: 11.5px; color: var(--gris); }
	.bol-barras .bar { height: 10px; background: rgba(0, 38, 59, .08); border-radius: 6px; overflow: hidden; }
	.bol-barras .bar i { display: block; height: 100%; border-radius: 6px; }
	.bol-barras b { font-family: 'Bebas Neue', Impact, sans-serif; font-weight: 400; font-size: 20px; min-width: 2ch; text-align: right; }
	.bol-nota { font-size: 12.5px !important; color: var(--gris); font-style: italic; margin-top: 12px !important; }
	.bol-eventos { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
	.bol-eventos li { display: grid; grid-template-columns: 1.3fr 1fr 1.2fr; gap: 10px; padding: 12px 14px; background: #fff; border-radius: 12px; font-size: 13.5px; border: 1px solid rgba(0, 38, 59, .08); }
	.bol-iglesias { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
	.bol-iglesias .ig { background: #fff; border-radius: 12px; padding: 12px 14px; display: grid; gap: 3px; font-size: 13px; border: 1px solid rgba(0, 38, 59, .08); }
	.bol-iglesias.compacta { grid-template-columns: repeat(3, 1fr); gap: 8px; }
	.bol-iglesias.compacta .ig { padding: 9px 11px; font-size: 12px; }
	.bol-iglesias.compacta .ig b { font-size: 13px; }
	.bol-iglesias .ig.oro { border-color: var(--oro); background: rgba(189, 149, 85, .1); }
	.bol-iglesias .ig b { font-size: 14.5px; }
	.bol-iglesias .ig small { color: var(--gris); }
	.autos { display: flex; align-items: center; gap: 4px; margin-top: 4px; }
	.autos i { width: 18px; height: 6px; border-radius: 3px; background: rgba(0, 38, 59, .12); }
	.autos i.ok { background: var(--oro); }
	.autos em { font-style: normal; font-size: 11.5px; color: var(--gris); margin-left: 6px; }
	.bol-acts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
	.act { margin: 0; background: #fff; border-radius: 14px; overflow: hidden; border: 1px solid rgba(0, 38, 59, .08); break-inside: avoid; }
	.act img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; display: block; background: rgba(0, 38, 59, .08); }
	.act figcaption { padding: 12px 14px 14px; display: grid; gap: 3px; font-size: 12.5px; color: var(--gris); }
	.act .tipo { font-size: 10.5px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--oro); }
	.act b { font-size: 15px; color: var(--navy); }
	.act p { margin: 6px 0 0; font-size: 13px; line-height: 1.55; color: var(--navy); }
	.bol-interno .tag { font-family: Montserrat, sans-serif; font-size: 11px; vertical-align: middle; background: var(--navy); color: #F0F0E8; padding: 3px 8px; border-radius: 99px; letter-spacing: .04em; }
	.bol-cierre { margin-top: 22px; padding: 30px 40px 34px; background: var(--navy); color: #F0F0E8; font-size: 15.5px; line-height: 1.7; }
	.bol-cierre p { margin: 0 0 12px; }
	.bol-cierre .firma b { color: var(--oro); }
	.bol-pie { font-size: 12px; opacity: .7; margin-top: 18px !important; }
	@media (max-width: 700px) {
		.bol { border-radius: 0; }
		.bol-head { padding: 24px 18px 20px; gap: 14px; }
		.bol-head img { width: 60px; }
		.bol-carta, .bol-num, .bol-sec, .bol-cierre { padding-left: 18px; padding-right: 18px; }
		.bol-kpis { grid-template-columns: repeat(2, 1fr); }
		.bol-2col, .bol-iglesias, .bol-acts { grid-template-columns: 1fr; }
		.bol-eventos li { grid-template-columns: 1fr; gap: 2px; }
		.bol-iglesias.compacta { grid-template-columns: 1fr 1fr; }
	}
	@media print {
		.bol { box-shadow: none; border-radius: 0; max-width: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
		.bol-sec, .bol-num { break-inside: auto; }
		.bol h2, .bol h3 { break-after: avoid; }
		.bol-kpis div, .ig, .bol-eventos li { break-inside: avoid; }
	}
</style>
