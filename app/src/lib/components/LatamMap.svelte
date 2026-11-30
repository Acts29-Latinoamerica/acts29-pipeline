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
	const pts = $derived(dots.map((d) => ({ ...d, xy: project(d.ll) })));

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
	<g id="zoom" style:transform={zoom.css || null}>
		<g class="context" aria-hidden="true">
			{#each MAP.context as d}<path {d} />{/each}
		</g>
		<g class="regions" bind:this={regionsG}>
			{#each REGIONS as r (r.id)}
				<g class="region" class:tiny={r.id === 'car'} class:active={active === r.id} style="--rc:{r.color}"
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
			{#each pts as p (p.key)}
				<g transform="translate({p.xy[0]},{p.xy[1]})">
					<circle class="halo" r={(13 + p.n * 1.8) / K} />
					<circle class="core" r={(10 + p.n * 1.3) / K} stroke-width={1.8 / K} />
					<text class="n" font-size={15 / K}>{p.n}</text>
					<text class="city" x={(15 + p.n * 1.3) / K} font-size={16 / K} stroke-width={4 / K}>{p.city}</text>
				</g>
			{/each}
		</g>
		{#if hl && highlight}
			<g class="dots" style="opacity:1" aria-hidden="true">
				<g class="hl" transform="translate({hl[0]},{hl[1]})">
					<circle class="halo" r={30 / K} />
					<circle class="pin" r={10 / K} stroke-width={3.5 / K} />
					<text class="hl-l" y={-24 / K} font-size={22 / K} stroke-width={6 / K}>{highlight.name}</text>
				</g>
			</g>
		{/if}
	</g>
	<g class="labels" aria-hidden="true">
		{#each labels as r, i (r.id)}
			<g transform="translate({r.xy[0]},{r.xy[1]})" style:animation={reduce ? null : `fadein .6s ${0.9 + i * 0.12}s both`}>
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
