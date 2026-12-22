<script>
	import '../maqueta.css';
	import '../app-extra.css';
	import { page, navigating } from '$app/state';
	import Calendario from '#lib/components/Calendario.svelte';
	import { GROUPS, VIEWS, viewOf } from '#lib/access.js';
	import { ROLE_LBL, RG } from '#lib/catalog.js';
	import { ui, closeFicha, closeIglesia } from '#lib/ui.svelte.js';
	import { t } from '#lib/i18n.svelte.js';
	import Ficha from '#lib/components/Ficha.svelte';
	import FichaIglesia from '#lib/components/FichaIglesia.svelte';

	/** @type {{ data: import('./$types').LayoutData, children: import('svelte').Snippet }} */
	let { data, children } = $props();

	const ICONS = {
		red: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
		dec: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h9"/>',
		pipe: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 010 6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
		acts: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
		media: '<path d="M4 10v4h3l6 4V6L7 10H4z"/><path d="M17 9a4 4 0 010 6"/>',
		admin: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
	};

	const authed = $derived(!!data.user && data.roles.length > 0);
	// link público para sustentadores (/p/…): se ve igual con o sin cuenta, sin el menú de la app
	const publica = $derived(page.url.pathname.startsWith('/p/'));

	// Mientras carga otra página: barra arriba y la pestaña tocada marcada, para que no parezca trancado
	const yendoA = $derived(navigating.to?.url.pathname ?? null);
	/** @param {string} href */
	const vaA = (href) => !!yendoA && yendoA === new URL(href, 'http://x').pathname;
	// la barra aparece si la carga tarda más de un instante (así no parpadea en las páginas rápidas)
	let cargando = $state(false);
	$effect(() => {
		if (!yendoA) { cargando = false; return; }
		const t0 = setTimeout(() => (cargando = true), 120);
		return () => clearTimeout(t0);
	});
	const current = $derived(viewOf(page.url.pathname, page.url.search));
	const groups = $derived(GROUPS.map((g) => ({ ...g, views: g.views.filter((v) => data.views.includes(v)) })).filter((g) => g.views.length));
	const group = $derived(groups.find((g) => current && g.views.includes(current)));

	// Al volver a un grupo se abre la última sub-pestaña usada
	/** @type {Record<string, string>} */
	const lastIn = $state({});
	$effect(() => { if (group && current) lastIn[group.id] = current; });
	// En el celular la fila de sub-pestañas se desliza: que la activa quede a la vista
	$effect(() => {
		current;
		const id = setTimeout(() => {
			const a = document.querySelector('.subnav [aria-current="page"]');
			const s = a?.parentElement;
			if (!a || !s) return;
			const r = a.getBoundingClientRect(), rs = s.getBoundingClientRect();
			if (r.right > rs.right) s.scrollLeft += r.right - rs.right + 16;
			else if (r.left < rs.left) s.scrollLeft -= rs.left - r.left + 16;
		}, 60);
		return () => clearTimeout(id);
	});
	/** @param {{ id: string, views: string[] }} g */
	const groupHref = (g) => VIEWS[/** @type {keyof typeof VIEWS} */ (lastIn[g.id] && g.views.includes(lastIn[g.id]) ? lastIn[g.id] : g.views[0])].href;

	const initials = $derived((data.me?.name || '?').replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((/** @type {string} */ w) => w[0]).join('').toUpperCase());
	let menuOpen = $state(false);

	// «Instalar la app» (Chrome y Android): el navegador avisa cuando se puede instalar
	/** @type {any} */ let pedidoInstalar = $state(null);
	$effect(() => {
		const guardar = (/** @type {Event} */ e) => { e.preventDefault(); pedidoInstalar = e; };
		const listo = () => { pedidoInstalar = null; };
		window.addEventListener('beforeinstallprompt', guardar);
		window.addEventListener('appinstalled', listo);
		return () => { window.removeEventListener('beforeinstallprompt', guardar); window.removeEventListener('appinstalled', listo); };
	});
	async function instalar() {
		menuOpen = false;
		const p = pedidoInstalar;
		if (!p) return;
		p.prompt();
		await p.userChoice;
		pedidoInstalar = null;
	}

	/** @type {HTMLElement | undefined} */
	let headerEl = $state();
	$effect(() => {
		const el = headerEl;
		if (!el) return;
		const set = () => document.documentElement.style.setProperty('--hh', el.offsetHeight + 'px');
		set();
		const ro = new ResizeObserver(set);
		ro.observe(el);
		return () => ro.disconnect();
	});
	$effect(() => {
		if (!menuOpen) return;
		const close = (/** @type {Event} */ e) => { if (!(/** @type {HTMLElement} */ (e.target).closest('.me-wrap'))) menuOpen = false; };
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') menuOpen = false; };
		document.addEventListener('click', close);
		document.addEventListener('keydown', esc);
		return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
	});
	// Cerrar la ficha al cambiar de página
	$effect(() => { page.url.pathname; closeFicha(); closeIglesia(); menuOpen = false; });
</script>

