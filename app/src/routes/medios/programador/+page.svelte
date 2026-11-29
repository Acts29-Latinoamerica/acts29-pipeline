<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { PUBLIC_SUPABASE_URL } from '$app/env/public';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { t, loc } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	const TIPOS = /** @type {const} */ ([['post', 'Post', 'Una foto'], ['carrusel', 'Carrusel', 'De 2 a 10 fotos o videos'], ['reel', 'Reel', 'Un video vertical'], ['historia', 'Historia', 'Una foto o un video, 24 horas']]);
	const ESTADO = { borrador: 'Borrador', revisar: 'Para revisar', programada: 'Programada', publicando: 'Publicando', publicada: 'Publicada', error: 'Error' };
	const HASHTAGS = ['#Acts29AL', '#PlantacionDeIglesias', '#IglesiaLocal', '#AmericaLatina'];
	const AVISOS = {
		conectado: 'Listo: Instagram quedó conectado.',
		'conectado-fb': 'Listo: la página de Facebook quedó conectada.',
		'conectado-yt': 'Listo: el canal de YouTube quedó conectado.',
		'falta-google': 'Falta cargar en Cloudflare los datos del cliente de Google para YouTube (YOUTUBE_CLIENT_ID y YOUTUBE_CLIENT_SECRET).',
		cancelado: 'Se canceló la conexión con Instagram.',
		vencido: 'La conexión tardó demasiado o no se pudo comprobar. Vuelve a intentarlo.',
		fallo: 'Instagram no aceptó la conexión. Revisa que la cuenta sea profesional y vuelve a intentarlo.',
		'falta-app': 'Falta cargar en Cloudflare la clave secreta de la app de Meta (META_APP_SECRET).'
	};

	const urlDe = (/** @type {string} */ ruta) => `${PUBLIC_SUPABASE_URL}/storage/v1/object/public/publicaciones/${ruta}`;
	const fechaHora = (/** @type {string | null} */ iso) => iso ? new Intl.DateTimeFormat(loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : t('Sin fecha');
	const aLocal = (/** @type {string} */ iso) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
	const simple = () => async (/** @type {any} */ { update, result }) => { await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else if (result.data?.ok) toast(result.data.ok); };

	$effect(() => { const a = data.aviso; if (a && a in AVISOS) toast(t(AVISOS[/** @type {keyof typeof AVISOS} */ (a)])); });

	// ---------- vista ----------
	let vista = $state(/** @type {'cola' | 'calendario'} */ ('cola'));
	const grupos = $derived([
		['revisar', data.publicaciones.filter((p) => p.estado === 'revisar')],
		['error', data.publicaciones.filter((p) => p.estado === 'error')],
		['programada', data.publicaciones.filter((p) => p.estado === 'programada' || p.estado === 'publicando')],
		['borrador', data.publicaciones.filter((p) => p.estado === 'borrador')],
		['publicada', data.publicaciones.filter((p) => p.estado === 'publicada').sort((a, b) => (b.publicada_at ?? '').localeCompare(a.publicada_at ?? '')).slice(0, 20)]
	].filter(([, l]) => /** @type {any[]} */ (l).length));

	let mes = $state(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
	const dias = $derived.by(() => {
		const y = mes.getFullYear(), m = mes.getMonth();
		const primero = (new Date(y, m, 1).getDay() + 6) % 7;
		const cant = new Date(y, m + 1, 0).getDate();
		/** @type {({ n: number, fecha: Date, pubs: any[] } | null)[]} */
		const out = Array(primero).fill(null);
		for (let n = 1; n <= cant; n++) {
			const fecha = new Date(y, m, n);
			out.push({ n, fecha, pubs: data.publicaciones.filter((p) => { const f = p.publicada_at ?? p.programada_para; if (!f) return false; const d = new Date(f); return d.getFullYear() === y && d.getMonth() === m && d.getDate() === n; }) });
		}
		return out;
	});
	const nombreMes = $derived(new Intl.DateTimeFormat(loc(), { month: 'long', year: 'numeric' }).format(mes));
	const diasSemana = $derived([...Array(7)].map((_, i) => new Intl.DateTimeFormat(loc(), { weekday: 'short' }).format(new Date(2024, 0, 1 + i))));

	// ---------- editor ----------
	/** @typedef {{ id: number | null, tipo: string, texto: string, medios: { ruta?: string, drive_file_id?: string, tipo: 'img' | 'video', origen: string, medio_id?: number }[], fecha: string, confirmo: boolean, red: string, redes: string[] }} Editor */
	let ed = $state(/** @type {Editor | null} */ (null));
	let subiendo = $state(0);
	let elegirBanco = $state(false);
	// filtro del banco: '' todas, '·act' las de actividades, o el nombre de una colección
	let grupoBanco = $state('');
	const colecciones = $derived([...new Set(data.banco.map((f) => f.coleccion).filter(Boolean))].sort());
	const bancoVisible = $derived(data.banco.filter((f) => !grupoBanco || (grupoBanco === '·act' ? !f.coleccion : f.coleccion === grupoBanco)));
	let guardando = $state(false);
	/** @type {HTMLInputElement | undefined} */ let archivoEl = $state();

	function manana() { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return aLocal(d.toISOString()); }
	function nueva(/** @type {Date} */ dia = new Date()) {
		// a las 10:00 del día elegido; si ya pasó, a las 10:00 del día siguiente
		const d = new Date(dia); d.setHours(10, 0, 0, 0); if (d.getTime() < Date.now()) { d.setTime(Date.now()); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); }
		ed = { id: null, tipo: 'post', texto: '', medios: [], fecha: aLocal(d.toISOString()), confirmo: false, red: 'instagram', redes: data.conexionFb ? ['instagram', 'facebook'] : ['instagram'] };
	}
	function editar(/** @type {any} */ p) {
		if (p.estado === 'publicada' || p.estado === 'publicando') return;
		ed = { id: p.id, tipo: p.tipo, texto: p.texto ?? '', medios: (p.medios ?? []).map((/** @type {any} */ m) => ({ ...m })), fecha: p.programada_para ? aLocal(p.programada_para) : manana(), confirmo: false, red: p.red ?? 'instagram', redes: [p.red ?? 'instagram'] };
		importarDelBanco();
	}

	/** Lo que carga un bot trae fotos del banco como referencia al Drive: al abrirla, se copian a la carpeta pública @returns {Promise<void>} */
	async function importarDelBanco() {
		const lista = ed?.medios ?? [];
		for (let i = 0; i < lista.length; i++) {
			const m = lista[i];
			if (m.ruta || !m.drive_file_id || !ed) continue;
			subiendo++;
			try {
				const r = await fetch(`/api/drive/medio/${encodeURIComponent(m.drive_file_id)}?tam=1440`);
				if (!r.ok) throw new Error(String(r.status));
				const ruta = await subirBlob(await aJpeg(await r.blob(), ed.tipo), 'img', 'jpg');
				if (ed) ed.medios[i] = { ruta, tipo: 'img', origen: 'banco', ...(m.medio_id ? { medio_id: m.medio_id } : {}) };
			} catch (err) { toast(t('No se pudo traer la foto: {e}', { e: err instanceof Error ? err.message : String(err) })); }
			finally { subiendo--; }
		}
	}
	/** Miniatura de un archivo, esté ya en la carpeta pública o todavía en el Drive @param {any} m */
	const mini = (m) => (m?.ruta ? urlDe(m.ruta) : m?.drive_file_id ? `/api/drive/medio/${encodeURIComponent(m.drive_file_id)}?tam=300` : '');

	const aceptaVideo = $derived(ed ? ed.tipo !== 'post' : false);
	const aceptaFoto = $derived(ed ? ed.tipo !== 'reel' : false);
	const maximo = $derived(ed?.tipo === 'carrusel' ? 10 : 1);

	/** Foto a JPEG (Instagram solo acepta JPEG), de hasta 1440 px; en posts y carruseles se recorta al rango que admite Instagram (4:5 a 1,91:1) @param {Blob} b @param {string} tipo @returns {Promise<Blob>} */
	async function aJpeg(b, tipo) {
		const img = await createImageBitmap(b);
		let sx = 0, sy = 0, sw = img.width, sh = img.height;
		if (tipo === 'post' || tipo === 'carrusel') {
			const r = sw / sh;
			if (r < 0.8) { sh = Math.round(sw / 0.8); sy = Math.round((img.height - sh) / 2); }
			else if (r > 1.91) { sw = Math.round(sh * 1.91); sx = Math.round((img.width - sw) / 2); }
		}
		const esc = Math.min(1, 1440 / Math.max(sw, sh));
		const c = document.createElement('canvas');
		c.width = Math.round(sw * esc); c.height = Math.round(sh * esc);
		/** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
		return new Promise((ok, mal) => c.toBlob((x) => (x ? ok(x) : mal(new Error(t('No se pudo leer la imagen')))), 'image/jpeg', 0.9));
	}

	/** @param {Blob} blob @param {'img' | 'video'} tipo @param {string} ext */
	async function subirBlob(blob, tipo, ext) {
		const ruta = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
		const { error } = await sb().storage.from('publicaciones').upload(ruta, blob, { contentType: tipo === 'img' ? 'image/jpeg' : blob.type || 'video/mp4', upsert: false });
		if (error) throw error;
		return ruta;
	}

	/** @param {Event} e */
	async function alElegirArchivos(e) {
		if (!ed) return;
		const lista = [...(/** @type {HTMLInputElement} */ (e.currentTarget).files ?? [])].slice(0, maximo - ed.medios.length);
		for (const f of lista) {
			const esVideo = f.type.startsWith('video/');
			if (esVideo && !aceptaVideo) { toast(t('Este tipo de publicación no lleva videos.')); continue; }
			if (!esVideo && !aceptaFoto) { toast(t('Un reel lleva un video, no fotos.')); continue; }
			if (esVideo && f.size > 50 * 1024 * 1024) { toast(t('El video pesa más de 50 MB. Achícalo antes de subirlo.')); continue; }
			subiendo++;
			try {
				const ruta = esVideo ? await subirBlob(f, 'video', f.name.toLowerCase().endsWith('.mov') ? 'mov' : 'mp4') : await subirBlob(await aJpeg(f, ed.tipo), 'img', 'jpg');
				ed?.medios.push({ ruta, tipo: esVideo ? 'video' : 'img', origen: 'subida' });
			} catch (err) { toast(t('No se pudo subir: {e}', { e: err instanceof Error ? err.message : String(err) })); }
			finally { subiendo--; }
		}
		if (archivoEl) archivoEl.value = '';
	}

	/** @param {any} f */
	async function desdeBanco(f) {
		if (!ed || ed.medios.length >= maximo) return;
		subiendo++;
		try {
			const r = await fetch(`/api/drive/medio/${encodeURIComponent(f.drive_file_id)}?tam=1440`);
			if (!r.ok) throw new Error(String(r.status));
			const ruta = await subirBlob(await aJpeg(await r.blob(), ed.tipo), 'img', 'jpg');
			ed?.medios.push({ ruta, tipo: 'img', origen: 'banco', medio_id: f.id });
			if ((ed?.medios.length ?? 0) >= maximo) elegirBanco = false;
		} catch (err) { toast(t('No se pudo traer la foto: {e}', { e: err instanceof Error ? err.message : String(err) })); }
		finally { subiendo--; }
	}

	/** @param {number} i @param {number} d */
	function mover(i, d) { if (!ed) return; const j = i + d; if (j < 0 || j >= ed.medios.length) return; [ed.medios[i], ed.medios[j]] = [ed.medios[j], ed.medios[i]]; }
	/** @param {string} h */
	function hashtag(h) { if (!ed || ed.texto.includes(h)) return; ed.texto = (ed.texto.trimEnd() + (ed.texto.trim() ? ' ' : '') + h).slice(0, 2200); }

	const guardar = () => { guardando = true; return async (/** @type {any} */ { update, result }) => { guardando = false; await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else if (result.data?.ok) { toast(result.data.ok); ed = null; await invalidateAll(); } }; };
	$effect(() => {
		if (!ed) return;
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { if (elegirBanco) elegirBanco = false; else ed = null; } };
		document.addEventListener('keydown', esc);
		return () => document.removeEventListener('keydown', esc);
	});
</script>

<svelte:head><title>{t('Programador')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv pg">
		<div class="pv-head">
			<div><div class="eyebrow"><a href="/medios" class="pg-volver">{t('Medios y marca')}</a></div><h1 class="bebas">{t('Programador de publicaciones')}</h1></div>
			<div class="pv-tools">
				<div class="tabs" role="tablist" style="margin:0">
					<button role="tab" aria-selected={vista === 'cola'} onclick={() => (vista = 'cola')}>{t('Cola')}</button>
					<button role="tab" aria-selected={vista === 'calendario'} onclick={() => (vista = 'calendario')}>{t('Calendario')}</button>
				</div>
				<button class="btn" onclick={() => nueva()}>＋ {t('Nueva publicación')}</button>
			</div>
		</div>

		<div class="pg-conexion" class:ok={!!data.conexion}>
			<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>
			{#if data.conexion}
				<div class="pg-tx"><b>Instagram · @{data.conexion.usuario}</b><small>{t('Conectado. La llave no vence; se puede desconectar cuando quieras.')}</small></div>
				<form method="POST" action="?/desconectar" use:enhance={() => { if (!confirm(t('¿Desconectar Instagram? Lo programado no va a salir hasta que lo vuelvas a conectar.'))) return; return simple(); }}><input type="hidden" name="red" value="instagram" /><button class="btn ghost">{t('Desconectar')}</button></form>
			{:else}
				<div class="pg-tx"><b>{t('Instagram sin conectar')}</b><small>{data.appLista ? t('Conecta la cuenta de la red para que las publicaciones salgan solas. Puedes ir armándolas igual.') : t('Falta cargar en Cloudflare la clave secreta de la app de Meta. Mientras tanto puedes ir armando publicaciones.')}</small></div>
				{#if data.appLista}<a class="btn" href="/medios/programador/conectar" data-sveltekit-reload>{t('Conectar Instagram')}</a>{/if}
			{/if}
		</div>
		<div class="pg-conexion" class:ok={!!data.conexionFb}>
			<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M15 8h-2a2 2 0 00-2 2v11M8.5 13h6" /></svg>
			{#if data.conexionFb}
				<div class="pg-tx"><b>Facebook · {data.conexionFb.usuario}</b><small>{t('Página conectada. Sigue funcionando mientras la cuenta que la conectó la administre.')}</small></div>
				<form method="POST" action="?/desconectar" use:enhance={() => { if (!confirm(t('¿Desconectar la página de Facebook? Lo programado para la página no va a salir hasta que la vuelvas a conectar.'))) return; return simple(); }}><input type="hidden" name="red" value="facebook" /><button class="btn ghost">{t('Desconectar')}</button></form>
			{:else}
				<div class="pg-tx"><b>{t('Página de Facebook sin conectar')}</b><small>{t('Se conecta con una cuenta de Facebook que administre la página «Acts29 Latinoamérica» y tenga un rol en la app de Meta.')}</small></div>
				{#if data.appLista}<a class="btn" href="/medios/programador/conectar?red=facebook" data-sveltekit-reload>{t('Conectar Facebook')}</a>{/if}
			{/if}
		</div>

		<div class="pg-conexion" class:ok={!!data.conexionYt}>
			<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="4" /><path d="M10 9.5v5l4.5-2.5z" fill="currentColor" /></svg>
			{#if data.conexionYt}
				<div class="pg-tx"><b>YouTube · {data.conexionYt.usuario}</b><small>{t('Canal conectado. Hasta que Google apruebe la auditoría, los videos suben como privados.')} {t('También puedes quitar el acceso desde')} <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener">{t('tu cuenta de Google')}</a>.</small></div>
				<form method="POST" action="?/desconectar" use:enhance={() => { if (!confirm(t('¿Desconectar YouTube? Los videos programados para el canal no van a salir hasta que lo vuelvas a conectar.'))) return; return simple(); }}><input type="hidden" name="red" value="youtube" /><button class="btn ghost">{t('Desconectar')}</button></form>
			{:else}
				<div class="pg-tx"><b>{t('Canal de YouTube sin conectar')}</b><small>{#if data.googleListo}{t('Se conecta con la cuenta de Google que administra el canal «Acts 29 Latinoamerica».')} {t('Usa los Servicios de API de YouTube: al conectar aceptas las')} <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">{t('Condiciones de YouTube')}</a> {t('y se aplica la')} <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">{t('Política de Privacidad de Google')}</a>.{:else}{t('Falta crear el cliente de Google para YouTube y cargarlo en Cloudflare.')}{/if}</small></div>
				{#if data.googleListo}<a class="btn" href="/medios/programador/conectar?red=youtube" data-sveltekit-reload>{t('Conectar YouTube')}</a>{/if}
			{/if}
		</div>
		{#if data.aviso && data.aviso !== 'conectado' && data.aviso !== 'conectado-fb' && data.aviso !== 'conectado-yt' && data.aviso in AVISOS}<p class="pg-aviso" role="alert">{t(AVISOS[/** @type {keyof typeof AVISOS} */ (data.aviso)])}{#if data.detalle}<br /><small>{t('Detalle de Meta:')} {data.detalle}</small>{/if}</p>{/if}

		{#if vista === 'cola'}
			{#each grupos as [estado, lista] (estado)}
				<h2 class="pg-grupo">{t(ESTADO[/** @type {keyof typeof ESTADO} */ (estado)])} <span>{/** @type {any[]} */ (lista).length}</span></h2>
				<div class="pg-lista">
					{#each /** @type {any[]} */ (lista) as p (p.id)}
						<article class="pg-item">
							<button type="button" class="pg-mini" onclick={() => editar(p)} disabled={p.estado === 'publicada' || p.estado === 'publicando'} aria-label={t('Editar publicación')}>
								{#if p.medios?.[0]?.tipo === 'img'}<img src={mini(p.medios[0])} alt="" loading="lazy" />{:else if p.medios?.[0]}<span>▶</span>{:else}<span>—</span>{/if}
								{#if p.medios?.length > 1}<i>{p.medios.length}</i>{/if}
							</button>
							<div class="pg-cuerpo">
								<div class="pg-chips"><span class="chip pg-red {p.red}">{p.red === 'facebook' ? 'Facebook' : p.red === 'youtube' ? 'YouTube' : 'Instagram'}</span><span class="chip">{t(TIPOS.find((x) => x[0] === p.tipo)?.[1] ?? p.tipo)}</span><span class="pg-estado {p.estado}">{t(ESTADO[/** @type {keyof typeof ESTADO} */ (p.estado)])}</span>{#if p.bot_keys?.nombre}<span class="chip">🤖 {p.bot_keys.nombre}</span>{/if}</div>
								<b class="pg-fecha">{fechaHora(p.publicada_at ?? p.programada_para)}</b>
								<p class="pg-texto">{p.texto || t('(sin texto)')}</p>
								{#if p.estado === 'error' && p.error}<p class="pg-error">{p.error}</p>{/if}
								<div class="pg-acc">
									{#if p.estado === 'publicada' && p.permalink}<a href={p.permalink} target="_blank" rel="noopener">{t('Ver en Instagram')}</a>{/if}
									{#if p.estado !== 'publicada' && p.estado !== 'publicando'}<button type="button" onclick={() => editar(p)}>{t('Editar')}</button>{/if}
									{#if p.estado === 'error'}<form method="POST" action="?/reintentar" use:enhance={simple}><input type="hidden" name="id" value={p.id} /><button>{t('Reintentar')}</button></form>{/if}
									{#if p.estado !== 'publicada' && p.estado !== 'publicando'}<form method="POST" action="?/cancelar" use:enhance={() => { if (!confirm(t('¿Cancelar esta publicación? No va a salir.'))) return; return simple(); }}><input type="hidden" name="id" value={p.id} /><button>{t('Cancelar')}</button></form>{/if}
								</div>
							</div>
						</article>
					{/each}
				</div>
			{:else}
				<div class="ac-empty">{t('Todavía no hay publicaciones. Arma la primera con «Nueva publicación».')}</div>
			{/each}
		{:else}
			<div class="pg-cal-head">
				<button class="btn ghost" aria-label={t('Mes anterior')} onclick={() => (mes = new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}>‹</button>
				<b>{nombreMes}</b>
				<button class="btn ghost" aria-label={t('Mes siguiente')} onclick={() => (mes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}>›</button>
			</div>
			<div class="pg-cal">
				{#each diasSemana as d (d)}<div class="pg-dsem">{d}</div>{/each}
				{#each dias as d, i (i)}
					{#if d}
						<div class="pg-dia" class:hoy={d.fecha.toDateString() === new Date().toDateString()}>
							<button type="button" class="pg-n" onclick={() => nueva(d.fecha)} aria-label={t('Nueva publicación el {d}', { d: d.n })}>{d.n}</button>
							{#each d.pubs as p (p.id)}<button type="button" class="pg-ev {p.estado}" onclick={() => (p.estado === 'publicada' && p.permalink ? window.open(p.permalink, '_blank', 'noopener') : editar(p))}>{new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit' }).format(new Date(p.publicada_at ?? p.programada_para))} {p.red === 'facebook' ? 'FB' : p.red === 'youtube' ? 'YT' : 'IG'} · {t(TIPOS.find((x) => x[0] === p.tipo)?.[1] ?? '')}</button>{/each}
						</div>
					{:else}<div class="pg-dia vacio"></div>{/if}
				{/each}
			</div>
		{/if}
	</div>
</section>

{#if ed}
	<div class="pg-fondo" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) ed = null; }}>
		<div class="pg-editor" role="dialog" aria-modal="true" aria-labelledby="pg-ed-t">
			<div class="pg-ed-head"><h2 id="pg-ed-t">{ed.id ? t('Editar publicación') : t('Nueva publicación')}</h2><button type="button" class="pg-x" aria-label={t('Cerrar')} onclick={() => (ed = null)}>✕</button></div>
			<div class="pg-ed-grid">
				<div class="pg-ed-form">
					<fieldset class="pg-redes"><legend>{t('Publicar en')}</legend>
						{#if ed.id}<span class="chip">{ed.red === 'facebook' ? 'Facebook' : ed.red === 'youtube' ? 'YouTube' : 'Instagram'}</span>
						{:else}{#each [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube']] as [k, n] (k)}<label class:pg-off={k === 'youtube' && ed.tipo !== 'reel'}><input type="checkbox" disabled={k === 'youtube' && ed.tipo !== 'reel'} checked={ed.redes.includes(k)} onchange={(e) => { if (!ed) return; const si = /** @type {HTMLInputElement} */ (e.currentTarget).checked; ed.redes = si ? [...new Set([...ed.redes, k])] : ed.redes.filter((x) => x !== k); }} />{n}</label>{/each}{/if}
					</fieldset>
					<fieldset class="pg-tipos"><legend>{t('Tipo')}</legend>
						{#each TIPOS as [k, n, d] (k)}<label class:sel={ed.tipo === k}><input type="radio" name="tipo-ui" value={k} checked={ed.tipo === k} disabled={ed.medios.length > 0 && ((k === 'reel' && ed.medios.some((m) => m.tipo === 'img')) || (k === 'post' && ed.medios.some((m) => m.tipo === 'video')))} onchange={() => { if (ed) { ed.tipo = k; if (k !== 'carrusel') ed.medios = ed.medios.slice(0, 1); if (k !== 'reel' && !ed.id) ed.redes = ed.redes.filter((x) => x !== 'youtube'); } }} /><b>{t(n)}</b><small>{t(d)}</small></label>{/each}
					</fieldset>

					<div class="pg-lbl">{t('Fotos y videos')} <small>{ed.medios.length}/{maximo}</small></div>
					<div class="pg-medios">
						{#each ed.medios as m, i (m.ruta ?? m.drive_file_id)}
							<div class="pg-medio">
								{#if m.tipo === 'img'}<img src={mini(m)} alt="" />{:else}<video src={mini(m)} muted playsinline preload="metadata"></video>{/if}
								<div class="pg-medio-acc">
									{#if ed.medios.length > 1}<button type="button" aria-label={t('Mover antes')} onclick={() => mover(i, -1)}>‹</button><button type="button" aria-label={t('Mover después')} onclick={() => mover(i, 1)}>›</button>{/if}
									<button type="button" aria-label={t('Quitar')} onclick={() => ed?.medios.splice(i, 1)}>✕</button>
								</div>
							</div>
						{/each}
						{#if subiendo}<div class="pg-medio cargando" role="status">{t('Subiendo…')}</div>{/if}
					</div>
					{#if ed.medios.length < maximo}
						<div class="pg-fila">
							<label class="btn ghost">{t('Subir archivos')}<input bind:this={archivoEl} type="file" hidden multiple={ed.tipo === 'carrusel'} accept={[aceptaFoto ? 'image/jpeg,image/png,image/webp,image/heic' : '', aceptaVideo ? 'video/mp4,video/quicktime' : ''].filter(Boolean).join(',')} onchange={alElegirArchivos} /></label>
							{#if aceptaFoto}<button type="button" class="btn ghost" onclick={() => (elegirBanco = true)}>{t('Elegir del banco de fotos')}</button>{/if}
						</div>
					{/if}
					<p class="pg-nota">{t('Las fotos se pasan a JPEG y, en posts y carruseles, se recortan al formato que acepta Instagram. Los videos: MP4 o MOV de hasta 50 MB; para reels e historias, verticales.')}</p>

					<label class="pg-lbl" for="pg-texto">{t('Texto')} <small class:pg-limite={ed.texto.length > 2100}>{ed.texto.length}/2200</small></label>
					<textarea id="pg-texto" class="field" rows="7" maxlength="2200" bind:value={ed.texto} placeholder={ed.tipo === 'historia' ? t('Las historias no llevan texto en Instagram; esto queda solo como nota.') : t('Escribe el texto de la publicación…')}></textarea>
					<div class="pg-hashtags">{#each HASHTAGS as h (h)}<button type="button" class="chip" onclick={() => hashtag(h)}>{h}</button>{/each}</div>

					<label class="pg-lbl" for="pg-fecha">{t('Fecha y hora')}</label>
					<input id="pg-fecha" class="field" type="datetime-local" bind:value={ed.fecha} />
					<small class="pg-nota">{t('En tu hora local. Sale en los 5 minutos siguientes.')}</small>

					<form method="POST" action="?/guardar" use:enhance={guardar} class="pg-guardar">
						<input type="hidden" name="id" value={ed.id ?? ''} />
						<input type="hidden" name="red" value={ed.red} />
						{#each ed.redes as r (r)}<input type="hidden" name="redes" value={r} />{/each}
						<input type="hidden" name="tipo" value={ed.tipo} />
						<input type="hidden" name="texto" value={ed.texto} />
						<input type="hidden" name="medios" value={JSON.stringify(ed.medios)} />
						<input type="hidden" name="fecha" value={ed.fecha ? new Date(ed.fecha).toISOString() : ''} />
						<input type="hidden" name="confirmo" value={ed.confirmo ? 'si' : ''} />
						<label class="pg-confirmo"><input type="checkbox" bind:checked={ed.confirmo} />{t('Revisé el texto, los archivos y los permisos de las fotos.')}</label>
						<div class="pg-fila">
							<button class="btn" name="accion" value="programar" disabled={guardando || !!subiendo || !ed.confirmo || (!ed.id && !ed.redes.length)}>{t('Programar')}</button>
							<button class="btn ghost" name="accion" value="borrador" disabled={guardando || !!subiendo}>{t('Guardar borrador')}</button>
						</div>
					</form>
				</div>

				<div class="pg-previa" aria-label={t('Vista previa')}>
					<div class="pg-lbl">{t('Vista previa')}</div>
					<div class="pg-tel" class:vertical={ed.tipo === 'reel' || ed.tipo === 'historia'}>
						<div class="pg-tel-head"><img src="/marca/Circle-Barley.png" alt="" /><b>{data.conexion?.usuario ?? 'acts29.latinoamerica'}</b></div>
						<div class="pg-tel-media">
							{#if ed.medios[0]?.tipo === 'img'}<img src={mini(ed.medios[0])} alt="" />{:else if ed.medios[0]}<video src={mini(ed.medios[0])} muted playsinline loop autoplay></video>{:else}<span>{t('Sin archivos')}</span>{/if}
							{#if ed.medios.length > 1}<i class="pg-tel-n">1/{ed.medios.length}</i>{/if}
						</div>
						{#if ed.tipo !== 'historia'}<p class="pg-tel-tx"><b>{data.conexion?.usuario ?? 'acts29.latinoamerica'}</b> {ed.texto}</p>{/if}
					</div>
				</div>
			</div>
		</div>
	</div>
{/if}

{#if ed && elegirBanco}
	<div class="pg-fondo arriba" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) elegirBanco = false; }}>
		<div class="pg-editor pg-banco" role="dialog" aria-modal="true" aria-labelledby="pg-bc-t">
			<div class="pg-ed-head"><h2 id="pg-bc-t">{t('Banco de fotos · solo aptas para redes')}</h2><button type="button" class="pg-x" aria-label={t('Cerrar')} onclick={() => (elegirBanco = false)}>✕</button></div>
			{#if data.banco.length}
				{#if colecciones.length}
					<select class="field pg-banco-filtro" aria-label={t('Grupo de fotos')} bind:value={grupoBanco}>
						<option value="">{t('Todas las fotos')}</option>
						<option value="·act">{t('De las actividades')}</option>
						{#each colecciones as c (c)}<option value={c}>{c}</option>{/each}
					</select>
				{/if}
				<div class="pg-banco-grid">
					{#each bancoVisible as f (f.id)}
						<button type="button" class="pg-bf" disabled={!!subiendo || ed.medios.some((m) => m.medio_id === f.id)} onclick={() => desdeBanco(f)} title={f.activities?.name ?? f.coleccion}>
							<img src="/api/drive/medio/{encodeURIComponent(f.drive_file_id)}?tam=300" alt={f.activities?.name ?? f.coleccion ?? ''} loading="lazy" />
						</button>
					{/each}
				</div>
			{:else}<p class="g-note">{t('Todavía no hay fotos marcadas como aptas para redes. Márcalas en Medios › Banco de fotos.')}</p>{/if}
			{#if subiendo}<p class="pg-nota" role="status">{t('Trayendo la foto…')}</p>{/if}
		</div>
	</div>
{/if}

<style>
	.pg { max-width: 1100px; padding-bottom: 80px; }
	.pg-volver { color: inherit; text-decoration: none; }
	.pg-volver::before { content: '‹ '; }
	.pg-conexion { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; border: 1px solid var(--line); border-radius: 14px; padding: 12px 16px; margin: 4px 0 18px; background: rgba(240, 122, 107, .06); color: var(--ink); }
	.pg-conexion.ok { background: rgba(120, 200, 140, .07); }
	.pg-aviso { border: 1px solid rgba(240, 122, 107, .4); background: rgba(240, 122, 107, .08); border-radius: 12px; padding: 10px 14px; font-size: 14px; margin: -8px 0 16px; overflow-wrap: anywhere; }
	.pg-aviso small { color: var(--muted); font-size: 12.5px; }
	.pg-tx { flex: 1 1 260px; display: grid; gap: 2px; font-size: 14px; }
	.pg-tx small { color: var(--muted); font-size: 12.5px; }
	.pg-grupo { font-size: 12px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin: 18px 0 8px; }
	.pg-grupo span { color: var(--gold-2); margin-left: 4px; }
	.pg-lista { display: grid; gap: 10px; }
	.pg-item { display: flex; gap: 12px; border: 1px solid var(--line); border-radius: 14px; padding: 10px; background: rgba(0, 26, 41, .35); }
	.pg-mini { flex: none; width: 84px; height: 84px; border-radius: 10px; overflow: hidden; position: relative; background: var(--navy-3); display: grid; place-items: center; color: var(--muted); font-size: 22px; }
	.pg-mini img { width: 100%; height: 100%; object-fit: cover; }
	.pg-mini i { position: absolute; top: 4px; right: 4px; font-style: normal; font-size: 11px; font-weight: 800; background: rgba(0, 0, 0, .6); color: #fff; border-radius: 8px; padding: 1px 6px; }
	.pg-cuerpo { flex: 1; min-width: 0; display: grid; gap: 4px; }
	.pg-chips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
	.pg-estado { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; border: 1px solid var(--line-2); }
	.pg-estado.programada, .pg-estado.publicando { color: var(--gold-2); border-color: var(--gold); }
	.pg-estado.publicada { color: var(--ok); border-color: currentColor; }
	.pg-estado.error { color: var(--danger); border-color: currentColor; }
	.pg-estado.revisar { color: #9cc8ff; border-color: currentColor; }
	.pg-fecha { font-size: 13.5px; }
	.pg-texto { font-size: 13px; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
	.pg-error { font-size: 12.5px; color: var(--danger); overflow-wrap: anywhere; }
	.pg-acc { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
	.pg-acc a, .pg-acc button { font-size: 12.5px; color: var(--gold-2); text-decoration: underline; min-height: 32px; background: none; border: 0; padding: 0; cursor: pointer; font-family: inherit; }
	.pg-cal-head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
	.pg-cal-head b { min-width: 160px; text-align: center; }
	.pg-cal-head b::first-letter { text-transform: uppercase; }
	.pg-cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
	.pg-dsem { font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; text-align: center; padding: 4px 0; }
	.pg-dia { min-height: 92px; border: 1px solid var(--line); border-radius: 10px; padding: 4px; display: flex; flex-direction: column; gap: 3px; background: rgba(0, 26, 41, .3); min-width: 0; }
	.pg-dia.vacio { border: 0; background: none; }
	.pg-dia.hoy { border-color: var(--gold); }
	.pg-n { align-self: flex-start; font-size: 12px; font-weight: 700; color: var(--muted); background: none; border: 0; min-width: 28px; min-height: 28px; border-radius: 8px; cursor: pointer; }
	.pg-n:hover { background: rgba(240, 240, 232, .08); color: var(--ink); }
	.pg-ev { font-size: 10.5px; text-align: left; border-radius: 6px; padding: 3px 5px; background: rgba(189, 149, 85, .18); color: var(--ink); border: 0; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.pg-ev.publicada { background: rgba(120, 200, 140, .18); }
	.pg-ev.error { background: rgba(240, 122, 107, .25); }
	.pg-ev.borrador, .pg-ev.revisar { background: rgba(240, 240, 232, .08); color: var(--muted); }
	.pg-fondo { position: fixed; inset: 0; z-index: 60; background: rgba(0, 10, 18, .7); display: grid; place-items: center; padding: 12px; }
	.pg-fondo.arriba { z-index: 70; }
	.pg-editor { width: min(980px, 100%); max-height: calc(100dvh - 24px); overflow-y: auto; background: var(--navy-2, #00263B); border: 1px solid var(--line-2); border-radius: 18px; padding: 16px; }
	.pg-ed-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
	.pg-ed-head h2 { font-size: 17px; }
	.pg-x { width: 40px; height: 40px; border-radius: 10px; background: none; border: 1px solid var(--line); color: var(--ink); cursor: pointer; }
	.pg-ed-grid { display: grid; gap: 18px; }
	.pg-ed-form { display: grid; gap: 10px; min-width: 0; }
	.pg-redes { border: 0; padding: 0; margin: 0; display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
	.pg-redes legend { font-size: 12px; color: var(--muted); margin-bottom: 4px; }
	.pg-redes label { display: flex; gap: 6px; align-items: center; font-size: 14px; font-weight: 600; cursor: pointer; min-height: 36px; }
	.pg-redes input { accent-color: var(--gold); width: 18px; height: 18px; }
	.pg-red.facebook { color: #9cc8ff; }
	.pg-red.youtube { color: #ff9b8f; }
	.pg-redes label.pg-off { opacity: .45; cursor: not-allowed; }
	.pg-tipos { border: 0; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
	.pg-tipos legend { font-size: 12px; color: var(--muted); margin-bottom: 4px; }
	.pg-tipos label { border: 1px solid var(--line); border-radius: 12px; padding: 8px 10px; display: grid; gap: 1px; cursor: pointer; }
	.pg-tipos label.sel { border-color: var(--gold); background: rgba(189, 149, 85, .1); }
	.pg-tipos input { position: absolute; opacity: 0; pointer-events: none; }
	.pg-tipos label:has(input:focus-visible) { outline: 2px solid var(--gold-2); }
	.pg-tipos label:has(input:disabled) { opacity: .4; cursor: not-allowed; }
	.pg-tipos b { font-size: 14px; }
	.pg-tipos small { font-size: 11.5px; color: var(--muted); }
	.pg-lbl { font-size: 12px; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; margin-top: 4px; }
	.pg-limite { color: var(--danger); font-weight: 700; }
	.pg-medios { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; }
	.pg-medio { position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden; background: var(--navy-3); }
	.pg-medio img, .pg-medio video { width: 100%; height: 100%; object-fit: cover; }
	.pg-medio.cargando { display: grid; place-items: center; font-size: 12px; color: var(--muted); }
	.pg-medio-acc { position: absolute; inset: auto 4px 4px 4px; display: flex; gap: 4px; justify-content: flex-end; }
	.pg-medio-acc button { width: 30px; height: 30px; border-radius: 8px; border: 0; background: rgba(0, 0, 0, .65); color: #fff; cursor: pointer; }
	.pg-fila { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
	.pg-fila label.btn { cursor: pointer; display: inline-flex; align-items: center; }
	.pg-nota { font-size: 11.5px; color: var(--dim, var(--muted)); line-height: 1.5; }
	.pg-ed-form textarea, .pg-ed-form input.field { width: 100%; font-size: 16px; }
	.pg-hashtags { display: flex; gap: 6px; flex-wrap: wrap; }
	.pg-hashtags .chip { cursor: pointer; }
	.pg-guardar { display: grid; gap: 10px; margin-top: 6px; border-top: 1px solid var(--line); padding-top: 12px; }
	.pg-confirmo { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; cursor: pointer; }
	.pg-confirmo input { margin-top: 3px; accent-color: var(--gold); width: 18px; height: 18px; flex: none; }
	.pg-previa { min-width: 0; }
	.pg-tel { margin-top: 6px; width: min(320px, 100%); border-radius: 18px; overflow: hidden; background: #fff; color: #111; border: 1px solid var(--line-2); }
	.pg-tel-head { display: flex; align-items: center; gap: 8px; padding: 8px 10px; font-size: 13px; }
	.pg-tel-head img { width: 28px; height: 28px; border-radius: 50%; background: #00263B; }
	.pg-tel-media { position: relative; aspect-ratio: 4 / 5; background: #eee; display: grid; place-items: center; color: #888; font-size: 13px; }
	.pg-tel.vertical .pg-tel-media { aspect-ratio: 9 / 16; }
	.pg-tel-media img, .pg-tel-media video { width: 100%; height: 100%; object-fit: cover; }
	.pg-tel-n { position: absolute; top: 8px; right: 8px; font-style: normal; font-size: 11px; background: rgba(0, 0, 0, .6); color: #fff; border-radius: 10px; padding: 2px 7px; }
	.pg-tel-tx { padding: 8px 10px 12px; font-size: 13px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 180px; overflow-y: auto; }
	.pg-banco { max-width: 760px; }
	.pg-banco-filtro { width: 100%; margin-bottom: 10px; }
	.pg-banco-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 6px; }
	.pg-bf { aspect-ratio: 1; border-radius: 10px; overflow: hidden; border: 0; padding: 0; cursor: pointer; background: var(--navy-3); }
	.pg-bf img { width: 100%; height: 100%; object-fit: cover; }
	.pg-bf:disabled { opacity: .35; cursor: default; }
	@media (min-width: 820px) {
		.pg-ed-grid { grid-template-columns: minmax(0, 1fr) 320px; }
		.pg-tipos { grid-template-columns: repeat(4, minmax(0, 1fr)); }
	}
	@media (max-width: 560px) {
		.pg-dia { min-height: 64px; }
		.pg-ev { font-size: 0; height: 8px; padding: 0; }
		.pg-editor { padding: 12px; border-radius: 14px; }
	}
</style>
