<script>
	// §8: email tipo desde la ficha (solo admin). Crea el borrador en el Gmail de quien usa la app,
	// o lo envía directo con confirmación, y lo deja en el historial (registrar_email).
	import { onMount } from 'svelte';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { copiarTexto } from '#lib/copiar.js';
	import { PLANTILLAS_FICHA, GRUPOS, firmaLang, ordenadas } from '#lib/emails-ficha.js';
	import { primerNombre, linkGmail } from '#lib/emails.js';
	import { prepararGoogle, permisoGmail, armarEmail, crearBorrador, enviarEmail, linkBorradores } from '#lib/gmail.js';

	/** @type {{ p: any, onCambio: () => Promise<void> | void, onCerrar: () => void }} */
	let { p, onCambio, onCerrar } = $props();

	let cuenta = $state('');
	let yo = $state(/** @type {{ name: string | null, title: string | null }} */ ({ name: null, title: null }));
	/** @type {{ name: string, email: string | null }[]} */
	let evaluadores = $state([]);
	let evaluacion = $state('');

	const lista = $derived(ordenadas(p.stage));
	let tplId = $state('');
	let lang = $state(/** @type {'es'|'en'} */ ('es'));
	let asunto = $state('');
	let cuerpo = $state('');
	let conCopia = $state(true);
	let ocupado = $state(/** @type {''|'borrador'|'enviado'|'manual'} */ (''));
	let aviso = $state(/** @type {{ texto: string, link: string } | null} */ (null));

	const tpl = $derived(PLANTILLAS_FICHA.find((t) => t.id === tplId) ?? lista[0]);
	const fMes = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' });
	const fMesEn = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

	onMount(async () => {
		prepararGoogle().catch(() => {});
		const c = sb();
		const { data: u } = await c.auth.getUser();
		cuenta = u.user?.email ?? '';
		const [{ data: perfil }, { data: apl }] = await Promise.all([
			u.user ? c.from('profiles').select('full_name, title').eq('id', u.user.id).maybeSingle() : Promise.resolve({ data: null }),
			c.from('assessment_event_applicants').select('event:assessment_events(id, city, start_date, evaluators:assessment_event_evaluators(name, email, status))').eq('person_id', p.id)
		]);
		yo = { name: perfil?.full_name ?? null, title: perfil?.title ?? null };
		// la última evaluación presencial a la que fue: sus evaluadores reciben «Condiciones terminadas»
		const ev = (apl ?? []).map((/** @type {any} */ x) => x.event).filter(Boolean).sort((/** @type {any} */ a, /** @type {any} */ b) => b.start_date.localeCompare(a.start_date))[0];
		if (ev) {
			evaluadores = (ev.evaluators ?? []).filter((/** @type {any} */ v) => v.status !== 'declined');
			const d = new Date(ev.start_date + 'T12:00:00Z');
			evaluacion = ev.city ? `${ev.city}|${fMes.format(d)}|${fMesEn.format(d)}` : '';
		}
		cargar(lista[0].id, 'es');
	});

	/** @returns {import('#lib/emails-ficha.js').Ctx} */
	function ctx() {
		const [ciudadEv, mes, mesEn] = evaluacion.split('|');
		return {
			nombre: `${p.first_name} ${p.last_name}`.trim(),
			iglesia: p.church?.name ?? p.church_name ?? '',
			ciudad: p.city ?? '', pais: p.country ?? '',
			conyuge: primerNombre(p.spouse_name ?? ''),
			evaluacion: ciudadEv ? (lang === 'en' ? `at the in-person assessment in ${ciudadEv} (${mesEn})` : `en la evaluación presencial de ${ciudadEv}, en ${mes}`) : ''
		};
	}
	/** @param {string} id @param {'es'|'en'} l */
	function cargar(id, l) {
		tplId = id; lang = l; aviso = null;
		const t = PLANTILLAS_FICHA.find((x) => x.id === id) ?? lista[0];
		const c = ctx();
		asunto = t[l].subj(c);
		cuerpo = t[l].body(c) + firmaLang(yo, l);
		conCopia = true;
	}

	/** @type {{ key: string, name: string, first: string, to: string[], cc: string[], bcc: string[] }[]} */
	const dest = $derived(tpl?.to === 'evaluadores'
		? evaluadores.map((v, i) => ({ key: 'v' + i, name: v.name, first: primerNombre(v.name), to: v.email ? [v.email] : [], cc: [], bcc: tpl.bcc ?? [] }))
		: [{ key: 'p', name: `${p.first_name} ${p.last_name}`, first: primerNombre(p.first_name), to: p.email ? [p.email] : [],
			cc: tpl?.ccConyuge && conCopia && p.spouse_email ? [p.spouse_email] : [], bcc: tpl?.bcc ?? [] }]);
	const conEmail = $derived(dest.filter((d) => d.to.length));
	const texto = (/** @type {string} */ s, /** @type {string} */ first) => s.replaceAll('{nombre}', first);

	/** @param {'borrador'|'enviado'|'manual'} como */
	async function registrar(como) {
		const { error } = await sb().rpc('registrar_email', { p_person: p.id, p_plantilla: lang === 'en' ? `${tpl.name} (inglés)` : tpl.name, p_como: como });
		if (error) toast('El email salió, pero no quedó en el historial: ' + error.message);
		await onCambio();
	}
	/** @param {'borrador'|'enviado'} como */
	async function gmail(como) {
		if (!conEmail.length) { toast(tpl.to === 'evaluadores' ? 'Sus evaluadores no tienen email cargado.' : 'Esta persona no tiene email cargado.'); return; }
		ocupado = como;
		try {
			// primero el permiso: la ventana de Google tiene que abrirse justo después del clic
			const tk = await permisoGmail(cuenta);
			const n = conEmail.length;
			if (como === 'enviado' && !confirm(`¿Enviar ahora «${asunto}» a ${conEmail.map((d) => d.to[0]).join(', ')} desde ${cuenta}? Una vez enviado no se puede deshacer.`)) return;
			let ok = 0;
			for (const d of conEmail) {
				const raw = armarEmail({ to: d.to, cc: d.cc, bcc: d.bcc, asunto: texto(asunto, d.first), cuerpo: texto(cuerpo, d.first) });
				await (como === 'borrador' ? crearBorrador(tk, raw) : enviarEmail(tk, raw));
				ok++;
			}
			aviso = como === 'borrador'
				? { texto: `Listo: ${ok === 1 ? 'borrador creado' : `${ok} borradores creados`} en ${cuenta}. Revísalo en Gmail${tpl.nota && /[Aa]djunta/.test(tpl.nota) ? ', agrega el adjunto' : ''} y envíalo desde ahí.`, link: linkBorradores(cuenta) }
				: { texto: `Listo: ${ok === 1 ? 'email enviado' : `${ok} emails enviados`} desde ${cuenta}.`, link: '' };
			if (ok < n) toast(`${n - ok} no se pudieron crear.`);
			await registrar(como);
		} catch (err) { toast(/** @type {Error} */ (err).message); }
		finally { ocupado = ''; }
	}
	async function marcar() { ocupado = 'manual'; await registrar('manual'); ocupado = ''; toast('Marcado como enviado. Queda en el historial.'); onCerrar(); }
	async function copiar() {
		toast((await copiarTexto(`${asunto}\n\n${cuerpo}`)) ? 'Texto copiado.' : 'No se pudo copiar: selecciona el texto y cópialo a mano.');
	}