{#if publica}
	{@render children()}
{:else if authed}
	<header bind:this={headerEl}>
		<a class="logo-link" href="/" aria-label={t('Inicio')}><img class="logo" src="/marca/AL-Whitea29-recorte.png" alt={t('Acts 29 América Latina')} /></a>
		<span class="divider" aria-hidden="true"></span>
		{#if groups.length > 1}
			<nav class="nav" aria-label={t('Secciones')}>
				{#each groups as g (g.id)}
					<a href={groupHref(g)} aria-current={group?.id === g.id ? 'page' : undefined} data-sveltekit-preload-data="tap" class:yendo={vaA(groupHref(g))} aria-busy={vaA(groupHref(g)) || undefined}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">{@html ICONS[/** @type {keyof typeof ICONS} */ (g.id)]}</svg><span>{t(g.label)}</span>{#if g.id === 'pipe' && data.mensajesNuevos}<i class="punto" aria-label={t('{n} mensajes nuevos', { n: data.mensajesNuevos })}></i>{:else if g.id === 'dec' && data.decisionesNuevas}<i class="punto" aria-label={t('{n} decisiones pendientes', { n: data.decisionesNuevas })}></i>{/if}
					</a>
				{/each}
			</nav>
		{/if}
		<span class="spacer"></span>
		<div class="me-wrap">
			<button type="button" class="me" aria-haspopup="menu" aria-expanded={menuOpen} aria-current={current === 'profile' ? 'page' : undefined} title={data.me?.name} onclick={() => (menuOpen = !menuOpen)}>{#if data.me?.avatar}<img class="me-foto" src={data.me.avatar} alt="" referrerpolicy="no-referrer" />{:else}{initials}{/if}</button>
			<div class="me-menu" role="menu" hidden={!menuOpen}>
				<div class="who">
					<b>{data.me?.name}</b><small>{data.user?.email}</small>
					<div class="rl">{#each data.roles as r}<span class="chip">{t(ROLE_LBL[r.role])}{r.region_id ? ' · ' + t(RG[r.region_id]?.name ?? '') : ''}</span>{/each}</div>
				</div>
				<a role="menuitem" href="/cuenta" onclick={() => (menuOpen = false)}>{t('Mi cuenta')}</a>
				{#if data.views.includes('profile')}<a role="menuitem" href="/perfil">{t('Mi perfil en la red')}</a>{/if}
				<form method="POST" action="/auth/idioma" data-sveltekit-reload onsubmit={() => (menuOpen = false)}>
					<input type="hidden" name="lang" value={data.lang === 'en' ? 'es' : 'en'} />
					<input type="hidden" name="volver" value={page.url.pathname + page.url.search} />
					<button role="menuitem" type="submit" lang={data.lang === 'en' ? 'es' : 'en'}>{data.lang === 'en' ? 'Ver en español' : 'View in English'}</button>
				</form>
				{#if pedidoInstalar}<button role="menuitem" type="button" onclick={instalar}>{t('Instalar la app')}</button>{/if}
				{#if data.caps?.team}<a role="menuitem" href="/ayuda" onclick={() => (menuOpen = false)}>{t('Cómo usar la app')}</a>{/if}
				<form method="POST" action="/auth/salir"><button role="menuitem" type="submit">{t('Salir')}</button></form>
			</div>
		</div>
		{#if group && group.views.length > 1}
			<div class="subnav" role="tablist" aria-label={t('Sub-secciones')}>
				{#each group.views as v (v)}
					<a role="tab" href={VIEWS[/** @type {keyof typeof VIEWS} */ (v)].href} aria-selected={v === current} aria-current={v === current ? 'page' : undefined} class:yendo={vaA(VIEWS[/** @type {keyof typeof VIEWS} */ (v)].href)} aria-busy={vaA(VIEWS[/** @type {keyof typeof VIEWS} */ (v)].href) || undefined}>{t(VIEWS[/** @type {keyof typeof VIEWS} */ (v)].label)}{#if v === 'planter' && data.mensajesNuevos} <b class="cuenta-nuevos">{data.mensajesNuevos}</b>{/if}</a>
				{/each}
			</div>
		{/if}
	</header>
	<main>
		{@render children()}
	</main>
	{#if ui.ficha !== null}
		<Ficha id={ui.ficha} caps={data.caps} />
	{/if}
	{#if ui.iglesia !== null}
		<FichaIglesia id={ui.iglesia} caps={data.caps} />
	{/if}
{:else if data.user}
	<!-- Entró, pero todavía no tiene un rol asignado -->
	<main class="state-page" style="height:auto">
		<section class="state-card">
			<img src="/marca/AL-Whitea29.png" alt="Acts 29 América Latina" style="height:40px;width:auto;align-self:flex-start" />
			<h1 class="bebas">{t('Tu cuenta todavía no tiene acceso')}</h1>
			<p>{t('Entraste como')} <b>{data.user.email}</b>. {t('Para ver la app, el coordinador tiene que darte un rol. Escríbele y avísale con qué email entraste.')}</p>
			<form method="POST" action="/auth/salir"><button class="btn ghost" type="submit">{t('Salir y entrar con otra cuenta')}</button></form>
		</section>
	</main>
{:else}
	{@render children()}
{/if}

<div id="toast" role="status" class:show={!!ui.toast}>{ui.toast}</div>
<div class="carga" class:on={cargando} role="progressbar" aria-label={t('Cargando…')} aria-hidden={!cargando}></div>
<Calendario />
