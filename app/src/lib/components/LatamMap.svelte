<script module>
	import MAP from '#lib/map/latam.json';

	/** Proyección Mercator precalculada (la misma que usó scripts/build-map.mjs) */
	/** @param {[number, number] | number[]} ll [lon, lat] @returns {[number, number]} */
	export function project([lon, lat]) {
		const r = Math.PI / 180;
		return [MAP.t[0] + MAP.k * lon * r, MAP.t[1] - MAP.k * Math.log(Math.tan(Math.PI / 4 + (lat * r) / 2))];
	}
</script>

<script>
	import { onMount } from 'svelte';
	import { REGIONS } from '#lib/catalog.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @typedef {{ key: string, ll: number[], n: number, city: string }} MapDot */
	/**
	 * @type {{
	 *   totals: Record<string, number>,
	 *   active: string | null,
	 *   dots: MapDot[],
	 *   highlight: { ll: number[], name: string } | null,
	 *   onopen: (id: string) => void,
	 *   onhover: (id: string | null, ev?: PointerEvent) => void,
	 *   onmove: (ev: PointerEvent) => void
	 * }}
	 */
	let { totals, active, dots, highlight, onopen, onhover, onmove } = $props();

	const VW = MAP.vw, VH = MAP.vh;
	const R = /** @type {Record<string, { d: string[], bounds: number[][] }>} */ (MAP.regions);
	const labels = REGIONS.map((r) => ({ ...r, xy: project(r.label) }));
	const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	let hovering = $state(false);
	/** región con el puntero encima de su nombre (el nombre puede quedar fuera de la región, p. ej. Centroamérica) */
	let hovLbl = $state(/** @type {string | null} */ (null));
	let ready = $state(false);
	/** @type {SVGGElement | undefined} */
	let regionsG = $state();

	// Zoom: a la región abierta y, si hay una iglesia elegida, a su ubicación
	const zoom = $derived.by(() => {
		if (!active) return { k: 1, css: '' };
		const [[x0, y0], [x1, y1]] = R[active].bounds;
		let k = Math.min(7, 0.78 / Math.max((x1 - x0) / VW, (y1 - y0) / VH));
		let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
		if (highlight) {
			[cx, cy] = project(highlight.ll);
			k = Math.min(16, Math.max(k * 2.2, 6));
		}
		return { k, css: `translate(${VW / 2 - k * cx}px,${VH / 2 - k * cy}px) scale(${k})` };
	});
	const K = $derived(zoom.k);
	const hl = $derived(highlight ? project(highlight.ll) : null);
	const pts = $derived(acomodar(dots, K));

	/**
	 * Etiquetas de ciudades sin que se pisen (30 nov 2026).
	 * En la ubicación exacta queda un punto; la etiqueta (círculo con el número + nombre) se pone al lado
	 * si hay lugar, y si no, se prueba en otras posiciones alrededor, cada vez más lejos. Si quedó lejos,
	 * una línea punteada la une con su ciudad. Se calcula en «unidades de pantalla» (mapa × zoom), porque
	 * el tamaño de las etiquetas no cambia con el zoom.
	 * @param {MapDot[]} lista @param {number} k
	 */
	function acomodar(lista, k) {
		const FS = 21, LETRA = FS * 0.62, SEP = 7;
		const rDe = (/** @type {number} */ n) => Math.min(24, 14 + n * 1.1);
		const items = lista.map((d) => { const [x, y] = project(d.ll); return { ...d, X: x * k, Y: y * k }; });
		/** @type {number[][]} */ const cajas = [];
		const solapa = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
		// ángulos a probar (grados): primero a los costados, después en diagonal y arriba/abajo
		const ANG = [0, 180, -35, 35, -145, 145, -90, 90, -60, 60, -120, 120];
		const DIST = [0, 34, 56, 82, 112, 150];
		const salida = [];
		for (const it of [...items].sort((a, b) => b.n - a.n || a.Y - b.Y)) {
			const r = rDe(it.n), w = it.city.length * LETRA, h = Math.max(2 * r, FS + 8);
			/** @type {any} */ let mejor = null;
			buscar: for (const d of DIST) {
				for (const g of d === 0 ? [0] : ANG) {
					const bx = it.X + Math.cos(g * Math.PI / 180) * d, by = it.Y + Math.sin(g * Math.PI / 180) * d;
					const izq = d > 0 && Math.cos(g * Math.PI / 180) < -0.2; // del lado izquierdo, el nombre va a la izquierda
					const caja = izq ? [bx - r - SEP - w, by - h / 2, bx + r, by + h / 2] : [bx - r, by - h / 2, bx + r + SEP + w, by + h / 2];
					let costo = 0;
					for (const c of cajas) costo += solapa(caja, c);
					// no tapar la ubicación de otras ciudades (ni la propia, si la etiqueta se alejó)
					for (const o of items) {
						if (o === it && d === 0) continue;
						if (o.X > caja[0] - 6 && o.X < caja[2] + 6 && o.Y > caja[1] - 6 && o.Y < caja[3] + 6) costo += 400;
					}
					costo += d * 0.5; // a igual choque, más cerca
					if (!mejor || costo < mejor.costo) mejor = { costo, bx, by, izq, caja, d };
					if (costo === d * 0.5) break buscar; // sin choques: listo
				}
			}
			cajas.push(mejor.caja);
			// la línea punteada sale del punto y termina en el borde del círculo
			const dx = mejor.bx - it.X, dy = mejor.by - it.Y, L = Math.hypot(dx, dy) || 1;
			salida.push({
				...it, r, lejos: mejor.d > 0, izq: mejor.izq,
				x: it.X / k, y: it.Y / k, bx: mejor.bx / k, by: mejor.by / k,
				lx: (mejor.bx - (dx / L) * r) / k, ly: (mejor.by - (dy / L) * r) / k
			});
		}
		return salida;
	}

	// Dibujo inicial: los contornos se trazan y luego se rellenan
	onMount(() => {
		if (reduce || !regionsG) { ready = true; return; }
		const paths = [...regionsG.querySelectorAll('path')];
		paths.forEach((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = `${L}`; p.style.strokeDashoffset = `${L}`; p.style.fillOpacity = '0'; });
		requestAnimationFrame(() => requestAnimationFrame(() => {
			paths.forEach((p) => { p.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.2,.8,.2,1), fill-opacity 1s ease 1s, fill .6s'; p.style.strokeDashoffset = '0'; p.style.fillOpacity = '1'; });
		}));
		const t = setTimeout(() => { paths.forEach((p) => { p.style.strokeDasharray = ''; p.style.transition = ''; }); ready = true; }, 2700);
		return () => clearTimeout(t);
	});

	/** @param {KeyboardEvent} e @param {string} id */
	function key(e, id) {
		if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onopen(id); }
	}