</script>

<div class="fe">
	<div class="fe-dos">
		<label>Plantilla
			<select class="field" value={tplId} onchange={(e) => cargar(/** @type {HTMLSelectElement} */ (e.currentTarget).value, lang)}>
				{#each Object.entries(GRUPOS) as [g, gn] (g)}
					<optgroup label={gn}>{#each lista.filter((t) => t.grupo === g) as t (t.id)}<option value={t.id}>{t.name}</option>{/each}</optgroup>
				{/each}
			</select>
		</label>
		<div class="fe-lang" role="group" aria-label="Idioma del email">
			<span>Idioma</span>
			<div>{#each [['es', 'Español'], ['en', 'Inglés']] as [k, n] (k)}<button type="button" class="chip-t" aria-pressed={lang === k} onclick={() => cargar(tplId, /** @type {'es'|'en'} */ (k))}>{n}</button>{/each}</div>
		</div>
	</div>

	{#if tpl?.grupo === 'redflag'}<p class="fe-rf">Respuesta para una situación delicada: revisa el texto con cuidado y adáptalo a su caso antes de enviarlo.</p>{/if}
	{#if tpl?.nota}<p class="empty-note">{tpl.nota}</p>{/if}

	<dl class="fe-dest">
		<dt>Para</dt>
		<dd>{#each dest as d (d.key)}<span class="chip {d.to.length ? '' : 'late'}">{d.name}{d.to.length ? ` · ${d.to[0]}` : ' · sin email'}</span> {:else}<span class="empty-note">{tpl?.to === 'evaluadores' ? 'No tiene una evaluación presencial con evaluadores cargados.' : '—'}</span>{/each}</dd>
		{#if tpl?.ccConyuge}
			<dt>Copia</dt>
			<dd>{#if p.spouse_email}<label class="fe-check"><input type="checkbox" bind:checked={conCopia} /> {p.spouse_name ?? 'Esposa'} · {p.spouse_email}</label>{:else}<span class="empty-note">Su esposa no tiene email cargado.</span>{/if}</dd>
		{/if}
		{#if tpl?.bcc?.length}<dt>Copia oculta</dt><dd>{tpl.bcc.join(', ')}</dd>{/if}
	</dl>

	<label>Asunto<input class="field" bind:value={asunto} /></label>
	<label>Texto <small>«{'{nombre}'}» se cambia por el nombre de cada persona</small><textarea class="field" rows="12" bind:value={cuerpo}></textarea></label>

	{#if aviso}<p class="fe-ok" role="status">{aviso.texto}{#if aviso.link} <a href={aviso.link} target="_blank" rel="noopener">Abrir borradores</a>{/if}</p>{/if}

	<div class="fe-fila">
		<button class="btn" disabled={!!ocupado} onclick={() => gmail('borrador')}>{ocupado === 'borrador' ? 'Creando…' : 'Crear borrador en Gmail'}</button>
		<button class="btn ghost" disabled={!!ocupado} onclick={() => gmail('enviado')}>{ocupado === 'enviado' ? 'Enviando…' : 'Enviar ahora'}</button>
		{#if conEmail.length === 1}<a class="btn ghost" href={linkGmail({ cuenta, to: conEmail[0].to, cc: conEmail[0].cc, bcc: conEmail[0].bcc, asunto: texto(asunto, conEmail[0].first), cuerpo: texto(cuerpo, conEmail[0].first) })} target="_blank" rel="noopener">Abrir en Gmail</a>{/if}
		<button class="btn ghost" disabled={!!ocupado} onclick={marcar}>Marcar como enviado</button>
		<button class="btn ghost" onclick={copiar}>Copiar texto</button>
		<button class="btn ghost" onclick={onCerrar}>Cerrar</button>
	</div>
	<p class="empty-note">Sale desde {cuenta || 'tu cuenta de Google'}. Lo que crees, envíes o marques queda en el historial de la ficha.</p>
</div>

<style>
	.fe { display: grid; gap: 10px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); }
	.fe label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.fe label small { font-size: 11.5px; opacity: .8; }
	.fe .field { width: 100%; }
	.fe textarea { resize: vertical; font: inherit; font-size: 16px; line-height: 1.45; }
	.fe-dos { display: grid; gap: 10px; }
	.fe-lang { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
	.fe-lang > div { display: flex; gap: 6px; }
	.fe-lang button[aria-pressed='true'] { background: var(--gold); color: var(--deep); border-color: var(--gold); }
	.fe-dest { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; font-size: 13px; margin: 0; }
	.fe-dest dt { color: var(--muted); font-size: 12px; padding-top: 4px; }
	.fe-dest dd { margin: 0; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; min-width: 0; overflow-wrap: anywhere; }
	.fe-check { display: flex !important; align-items: center; gap: 8px; font-size: 13px !important; color: var(--ink) !important; }
	.fe-rf { font-size: 13px; padding: 10px 12px; border-radius: 12px; border: 1px solid rgba(240, 122, 107, .35); background: rgba(240, 122, 107, .08); }
	.fe-ok { font-size: 13px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); background: rgba(189, 149, 85, .1); }
	.fe-ok a { color: var(--gold-2); font-weight: 700; }
	.fe-fila { display: flex; flex-wrap: wrap; gap: 8px; }
	.fe-fila .btn:disabled { opacity: .5; }
	@media (min-width: 560px) { .fe-dos { grid-template-columns: 1fr auto; align-items: end; } }
</style>
