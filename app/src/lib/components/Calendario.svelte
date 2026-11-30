<script>
	// Calendario propio para todos los campos de fecha de la app (input type="date" y "datetime-local").
	// No reemplaza el campo: lo acompaña. Se puede seguir escribiendo la fecha a mano, el formulario
	// recibe el mismo valor de siempre y, en el celular, queda el selector nativo (que ahí anda mejor).
	import { tick } from 'svelte';

	let campo = $state(/** @type {HTMLInputElement | null} */ (null));
	let abierto = $state(false);
	let anio = $state(2026);
	let mes = $state(0); // 0-11
	let pos = $state({ top: 0, left: 0, arriba: false });
	/** @type {HTMLDivElement | undefined} */
	let caja = $state();

	const idioma = () => (document.documentElement.lang === 'en' ? 'en' : 'es');
	const T = (/** @type {string} */ es, /** @type {string} */ en) => (idioma() === 'en' ? en : es);
	const dos = (/** @type {number} */ n) => String(n).padStart(2, '0');
	const iso = (/** @type {number} */ a, /** @type {number} */ m, /** @type {number} */ d) => `${a}-${dos(m + 1)}-${dos(d)}`;
	const hoyIso = () => { const h = new Date(); return iso(h.getFullYear(), h.getMonth(), h.getDate()); };
	const fechaDe = (/** @type {HTMLInputElement | null} */ el) => (el?.value ?? '').slice(0, 10);

	const seleccion = $derived(abierto ? fechaDe(campo) : '');
	const min = $derived(campo?.min?.slice(0, 10) || '');
	const max = $derived(campo?.max?.slice(0, 10) || '');
	// «Diciembre de 2026»: mayúscula solo en la primera letra
	const titulo = $derived.by(() => {
		if (!abierto) return '';
		const s = new Intl.DateTimeFormat(idioma(), { month: 'long', year: 'numeric' }).format(new Date(anio, mes, 1));
		return s.charAt(0).toUpperCase() + s.slice(1);
	});
	// semana de lunes a domingo
	const dias = $derived(abierto ? Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(idioma(), { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i))) : []);
	const celdas = $derived.by(() => {
		if (!abierto) return [];
		const corrimiento = (new Date(anio, mes, 1).getDay() + 6) % 7;
		const total = new Date(anio, mes + 1, 0).getDate();
		/** @type {(null | { d: number, v: string, fuera: boolean })[]} */
		const out = Array(corrimiento).fill(null);
		for (let d = 1; d <= total; d++) {
			const v = iso(anio, mes, d);
			out.push({ d, v, fuera: (!!min && v < min) || (!!max && v > max) });
		}
		return out;
	});

	function ubicar() {
		if (!campo) return;
		const r = campo.getBoundingClientRect();
		// alto real del calendario (cambia con 5 o 6 semanas); antes de mostrarse, una estimación
		const alto = caja?.offsetHeight || 370, ancho = 292, h = window.innerHeight;
		const cabeAbajo = r.bottom + 8 + alto <= h - 8;
		const cabeArriba = r.top - 8 - alto >= 8;
		const arriba = !cabeAbajo && cabeArriba;
		const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
		// si no entra ni arriba ni abajo, queda pegado al borde de abajo de la pantalla
		const top = arriba ? r.top - 8 : cabeAbajo ? r.bottom + 8 : Math.max(8, h - alto - 8);
		pos = { top, left, arriba };
	}

	/** @param {HTMLInputElement} el */
	async function abrir(el) {
		campo = el;
		const v = fechaDe(el) || hoyIso();
		anio = +v.slice(0, 4);
		mes = +v.slice(5, 7) - 1;
		ubicar();
		abierto = true;
		await tick();
		ubicar(); // ya con el alto real
	}
	function cerrar(volver = false) {
		const el = campo;
		abierto = false;
		if (volver) el?.focus();
	}

	/** Pone el valor como si la persona lo hubiera escrito: así lo ven bind:value y los formularios. */
	function poner(/** @type {string} */ fecha) {
		const el = campo;
		if (!el) return;
		let valor = fecha;
		if (fecha && el.type === 'datetime-local') valor = `${fecha}T${(el.value.slice(11, 16) || '09:00')}`;
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, valor);
		el.dispatchEvent(new Event('input', { bubbles: true }));
		el.dispatchEvent(new Event('change', { bubbles: true }));
		cerrar(true);
	}
	const mover = (/** @type {number} */ n) => { const f = new Date(anio, mes + n, 1); anio = f.getFullYear(); mes = f.getMonth(); tick().then(ubicar); };

	$effect(() => {
		const fino = window.matchMedia('(pointer: fine)');
		/** @param {Event} e */
		const esFecha = (e) => {
			const el = /** @type {HTMLElement} */ (e.target);
			return el instanceof HTMLInputElement && (el.type === 'date' || el.type === 'datetime-local') && !el.disabled && !el.readOnly ? el : null;
		};
		/** @param {MouseEvent} e */
		const alClic = (e) => {
			const el = esFecha(e);
			if (el && fino.matches) {
				// el selector del navegador no se abre: se abre el nuestro
				e.preventDefault();
				if (abierto && campo === el) cerrar(); else abrir(el);
				return;
			}
			if (abierto && caja && !caja.contains(/** @type {Node} */ (e.target))) cerrar();
		};
		/** @param {KeyboardEvent} e */
		const alTecla = (e) => {
			// Escape cierra solo el calendario, no el formulario donde está el campo
			if (abierto && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(true); return; }
			const el = esFecha(e);
			// Alt+↓ o espacio en el campo abren el calendario, como en un selector común
			if (el && fino.matches && ((e.altKey && e.key === 'ArrowDown') || (e.key === ' ' && !abierto))) { e.preventDefault(); abrir(el).then(() => /** @type {HTMLElement | null | undefined} */ (caja?.querySelector('.dpk-dias button[aria-pressed="true"], .dpk-dias button.hoy, .dpk-dias button:not(:disabled)'))?.focus()); }
		};
		const alMover = () => { if (abierto) ubicar(); };
		document.addEventListener('click', alClic, true);
		document.addEventListener('keydown', alTecla, true);
		window.addEventListener('resize', alMover);
		document.addEventListener('scroll', alMover, true);
		return () => {
			document.removeEventListener('click', alClic, true);
			document.removeEventListener('keydown', alTecla, true);
			window.removeEventListener('resize', alMover);
			document.removeEventListener('scroll', alMover, true);
		};
	});
