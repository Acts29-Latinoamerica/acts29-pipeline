<script>
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { REGIONS, RG } from '#lib/catalog.js';
	import { rangeTxt } from '#lib/format.js';
	import { toast } from '#lib/ui.svelte.js';
	import { copiarTexto } from '#lib/copiar.js';
	import Visor from '#lib/components/Visor.svelte';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfRN_SOWA0Gl1EgbEveBrNRhzB-mReYCqVyctu1vfKeNMznJw/viewform';
	const FORM_SHORT = 'https://forms.gle/S4oUjgCyLK8SkyxVA';
	const LOGOS = [['AL-Gold_2a29.png', 'Logo dorado', 'Para fondos claros o papel', 'light'], ['AL-Black_2a29.png', 'Logo negro', 'Para fondos claros', 'light'], ['AL-Whitea29.png', 'Logo blanco', 'Para fondos oscuros o fotos', 'dark'], ['AL-Gold_6a29.png', 'Logo en caja dorada', 'Sobre cualquier fondo', 'light'], ['Circle-Barley.png', 'Marca «A» circular', 'Ícono, avatar, esquinas', 'dark']];
	const COLORES = [['Azul marino', '#00263B', 'Textos y títulos'], ['Dorado', '#BD9555', 'Acentos, bandas, círculo del logo'], ['Crema papel', '#F0F0E8', 'Fondos claros'], ['Gris carbón', '#333333', 'Neutro']];
	const PESTANAS = /** @type {const} */ ([['marca', 'Marca', 'Marca'], ['fotos', 'Banco de fotos', 'Fotos'], ['publicaciones', 'Publicaciones en las redes', 'Publicaciones'], ['programador', 'Programador de publicaciones', 'Programador']]);

	const tab = $derived(page.url.searchParams.get('tab') ?? 'marca');
	let visor = $state(/** @type {number | null} */ (null));
	let editarCanva = $state(false);
	/** @type {{ nombre: string, url: string }[]} */ let plantillas = $state([]);

	/** @param {Record<string, string | number | null>} cambios */
	function ir(cambios) {
		const u = new URL(page.url.href);
		for (const [k, v] of Object.entries(cambios)) { if (v === null || v === '' || v === 'all') u.searchParams.delete(k); else u.searchParams.set(k, String(v)); }
		goto(u, { reset: false });
	}
	/** @param {string} hex */
	async function copiar(hex) { toast((await copiarTexto(hex)) ? t('Copiado {hex}', { hex }) : hex); }
	async function copiarForm() { toast((await copiarTexto(FORM_SHORT)) ? t('Link del formulario copiado.') : FORM_SHORT); }
	const simple = () => async (/** @type {any} */ { update, result }) => { await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else if (result.data?.ok) { toast(result.data.ok); editarCanva = false; } };
</script>

