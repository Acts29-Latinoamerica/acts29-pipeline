// Pequeñas acciones de Svelte (use:...)

const reduce = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Números que cuentan al aparecer.
 * @param {HTMLElement} el
 * @param {number} to
 */
export function countUp(el, to) {
	let from = 0, raf = 0;
	const run = (/** @type {number} */ target) => {
		cancelAnimationFrame(raf);
		if (reduce()) { el.textContent = String(target); from = target; return; }
		const start = from, t0 = performance.now(), d = 1100;
		const step = (/** @type {number} */ t) => {
			const k = Math.min(1, (t - t0) / d);
			const v = Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3)));
			el.textContent = String(v);
			from = v;
			if (k < 1) raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
	};
	run(to);
	return { update: run, destroy: () => cancelAnimationFrame(raf) };
}