</script>

{#if abierto}
	<div class="dpk" bind:this={caja} role="dialog" aria-label={T('Elegir fecha', 'Choose a date')} style="left:{pos.left}px;top:{pos.top}px" class:arriba={pos.arriba}>
		<div class="dpk-cab">
			<button type="button" class="dpk-flecha" aria-label={T('Mes anterior', 'Previous month')} onclick={() => mover(-1)}>‹</button>
			<b>{titulo}</b>
			<button type="button" class="dpk-flecha" aria-label={T('Mes siguiente', 'Next month')} onclick={() => mover(1)}>›</button>
		</div>
		<div class="dpk-sem" aria-hidden="true">{#each dias as d, i (i)}<span>{d}</span>{/each}</div>
		<div class="dpk-dias">
			{#each celdas as c, i (i)}
				{#if c}
					<button type="button" disabled={c.fuera} class:hoy={c.v === hoyIso()} aria-pressed={c.v === seleccion} aria-label={new Intl.DateTimeFormat(idioma(), { dateStyle: 'full' }).format(new Date(c.v + 'T12:00:00'))} onclick={() => poner(c.v)}>{c.d}</button>
				{:else}<span></span>{/if}
			{/each}
		</div>
		<div class="dpk-pie">
			{#if !campo?.required}<button type="button" class="dpk-link" onclick={() => poner('')}>{T('Borrar', 'Clear')}</button>{:else}<span></span>{/if}
			<button type="button" class="dpk-link" disabled={(!!min && hoyIso() < min) || (!!max && hoyIso() > max)} onclick={() => poner(hoyIso())}>{T('Hoy', 'Today')}</button>
		</div>
	</div>
{/if}

<style>
	.dpk { position: fixed; z-index: 1000; width: 292px; padding: 12px; border-radius: 18px; background: linear-gradient(170deg, #0a3550, #062c42 60%); border: 1px solid var(--line-2); box-shadow: 0 24px 60px rgba(0, 0, 0, .5); color: var(--ink); animation: dpk-in .18s var(--ease) both; }
	.dpk.arriba { transform: translateY(-100%); animation-name: dpk-in-arriba; }
	@keyframes dpk-in { from { opacity: 0; translate: 0 -6px; } }
	@keyframes dpk-in-arriba { from { opacity: 0; translate: 0 6px; } }
	.dpk-cab { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
	.dpk-cab b { font-size: 14px; letter-spacing: .02em; }
	.dpk-flecha { width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--line); background: transparent; color: var(--gold-2); font-size: 20px; line-height: 1; cursor: pointer; display: grid; place-items: center; }
	.dpk-flecha:hover { background: rgba(189, 149, 85, .16); border-color: var(--line-2); }
	.dpk-sem, .dpk-dias { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
	.dpk-sem span { text-align: center; font-size: 10.5px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--dim); padding: 4px 0; }
	.dpk-dias button { aspect-ratio: 1; border: 0; border-radius: 50%; background: transparent; color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; transition: background .15s, color .15s; }
	.dpk-dias button:hover:not(:disabled) { background: rgba(189, 149, 85, .18); }
	.dpk-dias button.hoy { box-shadow: inset 0 0 0 1px var(--gold); color: var(--gold-2); }
	.dpk-dias button[aria-pressed="true"] { background: var(--gold); color: var(--deep); font-weight: 700; box-shadow: none; }
	.dpk-dias button:disabled { color: var(--dim); opacity: .45; cursor: not-allowed; }
	.dpk button:focus-visible { outline: 2px solid var(--gold-2); outline-offset: 1px; }
	.dpk-pie { display: flex; justify-content: space-between; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
	.dpk-link { background: none; border: 0; color: var(--gold-2); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; padding: 6px 8px; border-radius: 8px; }
	.dpk-link:hover:not(:disabled) { background: rgba(189, 149, 85, .14); }
	.dpk-link:disabled { opacity: .4; cursor: not-allowed; }
</style>