<svelte:head><title>{t('Medios y marca')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv">
		<div class="pv-head">
			<div><div class="eyebrow">{t('Comunicación')}</div><h1 class="bebas">{t('Medios y marca')}</h1></div>
			<div class="pv-tools"><div class="tabs" role="tablist" style="margin:0">
				{#each PESTANAS.filter(([k]) => k !== 'programador' || data.admin) as [k, largo, corto] (k)}
					<button role="tab" aria-selected={tab === k} onclick={() => ir({ tab: k === 'marca' ? null : k })}><span class="l-long">{t(largo)}</span><span class="l-short">{t(corto)}</span></button>
				{/each}
			</div></div>
		</div>

		{#if tab === 'marca'}
			<section class="md-sec"><div class="sec2"><h3>{t('Logos oficiales')}</h3><small>{t('Acts 29 América Latina · no deformar ni recolorear, dejar aire alrededor')}</small></div>
				<div class="logo-grid">{#each LOGOS as [f, n, u, fondo] (f)}
					<div class="logo-card"><div class="pv2 {fondo}"><img src="/marca/{f}" alt={t(n)} /></div><div class="ft"><span><b>{t(n)}</b><br /><small style="color:var(--muted)">{t(u)}</small></span><a href="/marca/{f}" download>PNG</a></div></div>
				{/each}</div></section>
			<section class="md-sec"><div class="sec2"><h3>{t('Colores')}</h3><small>{t('Toca un color para copiar su código')}</small></div>
				<div class="sw-grid">{#each COLORES as [n, h, u] (h)}
					<button type="button" class="sw" onclick={() => copiar(h)}><div class="c" style="background:{h}"></div><div class="tx"><b>{t(n)}</b><code>{h}</code><br /><small style="color:var(--muted)">{t(u)}</small></div></button>
				{/each}</div></section>
			<section class="md-sec"><div class="sec2"><h3>{t('Tipografías')}</h3></div><div class="rp-grid">
				<div class="font-card"><div class="eyebrow">{t('Títulos · Bebas Neue (o League Gothic)')}</div><div class="bebas" style="font-size:54px;line-height:1;margin-top:8px">Más y mejores iglesias</div></div>
				<div class="font-card"><div class="eyebrow">{t('Cuerpo · Montserrat')}</div><p style="font-size:15px;line-height:1.6;margin-top:8px">El llamado a plantar no se descubre a solas. Si sientes que Dios podría estar llamándote, conversa con tu pastor y escríbenos.</p></div>
			</div></section>
			<section class="md-sec"><div class="sec2"><h3>{t('Voz y tono')}</h3><small>{t('Resumen de la guía de voz de Acts 29 América Latina')}</small></div><div class="rp-grid">
				<div class="box"><h5>{t('Cómo hablamos')}</h5><ul class="md-lista"><li><b>{t('Pastoral:')}</b> {t('cuida al plantador y a su familia: «no camina solo».')}</li><li><b>{t('Bíblica:')}</b> {t('cada idea parte de un texto, citado con referencia (NBLA).')}</li><li><b>{t('Esperanzada y realista:')}</b> {t('plantar es hermoso y también es duro.')}</li><li>{t('De «tú», en español neutro latinoamericano.')}</li></ul></div>
				<div class="box"><h5>{t('Detalles prácticos')}</h5><ul class="md-lista"><li>{t('Casi sin emojis; alguno aislado como 🌱.')}</li><li>{t('Hashtag principal:')} <b>#Acts29AL</b>{t(', más')} #PlantacionDeIglesias #IglesiaLocal #AmericaLatina.</li><li>{t('Evitar «franquicia», «producto» o un tono de examen frío para la evaluación.')}</li><li>{t('Citas de pastores entre comillas latinas «».')}</li></ul></div>
			</div></section>
			<section class="md-sec"><div class="sec2"><h3>{t('Plantillas de Canva')}</h3><small>{t('Se abren en la cuenta de Canva de Acts 29')}</small>
				{#if data.admin && !editarCanva}<button type="button" class="chip fp" style="margin-left:auto" onclick={() => { plantillas = data.canva.length ? data.canva.map((p) => ({ ...p })) : [{ nombre: '', url: '' }]; editarCanva = true; }}>{t('Editar plantillas')}</button>{/if}</div>
				{#if editarCanva}
					<form class="box md-canva" method="POST" action="?/canva" use:enhance={simple}>
						{#each plantillas as p, i (i)}
							<div class="md-fila"><input class="field" name="nombre" placeholder={t('Nombre (p. ej. Carrusel Instagram)')} bind:value={p.nombre} aria-label={t('Nombre de la plantilla')} /><input class="field" name="url" type="url" placeholder="https://www.canva.com/design/…" bind:value={p.url} aria-label={t('Enlace de Canva')} /><button type="button" class="link-md" onclick={() => plantillas.splice(i, 1)}>{t('Quitar')}</button></div>
						{/each}
						<button type="button" class="link-md" onclick={() => plantillas.push({ nombre: '', url: '' })}>＋ {t('Agregar plantilla')}</button>
						<p class="g-note" style="margin:0">{t('En Canva, abre la plantilla y copia el enlace («Compartir › Copiar enlace») con la cuenta de Acts 29.')}</p>
						<div class="md-fila"><button class="btn">{t('Guardar')}</button><button type="button" class="btn ghost" onclick={() => (editarCanva = false)}>{t('Cancelar')}</button></div>
					</form>
				{:else if data.canva.length}
					<div class="logo-grid">{#each data.canva as p, i (p.url)}
						<div class="logo-card"><div class="pv2 {i % 2 ? 'dark' : 'light'}"><span class="bebas" style="font-size:26px;text-align:center;color:{i % 2 ? '#E2C185' : '#00263B'}">{p.nombre}</span></div><div class="ft"><span>{t('Plantilla de marca')}</span><a href={p.url} target="_blank" rel="noopener">{t('Abrir en Canva')}</a></div></div>
					{/each}</div>
				{:else}<p class="g-note">{data.admin ? t('Todavía no hay plantillas cargadas. Agrégalas con «Editar plantillas».') : t('Todavía no hay plantillas cargadas.')}</p>{/if}
			</section>
			<section class="md-sec"><div class="box"><h5>{t('Respaldo de materiales')}</h5><p style="font-size:13.5px;line-height:1.6">{t('Todo lo que se genera (posts, videos, brochures, mantas, presentaciones) se guarda en el Drive de Acts 29, en')} <code style="color:var(--gold-2)">Medios / Año / Pieza</code>.</p></div></section>

		{:else if tab === 'fotos'}
			<div class="pv-tools" style="margin:0 0 16px">
				<select class="field" aria-label={t('Región')} value={data.filtros.region} onchange={(e) => ir({ region: /** @type {HTMLSelectElement} */ (e.currentTarget).value, pagina: null })}><option value="all">{t('Todas las regiones')}</option>{#each REGIONS as r (r.id)}<option value={r.id}>{t(r.name)}</option>{/each}</select>
				<select class="field" aria-label={t('Año')} value={data.filtros.anio} onchange={(e) => ir({ anio: /** @type {HTMLSelectElement} */ (e.currentTarget).value, pagina: null })}><option value="all">{t('Todos los años')}</option>{#each data.anios as y (y)}<option value={y}>{y}</option>{/each}</select>
				<label class="chip-t" style="cursor:pointer"><input type="checkbox" checked={data.filtros.aptas} onchange={(e) => ir({ aptas: /** @type {HTMLInputElement} */ (e.currentTarget).checked ? '1' : null, pagina: null })} style="accent-color:var(--gold)" />{t('Solo aptas para redes')}</label>
				<span class="md-cuenta">{t('{n} fotos', { n: data.total })}{data.fotos.length < data.total ? ` · ${t('se muestran {n}', { n: data.fotos.length })}` : ''}</span>
			</div>
			<p class="g-note" style="margin-bottom:14px">{t('Las fotos salen de Actividades. «Apta para redes» indica que se puede publicar (por ejemplo, porque las personas que aparecen dieron su permiso).')}{data.admin ? '' : ' ' + t('La marca la pone un administrador.')}</p>
			<div class="ph-grid">
				{#each data.fotos as f, i (f.id)}
					<div class="ph-card" style="animation-delay:{Math.min(i % 60, 20) * 20}ms">
						<button type="button" class="ph" style="--h:{(f.id * 37) % 360}" aria-label={t('Ver foto')} onclick={() => (visor = i)}><img src="/api/drive/medio/{encodeURIComponent(f.drive_file_id)}?tam=400" alt="" loading="lazy" /></button>
						<div class="cap"><span><b>{f.act?.name}</b><br />{t(RG[f.act?.region_id]?.name ?? '')} · {f.act ? rangeTxt(f.act.start_date, f.act.start_date) : ''}</span>
							{#if data.admin}
								<form method="POST" action="?/apta" use:enhance={simple}><input type="hidden" name="medio" value={f.id} /><input type="hidden" name="v" value={String(!f.apta_redes)} />
									<label><input type="checkbox" checked={f.apta_redes} onchange={(e) => /** @type {HTMLFormElement} */ (/** @type {HTMLElement} */ (e.currentTarget).closest('form')).requestSubmit()} />{t('Apta para redes')}</label></form>
							{:else if f.apta_redes}<span class="md-apta">✓ {t('Apta para redes')}</span>{/if}
						</div>
					</div>
				{:else}<div class="ac-empty">{t('No hay fotos con esos filtros.')}</div>{/each}
			</div>
			{#if data.fotos.length < data.total}<div style="text-align:center;margin-top:18px"><button class="btn ghost" onclick={() => ir({ pagina: data.filtros.pagina + 1 })}>{t('Ver más fotos')}</button></div>{/if}

		{:else if tab === 'publicaciones'}
			<div class="fx2">
				<div class="box"><h5>{t('Historias de la red Acts 29 América Latina')}</h5>
					<p style="font-size:14px;line-height:1.6">{t('Aquí los líderes de región y los pastores cuentan lo que hicieron (actividad, fecha, lugar, fotos y videos) para')} <b>{t('publicarlo en las redes')}</b> {t('y para guardarlo en el')} <b>Drive</b> {t('y en')} <b>{t('Actividades')}</b>.</p>
					<div class="sec" style="margin-top:14px">{t('Qué pasa cuando alguien lo envía')}</div>
					<ol class="steps"><li><b>Facundo</b> {t('recibe el aviso del formulario.')}</li><li>{t('Las fotos y videos quedan en el Drive de Acts 29.')}</li><li>{t('Lo que se comparta se usa para publicar en las redes de la red y para registrar la actividad.')}</li></ol>
					<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><a class="btn" href={FORM_SHORT} target="_blank" rel="noopener" style="text-decoration:none">{t('Abrir en una pestaña nueva')}</a><button type="button" class="btn ghost" onclick={copiarForm}>{t('Copiar link para compartir')}</button></div>
					<p class="rp-note">{t('El formulario pide iniciar sesión con Google (por ejemplo, para subir fotos). Si no se ve completo acá, ábrelo en una pestaña nueva.')}</p>
				</div>
				<div class="form-embed"><iframe src="{FORM_URL}?embedded=true" title={t('Formulario Historias de la red Acts 29 América Latina')} loading="lazy"></iframe></div>
			</div>

		{:else if tab === 'programador' && data.admin}
			<div class="box md-prog"><h5>{t('Programador de publicaciones · en preparación')}</h5>
				<p>{t('Va a reemplazar a Buffer: calendario y cola de publicaciones para Instagram, Facebook y YouTube, que se publican solas a la hora programada con las API oficiales (sin costo), y que OpenBot, BrokBot y Claude también podrán cargar.')}</p>
				<p>{t('Para publicar de verdad hace falta antes:')}</p>
				<ol class="steps">
					<li>{t('Que el Instagram de Acts 29 sea cuenta profesional y esté vinculado a la página de Facebook.')}</li>
					<li>{t('Crear la app de Meta para desarrolladores y pedir la')} <b>{t('revisión de Meta')}</b> {t('para el permiso de publicación (gratis, pero puede tardar semanas).')}</li>
					<li>{t('Una página de política de privacidad en la web (la pide Meta).')}</li>
					<li>{t('Para YouTube, pedir la auditoría de Google, si no, los videos subidos por la API quedan privados.')}</li>
				</ol>
				<p class="rp-note">{t('Mientras tanto, la alternativa prevista es que OpenBot publique a la hora programada con las cuentas que ya tiene conectadas.')}</p>
			</div>
		{/if}
	</div>
</section>

{#if visor !== null}<Visor lista={data.fotos.map((f) => ({ drive_file_id: f.drive_file_id, kind: 'img', name: f.name }))} inicio={visor} titulo={t('Banco de fotos')} onCerrar={() => (visor = null)} />{/if}

<style>
	.md-lista { padding-left: 18px; font-size: 13.5px; line-height: 1.7; }
	.md-canva { display: grid; gap: 10px; }
	.md-fila { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
	.md-fila .field { flex: 1 1 220px; min-width: 0; font-size: 16px; }
	.link-md { font-size: 12.5px; color: var(--gold-2); text-decoration: underline; min-height: 36px; justify-self: start; }
	.md-cuenta { font-size: 12.5px; color: var(--muted); }
	.md-apta { font-size: 11.5px; color: var(--ok); font-weight: 700; }
	.md-prog p { font-size: 14px; line-height: 1.6; margin-bottom: 10px; }
	.sec2 { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
</style>