</script>

<svg id="map" viewBox="0 0 {VW} {VH}" preserveAspectRatio="xMidYMid meet" role="group" aria-label={t('Mapa de América Latina por subregiones')}
	class:zoomed={!!active} class:hovering class:map-ready={ready}>
	<defs>
		<!-- halo suave azul marino detrás de los nombres de las regiones (se aplica desde app-extra.css) -->
		<filter id="lbl-halo" x="-20%" y="-60%" width="140%" height="220%">
			<feMorphology in="SourceAlpha" operator="dilate" radius="2" result="d" />
			<feGaussianBlur in="d" stdDeviation="5" result="b" />
			<feFlood flood-color="#001a29" flood-opacity=".9" />
			<feComposite in2="b" operator="in" result="h" />
			<feMerge><feMergeNode in="h" /><feMergeNode in="h" /><feMergeNode in="SourceGraphic" /></feMerge>
		</filter>
		<!-- los países de fondo (EE. UU.) llegan hasta y = -60 y ahí se cortan: se desvanecen antes, para que
		     no se vea un borde recto cuando el mapa queda más abajo que el borde de arriba (celular) -->
		<linearGradient id="ctx-fade" gradientUnits="userSpaceOnUse" x1="0" y1="-58" x2="0" y2="-4">
			<stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset="1" stop-color="#fff" />
		</linearGradient>
		<mask id="ctx-mask" maskUnits="userSpaceOnUse" x={-VW} y={-VH} width={3 * VW} height={3 * VH}>
			<rect x={-VW} y={-VH} width={3 * VW} height={3 * VH} fill="url(#ctx-fade)" />
		</mask>
	</defs>
	<g id="zoom" style:transform={zoom.css || null}>
		<g class="context" aria-hidden="true" mask="url(#ctx-mask)">
			{#each MAP.context as d}<path {d} />{/each}
		</g>
		<g class="regions" bind:this={regionsG}>
			{#each REGIONS as r (r.id)}
				<g class="region" class:tiny={r.id === 'car'} class:active={active === r.id} class:hov={hovLbl === r.id} style="--rc:{r.color}"
					tabindex="0" role="button" data-region={r.id} aria-label={t('Abrir {region}: {n}', { region: t(r.name), n: totals[r.id] ?? 0 })}
					onpointerenter={(e) => { if (active) return; hovering = true; onhover(r.id, e); }}
					onpointermove={(e) => { if (!active) onmove(e); }}
					onpointerleave={() => { hovering = false; onhover(null); }}
					onclick={() => { hovering = false; onhover(null); onopen(r.id); }}
					onkeydown={(e) => key(e, r.id)}>
					{#each R[r.id].d as d}<path {d} />{/each}
				</g>
			{/each}
		</g>
		<g class="dots" aria-hidden="true">
			<!-- primero las líneas y los puntos de ubicación, debajo de todas las etiquetas -->
			{#each pts as p (p.key)}
				{#if p.lejos}
					<line class="guia" x1={p.x} y1={p.y} x2={p.lx} y2={p.ly} stroke-width={1.6 / K} stroke-dasharray="{4 / K} {4 / K}" />
					<circle class="lugar" cx={p.x} cy={p.y} r={4.5 / K} stroke-width={1.5 / K} />
				{/if}
			{/each}
			{#each pts as p (p.key)}
				<g transform="translate({p.bx},{p.by})">
					<circle class="halo" r={(p.r + 5) / K} />
					<circle class="core" r={p.r / K} stroke-width={2.2 / K} />
					<text class="n" font-size={20 / K}>{p.n}</text>
					<text class="city" class:izq={p.izq} x={(p.izq ? -(p.r + 7) : p.r + 7) / K} font-size={21 / K} stroke-width={5 / K}>{p.city}</text>
				</g>
			{/each}
		</g>
		{#if hl && highlight}
			<g class="dots" style="opacity:1" aria-hidden="true">
				<g class="hl" transform="translate({hl[0]},{hl[1]})">
					<circle class="halo" r={30 / K} />
					<circle class="pin" r={10 / K} stroke-width={3.5 / K} />
					<text class="hl-l" y={-30 / K} font-size={26 / K} stroke-width={6 / K}>{highlight.name}</text>
				</g>
			</g>
		{/if}
	</g>
	<g class="labels" aria-hidden="true">
		{#each labels as r, i (r.id)}
			<!-- el nombre también abre la región y muestra su tarjeta (con teclado se usa la región misma) -->
			<g transform="translate({r.xy[0]},{r.xy[1]})" style:animation={reduce ? null : `fadein .6s ${0.9 + i * 0.12}s both`} role="presentation"
				onpointerenter={(e) => { if (active) return; hovering = true; hovLbl = r.id; onhover(r.id, e); }}
				onpointermove={(e) => { if (!active) onmove(e); }}
				onpointerleave={() => { hovering = false; hovLbl = null; onhover(null); }}
				onclick={() => { hovering = false; hovLbl = null; onhover(null); onopen(r.id); }}>
				<text class="lbl-name" text-anchor="middle">{t(r.name).toUpperCase()}</text>
				<g class="lbl-pill" transform="translate(0,34)">
					<rect x={-Math.max(30, 9 + String(totals[r.id] ?? 0).length * 13)} y="-18" width={2 * Math.max(30, 9 + String(totals[r.id] ?? 0).length * 13)} height="34" rx="17" />
					<text text-anchor="middle" dy="9">{totals[r.id] ?? 0}</text>
				</g>
			</g>
		{/each}
	</g>
</svg>

<style>
	:global(#map .region path) { fill: var(--rc); }
	@keyframes -global-fadein { from { opacity: 0; } }
</style>
