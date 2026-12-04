<script>
	// Gestión › Equipo y accesos: quién entra a la app y con qué rol (solo el administrador).
	import { enhance } from '$app/forms';
	import { toast } from '#lib/ui.svelte.js';
	import { REGIONS, RG, ROLE_LBL } from '#lib/catalog.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	const DESC = {
		admin: 'Todo, incluidos accesos, Sincronización, Recordatorios y Bots, y el seguimiento del coordinador.',
		direction: 'Ve y edita todo (fichas, evaluaciones, presupuesto, reporte, medios), menos lo técnico y el seguimiento del coordinador.',
		region_leader: 'El pipeline de toda la red, evaluaciones, actividades y el presupuesto de su región.',
		evaluator: 'El pipeline y las evaluaciones, con «Solo equipo», para preparar las evaluaciones presenciales.',
		member: 'Pastor de una iglesia miembro: el mapa, actividades y medios.'
	};
	let rol = $state('direction');
	let ocupado = $state(false);
	const fecha = $derived(new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', year: 'numeric' }));
	const fechaHora = $derived(new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
	const enviar = () => { ocupado = true; return async (/** @type {any} */ { update, result }) => { ocupado = false; await update({ reset: result.type === 'success' }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else if (result.data?.ok) toast(result.data.ok); }; };
	/** @param {string} msg */
	const confirmar = (msg) => (/** @type {any} */ { cancel }) => { if (!confirm(msg)) { cancel(); return; } return enviar(); };
	const etiqueta = (/** @type {any} */ r) => t(ROLE_LBL[/** @type {keyof typeof ROLE_LBL} */ (r.role)] ?? r.role) + (r.region_id ? ` · ${t(RG[r.region_id]?.name ?? r.region_id)}` : '');
	const iniciales = (/** @type {string} */ s) => s.replace(/[^\p{L}\s@.]/gu, '').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
</script>

<svelte:head><title>{t('Equipo y accesos')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv eq">
		<div class="eyebrow">{t('Gestión')}</div>
		<h1 class="bebas">{t('Equipo y accesos')}</h1>
		<p class="p-sub">{t('Quién entra a la app y con qué rol. Cada persona entra con su cuenta de Google o con un link a su email: no hay contraseñas. Los evaluadores también se invitan al armar una evaluación, y los plantadores desde «Vista del plantador».')}</p>

		<div class="eq-caja">
			<h2>{t('Dar acceso')}</h2>
			<form class="eq-form" method="POST" action="?/invitar" use:enhance={enviar}>
				<label><span>{t('Email')}</span><input class="field" type="email" name="email" required placeholder="nombre@acts29.com" autocomplete="off" /></label>
				<label><span>{t('Rol')}</span>
					<select class="field" name="role" bind:value={rol}>{#each data.roles as r (r)}<option value={r}>{t(ROLE_LBL[/** @type {keyof typeof ROLE_LBL} */ (r)])}</option>{/each}</select>
				</label>
				{#if rol === 'region_leader'}
					<label><span>{t('Región')}</span><select class="field" name="region" required><option value="">{t('Elige la región')}</option>{#each REGIONS as g (g.id)}<option value={g.id}>{t(g.name)}</option>{/each}</select></label>
				{/if}
				<p class="eq-desc">{t(DESC[/** @type {keyof typeof DESC} */ (rol)])}</p>
				{#if data.avisar}<label class="eq-chk"><input type="checkbox" name="avisar" checked /> {t('Avisarle por email cómo entrar')}</label>{/if}
				<div><button class="btn" disabled={ocupado}>{ocupado ? t('Guardando…') : t('Dar acceso')}</button></div>
			</form>
			<p class="eq-nota">{t('Si la persona ya entró alguna vez, el acceso queda al instante. Si no, se aplica solo la primera vez que entre con ese email.')}</p>
		</div>

		<h2 class="eq-t">{t('Con acceso')} <span>{data.equipo.length}</span></h2>
		<div class="eq-lista">
			{#each data.equipo as u (u.id)}
				<article class="eq-u">
					<span class="eq-av">{#if u.foto}<img src={u.foto} alt="" referrerpolicy="no-referrer" />{:else}{iniciales(u.nombre || u.email)}{/if}</span>
					<div class="eq-q">
						<b>{u.nombre || u.email}{#if u.yo}&nbsp;<small class="eq-yo">{t('(tú)')}</small>{/if}</b>
						{#if u.nombre || u.cargo}<small>{[u.nombre ? u.email : '', u.cargo].filter(Boolean).join(' · ')}</small>{/if}
						<small class="eq-ult">{u.ultimo ? t('Último ingreso: {f}', { f: fechaHora.format(new Date(u.ultimo)) }) : t('Todavía no entró')}</small>
					</div>
					<div class="eq-roles">
						{#each u.roles as r (r.role + (r.region_id ?? ''))}
							<span class="eq-rol">
								{etiqueta(r)}
								{#if !(u.yo && r.role === 'admin')}
									<form method="POST" action="?/quitarRol" use:enhance={confirmar(t('¿Quitarle a {quien} el rol «{rol}»?', { quien: u.nombre || u.email, rol: etiqueta(r) }))}>
										<input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="role" value={r.role} /><input type="hidden" name="region" value={r.region_id ?? ''} />
										<button class="eq-x" aria-label={t('Quitar el rol {rol}', { rol: etiqueta(r) })} title={t('Quitar este rol')}>✕</button>
									</form>
								{/if}
							</span>
						{/each}
					</div>
				</article>
			{/each}
		</div>

		<h2 class="eq-t">{t('Invitaciones pendientes')} <span>{data.pendientes.length}</span></h2>
		{#if data.pendientes.length}
			<div class="eq-lista">
				{#each data.pendientes as i (i.id)}
					<article class="eq-u pend">
						<span class="eq-av">{iniciales(i.email)}</span>
						<div class="eq-q"><b>{i.email}</b><small>{etiqueta(i)} · {t('invitada el {f}', { f: fecha.format(new Date(i.created_at)) })}</small><small class="eq-ult">{t('Todavía no entró')}</small></div>
						<div class="eq-roles">
							<form method="POST" action="?/borrarInvitacion" use:enhance={confirmar(t('¿Borrar la invitación de {email}?', { email: i.email }))}>
								<input type="hidden" name="id" value={i.id} /><button class="btn ghost">{t('Borrar')}</button>
							</form>
						</div>
					</article>
				{/each}
			</div>
		{:else}<p class="empty-note">{t('No hay invitaciones sin usar.')}</p>{/if}
	</div>
</section>

<style>
	.eq { max-width: 980px; }
	.eq-caja { margin: 18px 0 26px; padding: 18px; border-radius: 18px; border: 1px solid var(--line-2); background: rgba(0, 26, 41, .35); }
	.eq-caja h2, .eq-t { font-size: 13px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); margin: 0 0 12px; }
	.eq-t span { color: var(--gold-2); margin-left: 6px; }
	.eq-form { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
	.eq-form label { display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); flex: 1 1 220px; min-width: 0; }
	.eq-form .field { min-width: 0; width: 100%; text-transform: none; letter-spacing: 0; font-weight: 400; }
	.eq-desc { flex: 1 1 100%; margin: 0; font-size: 13px; color: var(--muted); }
	.eq-form label.eq-chk { flex: 1 1 100%; flex-direction: row; align-items: center; gap: 8px; text-transform: none; letter-spacing: 0; font-weight: 500; font-size: 13px; color: var(--ink); }
	.eq-chk input { accent-color: var(--gold); width: 18px; height: 18px; }
	.eq-nota { margin: 12px 0 0; font-size: 12.5px; color: var(--dim); }
	.eq-lista { display: flex; flex-direction: column; gap: 8px; margin-bottom: 26px; }
	.eq-u { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--line); background: rgba(240, 240, 232, .03); }
	.eq-u.pend { border-style: dashed; }
	.eq-av { width: 40px; height: 40px; border-radius: 50%; overflow: hidden; display: grid; place-items: center; background: var(--navy-3); font-size: 12px; font-weight: 700; color: var(--ink); }
	.eq-av img { width: 100%; height: 100%; object-fit: cover; }
	.eq-q { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.eq-q b { font-size: 14px; }
	.eq-q small { font-size: 12px; color: var(--muted); overflow-wrap: anywhere; }
	.eq-q .eq-ult { color: var(--dim); }
	.eq-yo { color: var(--gold-2) !important; font-weight: 600; }
	.eq-roles { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
	.eq-rol { display: inline-flex; align-items: center; gap: 4px; padding: 4px 6px 4px 11px; border-radius: 999px; background: rgba(189, 149, 85, .14); color: var(--gold-2); font-size: 12px; font-weight: 600; }
	.eq-rol form { display: contents; }
	.eq-x { width: 22px; height: 22px; border-radius: 50%; border: 0; background: transparent; color: var(--muted); cursor: pointer; font-size: 11px; display: grid; place-items: center; }
	.eq-x:hover { background: rgba(240, 122, 107, .2); color: var(--danger); }
	@media (max-width: 700px) { .eq-u { grid-template-columns: auto minmax(0, 1fr); } .eq-roles { grid-column: 1 / -1; justify-content: flex-start; } }
</style>
