<script>
	// Buscador con lista (combobox): se escribe parte del nombre o la ciudad y la lista se filtra al
	// instante. Se maneja con el teclado (↑ ↓ Enter Esc) y agrupa las opciones si traen «grupo».
	// Pensado para listas que crecen (aplicantes, evaluadores), en lugar de un menú desplegable largo.
	import { untrack } from 'svelte';
	import { norm } from '#lib/format.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @typedef {{ id: string | number, label: string, sub?: string, grupo?: string, buscar?: string }} Opcion */
	/**
	 * @type {{
	 *   opciones: Opcion[],
	 *   placeholder?: string,
	 *   etiqueta: string,
	 *   valor?: Opcion | null,
	 *   onElegir: (o: Opcion | null) => void,
	 *   libre?: boolean,
	 *   onEscribir?: (texto: string) => void,
	 *   max?: number
	 * }}
	 */
	let { opciones, placeholder = '', etiqueta, valor = null, onElegir, libre = false, onEscribir, max = 60 } = $props();

	const uid = `bus-${Math.random().toString(36).slice(2, 8)}`;
	let texto = $state(untrack(() => valor?.label ?? ''));
	let abierto = $state(false);
	let activa = $state(0);
	/** @type {HTMLUListElement | undefined} */ let lista = $state();

	// si desde afuera llega una opción elegida, se muestra su nombre (para vaciar, se recrea el componente)
	$effect(() => { const v = valor; untrack(() => { if (v) texto = v.label; }); });

	const filtradas = $derived.by(() => {
		const q = norm(texto.trim());
		const todas = q && !(valor && texto === valor.label)
			? opciones.filter((o) => norm(`${o.label} ${o.sub ?? ''} ${o.buscar ?? ''}`).includes(q))
			: opciones;
		return todas.slice(0, max);
	});

	function elegir(/** @type {Opcion} */ o) {
		texto = o.label;
		abierto = false;
		onElegir(o);
	}
	function tecla(/** @type {KeyboardEvent} */ e) {
		if (e.key === 'ArrowDown') { e.preventDefault(); abierto = true; activa = Math.min(activa + 1, filtradas.length - 1); mostrar(); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); activa = Math.max(activa - 1, 0); mostrar(); }
		else if (e.key === 'Enter' && abierto && filtradas[activa]) { e.preventDefault(); elegir(filtradas[activa]); }
		else if (e.key === 'Escape' && abierto) { e.preventDefault(); e.stopPropagation(); abierto = false; }
	}
	const mostrar = () => queueMicrotask(() => lista?.querySelector(`#${uid}-${activa}`)?.scrollIntoView({ block: 'nearest' }));
</script>

<div class="bus">
	<input class="field" type="search" role="combobox" aria-label={etiqueta} aria-expanded={abierto} aria-controls="{uid}-lista" aria-autocomplete="list"
		aria-activedescendant={abierto && filtradas[activa] ? `${uid}-${activa}` : undefined} autocomplete="off" {placeholder} bind:value={texto}
		oninput={() => { abierto = true; activa = 0; if (valor) onElegir(null); onEscribir?.(texto); }}
		onfocus={() => (abierto = true)} onblur={() => setTimeout(() => (abierto = false), 150)} onkeydown={tecla} />
	{#if abierto}
		<ul class="bus-lista" id="{uid}-lista" role="listbox" aria-label={etiqueta} bind:this={lista}>
			{#each filtradas as o, i (o.grupo + ':' + o.id)}
				{#if o.grupo && o.grupo !== filtradas[i - 1]?.grupo}<li class="bus-grupo" role="presentation">{o.grupo}</li>{/if}
				<li id="{uid}-{i}" role="option" aria-selected={i === activa} class:activa={i === activa}
					onmousedown={(e) => { e.preventDefault(); elegir(o); }} onmousemove={() => (activa = i)}>
					<span>{o.label}</span>{#if o.sub}<small>{o.sub}</small>{/if}
				</li>
			{:else}
				<li class="bus-nada" role="presentation">{libre ? t('No está en la lista: se agrega con el nombre que escribiste.') : t('No hay nadie con ese nombre.')}</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.bus { position: relative; flex: 1 1 220px; min-width: 0; }
	.bus :global(.field) { width: 100%; min-width: 0; }
	.bus-lista { position: absolute; z-index: 80; left: 0; right: 0; top: calc(100% + 6px); max-height: min(320px, 50vh); overflow: auto; margin: 0; padding: 6px; list-style: none;
		border-radius: 14px; background: #0a2c41; border: 1px solid var(--line-2); box-shadow: 0 18px 44px rgba(0, 0, 0, .5); }
	.bus-lista li[role='option'] { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 9px; cursor: pointer; font-size: 13.5px; color: var(--ink); }
	.bus-lista li[role='option'] small { color: var(--muted); font-size: 11.5px; text-align: right; flex: none; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.bus-lista li.activa { background: rgba(189, 149, 85, .18); }
	.bus-grupo { font-size: 10.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--dim); padding: 10px 12px 4px; }
	.bus-nada { font-size: 12.5px; color: var(--muted); padding: 10px 12px; font-style: italic; }
</style>
