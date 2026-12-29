<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { PUBLIC_SUPABASE_URL } from '$app/env/public';
	import { sb } from '#lib/supabase-browser.js';
	import { toast } from '#lib/ui.svelte.js';
	import { t, loc } from '#lib/i18n.svelte.js';
	import Visor from '#lib/components/Visor.svelte';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	// Visor: las fotos y videos de una publicación en grande, con flechas para recorrer el carrusel
	/** @type {{ lista: { url?: string, drive_file_id?: string, kind: string, name: string }[], inicio: number, titulo: string } | null} */
	let visor = $state(null);
	/** @param {any[]} medios @param {number} inicio @param {string} titulo */
	function verEnGrande(medios, inicio, titulo) {
		const lista = medios.map((m, i) => ({
			...(m.ruta ? { url: urlDe(m.ruta) } : { drive_file_id: String(m.drive_file_id ?? '') }),
			kind: m.tipo === 'video' ? 'video' : 'img',
			name: t('Archivo {n}', { n: i + 1 })
		}));
		if (lista.length) visor = { lista, inicio, titulo };
	}

	const TIPOS = /** @type {const} */ ([['post', 'Post', 'Una foto'], ['carrusel', 'Carrusel', 'De 2 a 10 fotos o videos'], ['reel', 'Reel', 'Un video vertical'], ['historia', 'Historia', 'Una foto o un video, 24 horas']]);
	const REDES = /** @type {const} */ ([['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube']]);
	/** @type {Record<string, number>} */ const ORDEN = { instagram: 0, facebook: 1, youtube: 2 };
	const EDITABLES = ['borrador', 'revisar', 'programada', 'error'];
	// horarios sugeridos para la cola («lugares libres»)
	const HORAS_SUGERIDAS = [10, 18];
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
	const hora = (/** @type {string | Date} */ x) => new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit' }).format(new Date(x));
	const aLocal = (/** @type {string} */ iso) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
	const nombreRed = (/** @type {string} */ r) => REDES.find((x) => x[0] === r)?.[1] ?? r;
	const nombreTipo = (/** @type {string} */ k) => t(TIPOS.find((x) => x[0] === k)?.[1] ?? k);
	const simple = () => async (/** @type {any} */ { update, result }) => { await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else if (result.data?.ok) toast(result.data.ok); };
	const conexionDe = (/** @type {string} */ r) => (r === 'facebook' ? data.conexionFb : r === 'youtube' ? data.conexionYt : data.conexion);

	$effect(() => { const a = data.aviso; if (a && a in AVISOS) toast(t(AVISOS[/** @type {keyof typeof AVISOS} */ (a)])); });
	// las conexiones se ven abiertas si hay un aviso o si no hay ninguna red conectada (solo al entrar)
	const abrirConexiones = () => !!(data.aviso && data.aviso in AVISOS) || !(data.conexion || data.conexionFb || data.conexionYt);
	let verConexiones = $state(abrirConexiones());

	// ---------- tarjetas: las filas de un mismo «grupo» se ven como una sola publicación ----------
	/** @param {any} p */
	const bandeja = (p) => (p.estado === 'programada' || p.estado === 'publicando' ? 'cola' : p.estado);
	/** @typedef {{ key: string, bandeja: string, filas: any[], tipo: string, fecha: string | null, texto: string, medios: any[], bot: string | null, editable: boolean }} Tarjeta */
	/** @param {any[]} filas @returns {Tarjeta[]} */
	function armar(filas) {
		/** @type {Map<string, any[]>} */ const m = new Map();
		for (const p of filas) { const k = `${bandeja(p)}:${p.grupo ?? 'id' + p.id}`; const l = m.get(k); if (l) l.push(p); else m.set(k, [p]); }
		return [...m].map(([key, fs]) => {
			fs.sort((a, b) => ORDEN[a.red] - ORDEN[b.red]);
			const p = fs[0], b = bandeja(p);
			const fechas = fs.map((x) => (b === 'publicada' ? x.publicada_at : x.programada_para)).filter(Boolean).sort();
			return { key, bandeja: b, filas: fs, tipo: p.tipo, fecha: (b === 'publicada' ? fechas.at(-1) : fechas[0]) ?? null, texto: p.texto ?? '', medios: p.medios ?? [], bot: fs.find((x) => x.bot_keys?.nombre)?.bot_keys?.nombre ?? null, editable: fs.some((x) => EDITABLES.includes(x.estado)) };
		});
	}
	let filtroRed = $state('');
	const todas = $derived(armar(data.publicaciones));
	const visibles = $derived(filtroRed ? todas.filter((c) => c.filas.some((p) => p.red === filtroRed)) : todas);
	/** Las otras redes del mismo grupo que están en otra bandeja (p. ej. Instagram ya salió y Facebook dio error) @param {Tarjeta} c */
	const otras = (c) => (c.filas[0].grupo ? data.publicaciones.filter((p) => p.grupo === c.filas[0].grupo && bandeja(p) !== c.bandeja) : []);

	// ---------- vista ----------
	let vista = $state(/** @type {'lista' | 'calendario'} */ ('lista'));
	let escala = $state(/** @type {'mes' | 'semana'} */ ('semana'));
	let pestana = $state('cola');
	$effect(() => { try { const v = localStorage.getItem('pg-vista'); if (v === 'calendario') vista = 'calendario'; const e = localStorage.getItem('pg-escala'); if (e === 'mes') escala = 'mes'; } catch { /* sin almacenamiento */ } });
	const recordar = (/** @type {string} */ k, /** @type {string} */ v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

	const PESTANAS = /** @type {const} */ ([['cola', 'Cola'], ['revisar', 'Para revisar'], ['borrador', 'Borradores'], ['publicada', 'Publicadas'], ['error', 'Errores']]);
	const cuenta = $derived(Object.fromEntries(PESTANAS.map(([k]) => [k, visibles.filter((c) => c.bandeja === k).length])));
	const pestanas = $derived(PESTANAS.filter(([k]) => k !== 'error' || cuenta.error > 0));
	$effect(() => { if (pestana === 'error' && !cuenta.error) pestana = 'cola'; });

	/** Lugares libres de la cola: los horarios sugeridos de los próximos 7 días que no tienen nada cerca */
	const libres = $derived.by(() => {
		const cola = todas.filter((c) => c.bandeja === 'cola' && c.fecha).map((c) => new Date(/** @type {string} */ (c.fecha)).getTime());
		/** @type {Date[]} */ const out = [];
		const ahora = Date.now();
		for (let i = 0; i < 7; i++) for (const h of HORAS_SUGERIDAS) {
			const d = new Date(); d.setDate(d.getDate() + i); d.setHours(h, 0, 0, 0);
			if (d.getTime() > ahora + 15 * 60000 && !cola.some((x) => Math.abs(x - d.getTime()) < 90 * 60000)) out.push(d);
		}
		return out;
	});

	/** @typedef {{ tipo: 'pub', c: Tarjeta, t: number } | { tipo: 'libre', d: Date, t: number }} Fila */
	/** La pestaña elegida, agrupada por día (lo sin fecha va al final) */
	const dias = $derived.by(() => {
		const desc = pestana === 'publicada';
		/** @type {Fila[]} */ const filas = visibles.filter((c) => c.bandeja === pestana).map((c) => ({ tipo: 'pub', c, t: c.fecha ? new Date(c.fecha).getTime() : NaN }));
		// (los «lugares libres» ya no se muestran: la hora se elige al crear la publicación, y así solo
		// quedan los días que tienen algo — pedido de Facundo, 4 dic 2026)
		/** @type {Map<string, { fecha: Date | null, filas: Fila[] }>} */ const m = new Map();
		for (const f of filas) {
			const d = Number.isNaN(f.t) ? null : new Date(f.t);
			const k = d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : 'sin';
			const g = m.get(k); if (g) g.filas.push(f); else m.set(k, { fecha: d, filas: [f] });
		}
		const grupos = [...m.values()];
		for (const g of grupos) g.filas.sort((a, b) => (desc ? b.t - a.t : a.t - b.t));
		grupos.sort((a, b) => (!a.fecha ? 1 : !b.fecha ? -1 : desc ? b.fecha.getTime() - a.fecha.getTime() : a.fecha.getTime() - b.fecha.getTime()));
		return grupos;
	});
	/** @param {Date} d */
	function etiquetaDia(d) {
		const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
		const x = new Date(d); x.setHours(0, 0, 0, 0);
		const dif = Math.round((x.getTime() - hoy.getTime()) / 86400000);
		const larga = new Intl.DateTimeFormat(loc(), { weekday: 'long', day: 'numeric', month: 'long', ...(x.getFullYear() !== hoy.getFullYear() ? { year: 'numeric' } : {}) }).format(d);
		return { pre: dif === 0 ? t('Hoy') : dif === 1 ? t('Mañana') : dif === -1 ? t('Ayer') : '', larga };
	}
	const abiertos = new SvelteSet();
	let menu = $state(/** @type {string | null} */ (null));
	$effect(() => {
		if (!menu) return;
		const cerrar = () => (menu = null);
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') menu = null; };
		setTimeout(() => document.addEventListener('click', cerrar), 0);
		document.addEventListener('keydown', esc);
		return () => { document.removeEventListener('click', cerrar); document.removeEventListener('keydown', esc); };
	});
	/** @param {Tarjeta} c */
	const idsEditables = (c) => c.filas.filter((p) => EDITABLES.includes(p.estado)).map((p) => p.id);
	/** @param {Tarjeta} c */
	const confirmarAhora = (c) => () => {
		if (!confirm(t('¿Publicar ahora en {redes}? Confirmas que revisaste el texto, los archivos y los permisos de las fotos.', { redes: c.filas.filter((p) => EDITABLES.includes(p.estado)).map((p) => nombreRed(p.red)).join(' + ') }))) return;
		return simple();
	};

	// ---------- calendario ----------
	const hoy0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
	const lunesDe = (/** @type {Date} */ d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
	let ancla = $state(hoy0());
	const mismoDia = (/** @type {Date} */ a, /** @type {Date} */ b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
	/** @param {Date} d */
	const delDia = (d) => visibles.filter((c) => c.fecha && mismoDia(new Date(c.fecha), d)).sort((a, b) => /** @type {string} */ (a.fecha).localeCompare(/** @type {string} */ (b.fecha)));
	const celdas = $derived.by(() => {
		if (escala === 'semana') { const l = lunesDe(ancla); return [...Array(7)].map((_, i) => { const d = new Date(l); d.setDate(l.getDate() + i); return d; }); }
		const y = ancla.getFullYear(), m = ancla.getMonth();
		/** @type {(Date | null)[]} */ const out = Array((new Date(y, m, 1).getDay() + 6) % 7).fill(null);
		for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) out.push(new Date(y, m, n));
		return out;
	});
	const titulo = $derived.by(() => {
		if (escala === 'mes') return new Intl.DateTimeFormat(loc(), { month: 'long', year: 'numeric' }).format(ancla);
		const l = lunesDe(ancla), d = new Date(l); d.setDate(l.getDate() + 6);
		return new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short' }).formatRange(l, d);
	});
	function mover(/** @type {number} */ n) {
		const d = new Date(ancla);
		if (escala === 'mes') { d.setDate(1); d.setMonth(d.getMonth() + n); } else d.setDate(d.getDate() + 7 * n);
		ancla = d;
	}
	const diasSemana = $derived([...Array(7)].map((_, i) => new Intl.DateTimeFormat(loc(), { weekday: 'short' }).format(new Date(2024, 0, 1 + i))));

	// arrastrar para reprogramar (en la computadora)
	let arrastrada = $state(/** @type {Tarjeta | null} */ (null));
	let sobre = $state(/** @type {string | null} */ (null));
	let repro = $state({ ids: /** @type {number[]} */ ([]), fecha: '' });
	/** @type {HTMLFormElement | undefined} */ let formRepro = $state();
	/** @param {Tarjeta} c */
	const sePuedeMover = (c) => c.editable && c.bandeja !== 'publicada';
	// los próximos 14 días, para la franja donde se suelta una publicación en la vista de lista
	const proximos = $derived([...Array(14)].map((_, i) => { const d = hoy0(); d.setDate(d.getDate() + i); return d; }));
	/** @param {Date} dia */
	async function soltar(dia) {
		const c = arrastrada; arrastrada = null; sobre = null;
		if (!c) return;
		// mantiene la hora; un borrador sin fecha toma las 10:00
		const vieja = c.fecha ? new Date(c.fecha) : null;
		if (vieja && mismoDia(vieja, dia)) return;
		const nueva = new Date(dia); nueva.setHours(vieja ? vieja.getHours() : 10, vieja ? vieja.getMinutes() : 0, 0, 0);
		if (nueva.getTime() < Date.now()) { toast(t('Esa hora ya pasó. Elige una fecha futura.')); return; }
		repro = { ids: idsEditables(c), fecha: nueva.toISOString() };
		await tick();
		formRepro?.requestSubmit();
	}

	// ---------- editor ----------
	/** @typedef {{ ruta?: string, drive_file_id?: string, tipo: 'img' | 'video', origen: string, medio_id?: number }} Medio */
	/** @typedef {{ ids: number[], tipo: string, comun: string, textos: Record<string, string | null>, medios: Medio[], fecha: string, confirmo: boolean, redes: string[], fijas: { red: string, estado: string }[], pestana: string }} Editor */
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
	// «Pasar a la cola» desde la tarjeta de un borrador: propone su fecha si es futura, o mañana a las 10
	let cola = $state(/** @type {string | null} */ (null));
	let colaFecha = $state(''), colaOk = $state(false), guardandoCola = $state(false);
	/** @param {Tarjeta} c */
	function abrirCola(c) {
		if (cola === c.key) { cola = null; return; }
		const f = c.fecha ? new Date(c.fecha) : null;
		colaFecha = f && f.getTime() > Date.now() + 5 * 60000 ? aLocal(f.toISOString()) : manana();
		colaOk = false;
		cola = c.key;
	}
	/** @param {Date} [dia] @param {boolean} [exacta] */
	function nueva(dia = new Date(), exacta = false) {
		// a las 10:00 del día elegido; si ya pasó, a las 10:00 del día siguiente
		const d = new Date(dia);
		if (!exacta) { d.setHours(10, 0, 0, 0); if (d.getTime() < Date.now()) { d.setTime(Date.now()); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); } }
		const redes = /** @type {string[]} */ (['instagram', 'facebook'].filter((r) => conexionDe(r)));
		ed = { ids: [], tipo: 'post', comun: '', textos: { instagram: null, facebook: null, youtube: null }, medios: [], fecha: aLocal(d.toISOString()), confirmo: false, redes: redes.length ? redes : ['instagram'], fijas: [], pestana: 'todas' };
	}
	/** Abre la publicación con todas sus redes que todavía se pueden cambiar @param {Tarjeta} c */
	function editar(c) {
		const g = c.filas[0].grupo;
		const filas = (g ? data.publicaciones.filter((p) => p.grupo === g) : c.filas).slice().sort((a, b) => ORDEN[a.red] - ORDEN[b.red]);
		const ok = filas.filter((p) => EDITABLES.includes(p.estado));
		if (!ok.length) return;
		const base = ok[0];
		/** @type {Record<string, string | null>} */ const textos = { instagram: null, facebook: null, youtube: null };
		for (const p of ok.slice(1)) if ((p.texto ?? '') !== (base.texto ?? '')) textos[p.red] = p.texto ?? '';
		ed = { ids: ok.map((p) => p.id), tipo: base.tipo, comun: base.texto ?? '', textos, medios: (base.medios ?? []).map((/** @type {any} */ m) => ({ ...m })), fecha: base.programada_para ? aLocal(base.programada_para) : manana(), confirmo: false, redes: ok.map((p) => p.red), fijas: filas.filter((p) => !EDITABLES.includes(p.estado)).map((p) => ({ red: p.red, estado: p.estado })), pestana: 'todas' };
		importarDelBanco();
	}
	const textoDe = (/** @type {string} */ red) => (ed ? (ed.textos[red] ?? ed.comun) : '');
	/** El texto de la pestaña abierta (el común o el propio de la red) */
	const textoActual = $derived(ed ? (ed.pestana !== 'todas' && ed.textos[ed.pestana] != null ? /** @type {string} */ (ed.textos[ed.pestana]) : ed.comun) : '');
	/** @param {string} v */
	function ponerTexto(v) { if (!ed) return; v = v.slice(0, 2200); if (ed.pestana !== 'todas' && ed.textos[ed.pestana] != null) ed.textos[ed.pestana] = v; else ed.comun = v; }
	const partesYt = (/** @type {string} */ s) => { const i = s.indexOf('\n'); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]; };
	/** @param {string} red @param {boolean} si */
	function tildar(red, si) {
		if (!ed) return;
		ed.redes = si ? [...new Set([...ed.redes, red])].sort((a, b) => ORDEN[a] - ORDEN[b]) : ed.redes.filter((x) => x !== red);
		if (!ed.redes.includes(ed.pestana)) ed.pestana = 'todas';
	}
	const proximoLibre = $derived(libres[0] ?? null);

	/** Lo que carga un bot trae fotos del banco como referencia al Drive: al abrirla, se copian a la carpeta pública @returns {Promise<void>} */
	async function importarDelBanco() {
		const lista = ed?.medios ?? [];
		for (let i = 0; i < lista.length; i++) {
			const m = lista[i];
			if (m.ruta || !m.drive_file_id || !ed) continue;
			subiendo++;
			try {
				// los diseños subidos van completos (no la miniatura), para que los textos queden nítidos
				const r = await fetch(`/api/drive/medio/${encodeURIComponent(m.drive_file_id)}${m.origen === 'subida' ? '' : '?tam=1440'}`);
				if (!r.ok) throw new Error(String(r.status));
				const ruta = await subirBlob(await aJpeg(await r.blob(), ed.tipo), 'img', 'jpg');
				if (ed) ed.medios[i] = { ruta, tipo: 'img', origen: m.origen === 'subida' ? 'subida' : 'banco', ...(m.medio_id ? { medio_id: m.medio_id } : {}) };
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
	function moverMedio(i, d) { if (!ed) return; const j = i + d; if (j < 0 || j >= ed.medios.length) return; [ed.medios[i], ed.medios[j]] = [ed.medios[j], ed.medios[i]]; }
	/** @param {string} h */
	function hashtag(h) { if (!ed || textoActual.includes(h)) return; ponerTexto(textoActual.trimEnd() + (textoActual.trim() ? ' ' : '') + h); }

	const guardar = () => { guardando = true; return async (/** @type {any} */ { update, result }) => { guardando = false; await update({ reset: false }); if (result.type === 'failure') toast(result.data?.error ?? t('No se pudo.')); else if (result.data?.ok) { toast(result.data.ok); ed = null; await invalidateAll(); } }; };
	$effect(() => {
		if (!ed) return;
		const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { if (elegirBanco) elegirBanco = false; else ed = null; } };
		document.addEventListener('keydown', esc);
		return () => document.removeEventListener('keydown', esc);
	});
	const redPrevia = $derived(ed ? (ed.pestana !== 'todas' ? ed.pestana : ed.redes[0] ?? 'instagram') : 'instagram');
</script>

{#snippet icono(/** @type {string} */ red, /** @type {number} */ tam)}
	{#if red === 'facebook'}<svg class="pg-ico facebook" viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M15 8h-2a2 2 0 00-2 2v11M8.5 13h6" /></svg>
	{:else if red === 'youtube'}<svg class="pg-ico youtube" viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="4" /><path d="M10 9.5v5l4.5-2.5z" fill="currentColor" /></svg>
	{:else}<svg class="pg-ico instagram" viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>{/if}
{/snippet}

{#snippet redesDe(/** @type {Tarjeta} */ c)}
	<span class="pg-redes-ic" aria-label={c.filas.map((p) => nombreRed(p.red)).join(', ')}>{#each c.filas as p (p.id)}{@render icono(p.red, 17)}{/each}</span>
{/snippet}

{#snippet tarjeta(/** @type {Tarjeta} */ c)}
	{@const largo = c.texto.length > 170 || c.texto.split('\n').length > 3}
	{@const abierto = abiertos.has(c.key)}
	<article class="pg-item {c.bandeja}" class:arrastrando={arrastrada?.key === c.key} draggable={sePuedeMover(c)}
		ondragstart={(e) => { if ((/** @type {HTMLElement} */ (e.target)).closest?.('button, a, input, textarea, select, form')) { e.preventDefault(); return; } arrastrada = c; menu = null; e.dataTransfer?.setData('text/plain', c.key); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }}
		ondragend={() => { arrastrada = null; sobre = null; }}>
		<div class="pg-hora">{c.fecha ? hora(c.fecha) : '—'}</div>
		<div class="pg-cuerpo">
			<div class="pg-chips">
				{@render redesDe(c)}
				<span class="pg-tipo">{nombreTipo(c.tipo)}</span>
				{#if c.filas.some((p) => p.estado === 'publicando')}<span class="pg-estado publicando">{t('Publicando…')}</span>{/if}
				{#if c.bot}<span class="chip">🤖 {c.bot}</span>{/if}
			</div>
			<p class="pg-texto" class:abierto>{(abierto ? c.texto : c.texto.replace(/\n\s*\n/g, '\n')) || t('(sin texto)')}</p>
			{#if largo}<button type="button" class="pg-vermas" aria-expanded={abierto} onclick={() => (abierto ? abiertos.delete(c.key) : abiertos.add(c.key))}>{abierto ? t('ver menos') : t('ver más')}</button>{/if}
			{#if c.filas.length > 1 && c.filas.some((p) => (p.texto ?? '') !== c.texto)}<small class="pg-nota">{t('Con texto propio en:')} {c.filas.filter((p) => (p.texto ?? '') !== c.texto).map((p) => nombreRed(p.red)).join(', ')}</small>{/if}
			{#if c.medios.length}
				<div class="pg-thumbs">
					{#each c.medios as m, i (i)}
						<button type="button" class="pg-thumb" aria-label={t('Ver en grande: archivo {n} de {total}', { n: i + 1, total: c.medios.length })} onclick={() => verEnGrande(c.medios, i, nombreTipo(c.tipo))}>
							{#if m.tipo === 'img'}<img src={mini(m)} alt="" loading="lazy" />{:else}<span aria-hidden="true">▶</span>{/if}
							{#if c.medios.length > 1}<i aria-hidden="true">{i + 1}/{c.medios.length}</i>{/if}
						</button>
					{/each}
				</div>
			{/if}
			{#each c.filas.filter((p) => p.estado === 'error' && p.error) as p (p.id)}<p class="pg-error">{nombreRed(p.red)}: {p.error}</p>{/each}
			{#each otras(c) as p (p.id)}<small class="pg-nota">{nombreRed(p.red)}: {t(ESTADO[/** @type {keyof typeof ESTADO} */ (p.estado)] ?? p.estado)}</small>{/each}
			<div class="pg-acc">
				{#if c.bandeja === 'publicada'}
					{#each c.filas.filter((p) => p.permalink) as p (p.id)}<a class="btn ghost" href={p.permalink} target="_blank" rel="noopener">{t('Ver en {red}', { red: nombreRed(p.red) })}</a>{/each}
				{:else if c.bandeja === 'error'}
					<form method="POST" action="?/reintentar" use:enhance={simple}>{#each idsEditables(c) as id (id)}<input type="hidden" name="id" value={id} />{/each}<button class="btn">{t('Reintentar')}</button></form>
					<button type="button" class="btn ghost" onclick={() => editar(c)}>{t('Editar')}</button>
				{:else if c.bandeja === 'borrador' || c.bandeja === 'revisar'}
					<!-- borradores y «Para revisar»: el paso natural es pasarlos a la cola -->
					<button type="button" class="btn" aria-expanded={cola === c.key} onclick={() => abrirCola(c)}>{t('Pasar a la cola')}</button>
					<button type="button" class="btn ghost" onclick={() => editar(c)}>{t('Editar')}</button>
				{:else if !c.filas.some((p) => p.estado === 'publicando')}
					<form method="POST" action="?/publicarAhora" use:enhance={confirmarAhora(c)}>{#each idsEditables(c) as id (id)}<input type="hidden" name="id" value={id} />{/each}<button class="btn">{t('Publicar ahora')}</button></form>
					<button type="button" class="btn ghost" onclick={() => editar(c)}>{t('Editar')}</button>
				{/if}
				<div class="pg-mas">
					<button type="button" class="btn ghost" aria-label={t('Más acciones')} aria-haspopup="menu" aria-expanded={menu === c.key} onclick={(e) => { e.stopPropagation(); menu = menu === c.key ? null : c.key; }}>⋯</button>
					{#if menu === c.key}
						<div class="pg-menu" role="menu">
							{#if c.bandeja === 'borrador' || c.bandeja === 'revisar'}
								<form method="POST" action="?/publicarAhora" use:enhance={confirmarAhora(c)}>{#each idsEditables(c) as id (id)}<input type="hidden" name="id" value={id} />{/each}<button role="menuitem">{t('Publicar ahora')}</button></form>
							{/if}
							<form method="POST" action="?/duplicar" use:enhance={simple}>{#each c.filas as p (p.id)}<input type="hidden" name="id" value={p.id} />{/each}<button role="menuitem">{t('Duplicar')}</button></form>
							{#if c.editable && !c.filas.some((p) => p.estado === 'publicando')}
								<form method="POST" action="?/cancelar" use:enhance={() => { if (!confirm(t('¿Cancelar esta publicación? No va a salir.'))) return; return simple(); }}>{#each idsEditables(c) as id (id)}<input type="hidden" name="id" value={id} />{/each}<button role="menuitem" class="peligro">{t('Cancelar publicación')}</button></form>
							{/if}
						</div>
					{/if}
				</div>
			</div>
			{#if cola === c.key}
				<!-- pasar a la cola sin abrir el editor: fecha y hora, confirmación y listo -->
				<form class="pg-cola" method="POST" action="?/aCola" use:enhance={() => { guardandoCola = true; return async ({ result, update }) => { guardandoCola = false; if (result.type === 'success') cola = null; await update({ reset: false }); if (result.type === 'failure') toast(/** @type {any} */ (result.data)?.error ?? t('No se pudo.')); }; }}>
					{#each idsEditables(c) as id (id)}<input type="hidden" name="id" value={id} />{/each}
					<input type="hidden" name="fecha" value={colaFecha ? new Date(colaFecha).toISOString() : ''} />
					<input type="hidden" name="confirmo" value={colaOk ? 'si' : ''} />
					<label class="pg-cola-f"><span>{t('Fecha y hora')}</span><input class="field" type="datetime-local" bind:value={colaFecha} required /></label>
					<label class="pg-confirmo"><input type="checkbox" bind:checked={colaOk} />{t('Revisé el texto, los archivos y los permisos de las fotos.')}</label>
					<div class="pg-cola-b">
						<button class="btn" disabled={guardandoCola || !colaOk || !colaFecha}>{guardandoCola ? t('Guardando…') : t('Confirmar y pasar a la cola')}</button>
						<button type="button" class="btn ghost" onclick={() => (cola = null)}>{t('Cancelar')}</button>
					</div>
				</form>
			{/if}
		</div>
	</article>
{/snippet}

{#snippet evento(/** @type {Tarjeta} */ c, /** @type {boolean} */ grande)}
	<button type="button" class="pg-ev {c.bandeja}" class:grande draggable={sePuedeMover(c)}
		ondragstart={(e) => { arrastrada = c; e.dataTransfer?.setData('text/plain', c.key); }} ondragend={() => { arrastrada = null; sobre = null; }}
		onclick={() => (c.editable ? editar(c) : c.filas.find((p) => p.permalink) && window.open(c.filas.find((p) => p.permalink).permalink, '_blank', 'noopener'))}
		title={c.texto}>
		<span class="pg-ev-top"><b>{c.fecha ? hora(c.fecha) : ''}</b>{@render redesDe(c)}</span>
		{#if grande}
			{#if c.medios[0]?.tipo === 'img'}<img src={mini(c.medios[0])} alt="" loading="lazy" />{:else if c.medios[0]}<span class="pg-ev-vid" aria-hidden="true">▶</span>{/if}
			<span class="pg-ev-tx">{c.texto || nombreTipo(c.tipo)}</span>
			<span class="pg-ev-est">{t(c.bandeja === 'cola' ? 'Programada' : ESTADO[/** @type {keyof typeof ESTADO} */ (c.bandeja)] ?? '')}</span>
		{/if}
	</button>
{/snippet}

<svelte:head><title>{t('Programador')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv pg">
		<div class="pv-head pg-head">
			<h1 class="sr-only">{t('Programador de publicaciones')}</h1>
			<div class="pv-tools">
				<div class="seg" role="group" aria-label={t('Vista')}>
					<button aria-pressed={vista === 'lista'} onclick={() => { vista = 'lista'; recordar('pg-vista', 'lista'); }}>{t('Lista')}</button>
					<button aria-pressed={vista === 'calendario'} onclick={() => { vista = 'calendario'; recordar('pg-vista', 'calendario'); }}>{t('Calendario')}</button>
				</div>
				<button class="btn" onclick={() => nueva()}>＋ {t('Nueva publicación')}</button>
			</div>
		</div>

		<div class="pg-cuentas">
			{#each REDES as [k, n] (k)}
				{@const c = conexionDe(k)}
				<span class="pg-cuenta" class:ok={!!c} title={c ? t('Conectado') : t('Sin conectar')}>{@render icono(k, 18)}<span>{c ? (k === 'instagram' ? '@' + c.usuario : c.usuario) : t('{red} sin conectar', { red: n })}</span></span>
			{/each}
			<button type="button" class="pg-vermas" aria-expanded={verConexiones} onclick={() => (verConexiones = !verConexiones)}>{verConexiones ? t('Ocultar conexiones') : t('Conexiones')}</button>
		</div>

		{#if verConexiones}
			<div class="pg-conexion" class:ok={!!data.conexion}>
				{@render icono('instagram', 22)}
				{#if data.conexion}
					<div class="pg-tx"><b>Instagram · @{data.conexion.usuario}</b><small>{data.conexion.problema ?? t('Conectado. Se revisa una vez por día y te avisamos por email si se corta o está por vencer.')}</small></div>
					<form method="POST" action="?/desconectar" use:enhance={() => { if (!confirm(t('¿Desconectar Instagram? Lo programado no va a salir hasta que lo vuelvas a conectar.'))) return; return simple(); }}><input type="hidden" name="red" value="instagram" /><button class="btn ghost">{t('Desconectar')}</button></form>
				{:else}
					<div class="pg-tx"><b>{t('Instagram sin conectar')}</b><small>{data.appLista ? t('Conecta la cuenta de la red para que las publicaciones salgan solas. Puedes ir armándolas igual.') : t('Falta cargar en Cloudflare la clave secreta de la app de Meta. Mientras tanto puedes ir armando publicaciones.')}</small></div>
					{#if data.appLista}<a class="btn" href="/medios/programador/conectar" data-sveltekit-reload>{t('Conectar Instagram')}</a>{/if}
				{/if}
			</div>
			<div class="pg-conexion" class:ok={!!data.conexionFb}>
				{@render icono('facebook', 22)}
				{#if data.conexionFb}
					<div class="pg-tx"><b>Facebook · {data.conexionFb.usuario}</b><small>{t('Página conectada. Sigue funcionando mientras la cuenta que la conectó la administre.')}</small></div>
					<form method="POST" action="?/desconectar" use:enhance={() => { if (!confirm(t('¿Desconectar la página de Facebook? Lo programado para la página no va a salir hasta que la vuelvas a conectar.'))) return; return simple(); }}><input type="hidden" name="red" value="facebook" /><button class="btn ghost">{t('Desconectar')}</button></form>
				{:else}
					<div class="pg-tx"><b>{t('Página de Facebook sin conectar')}</b><small>{t('Se conecta con una cuenta de Facebook que administre la página «Acts29 Latinoamérica» y tenga un rol en la app de Meta.')}</small></div>
					{#if data.appLista}<a class="btn" href="/medios/programador/conectar?red=facebook" data-sveltekit-reload>{t('Conectar Facebook')}</a>{/if}
				{/if}
			</div>
			<div class="pg-conexion" class:ok={!!data.conexionYt}>
				{@render icono('youtube', 22)}
				{#if data.conexionYt}
					<div class="pg-tx"><b>YouTube · {data.conexionYt.usuario}</b><small>{t('Canal conectado. Hasta que Google apruebe la auditoría, los videos suben como privados.')} {t('También puedes quitar el acceso desde')} <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener">{t('tu cuenta de Google')}</a>.</small></div>
					<form method="POST" action="?/desconectar" use:enhance={() => { if (!confirm(t('¿Desconectar YouTube? Los videos programados para el canal no van a salir hasta que lo vuelvas a conectar.'))) return; return simple(); }}><input type="hidden" name="red" value="youtube" /><button class="btn ghost">{t('Desconectar')}</button></form>
				{:else}
					<div class="pg-tx"><b>{t('Canal de YouTube sin conectar')}</b><small>{#if data.googleListo}{t('Se conecta con la cuenta de Google que administra el canal «Acts 29 Latinoamerica».')} {t('Usa los Servicios de API de YouTube: al conectar aceptas las')} <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">{t('Condiciones de YouTube')}</a> {t('y se aplica la')} <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">{t('Política de Privacidad de Google')}</a>.{:else}{t('Falta crear el cliente de Google para YouTube y cargarlo en Cloudflare.')}{/if}</small></div>
					{#if data.googleListo}<a class="btn" href="/medios/programador/conectar?red=youtube" data-sveltekit-reload>{t('Conectar YouTube')}</a>{/if}
				{/if}
			</div>
		{/if}
		{#if data.aviso && data.aviso !== 'conectado' && data.aviso !== 'conectado-fb' && data.aviso !== 'conectado-yt' && data.aviso in AVISOS}<p class="pg-aviso" role="alert">{t(AVISOS[/** @type {keyof typeof AVISOS} */ (data.aviso)])}{#if data.detalle}<br /><small>{t('Detalle de Meta:')} {data.detalle}</small>{/if}</p>{/if}

		<div class="pg-filtro" role="group" aria-label={t('Filtrar por red')}>
			<button type="button" class="pg-f" aria-pressed={!filtroRed} onclick={() => (filtroRed = '')}>{t('Todas las redes')}</button>
			{#each REDES as [k, n] (k)}<button type="button" class="pg-f" aria-pressed={filtroRed === k} aria-label={n} title={n} onclick={() => (filtroRed = filtroRed === k ? '' : k)}>{@render icono(k, 18)}</button>{/each}
		</div>

		{#if vista === 'lista'}
			<div class="tabs pg-tabs" role="tablist">
				{#each pestanas as [k, n] (k)}<button role="tab" aria-selected={pestana === k} class:err={k === 'error'} onclick={() => (pestana = k)}>{t(n)} <span>{cuenta[k]}</span></button>{/each}
			</div>
			{#if arrastrada}
				<!-- mientras se arrastra: los próximos 14 días para soltarla, como en una app de tareas -->
				<div class="pg-franja" role="group" aria-label={t('Soltar en otro día')}>
					<span class="pg-franja-t">{t('Soltar en…')}</span>
					{#each proximos as d (d.getTime())}
						{@const k = d.toDateString()}
						{@const et = etiquetaDia(d)}
						<div class="pg-franja-d" class:sobre={sobre === k} class:actual={!!arrastrada.fecha && mismoDia(new Date(arrastrada.fecha), d)} role="listitem"
							ondragover={(e) => { e.preventDefault(); sobre = k; }} ondragleave={() => { if (sobre === k) sobre = null; }} ondrop={(e) => { e.preventDefault(); soltar(d); }}>
							<small>{et.pre || new Intl.DateTimeFormat(loc(), { weekday: 'short' }).format(d)}</small><b>{d.getDate()}</b>
						</div>
					{/each}
				</div>
			{/if}
			{#each dias as g (g.fecha?.getTime() ?? 'sin')}
				{@const et = g.fecha ? etiquetaDia(g.fecha) : null}
				{@const kd = g.fecha?.toDateString() ?? 'sin'}
				<h2 class="pg-dia-t" class:sobre={!!g.fecha && sobre === kd}
					ondragover={(e) => { if (arrastrada && g.fecha && g.fecha >= hoy0()) { e.preventDefault(); sobre = kd; } }} ondragleave={() => { if (sobre === kd) sobre = null; }}
					ondrop={(e) => { e.preventDefault(); if (g.fecha) soltar(g.fecha); }}>{#if et}{#if et.pre}<b>{et.pre}</b> <span>{et.larga}</span>{:else}<b class="cap">{et.larga}</b>{/if}{:else}<b>{t('Sin fecha')}</b>{/if}</h2>
				<div class="pg-lista">
					{#each g.filas as f (f.tipo === 'pub' ? f.c.key : 'libre' + f.t)}
						{#if f.tipo === 'pub'}{@render tarjeta(f.c)}
						{:else}<button type="button" class="pg-libre" onclick={() => nueva(f.d, true)}><span class="pg-hora">{hora(f.d)}</span><span>＋ {t('Lugar libre: programar a esta hora')}</span></button>{/if}
					{/each}
				</div>
			{:else}
				<div class="ac-empty">{pestana === 'cola' ? t('No hay nada en la cola. Arma una publicación con «Nueva publicación».') : pestana === 'revisar' ? t('No hay nada para revisar.') : pestana === 'borrador' ? t('No hay borradores.') : t('Todavía no hay publicaciones publicadas.')}</div>
			{/each}
		{:else}
			<div class="pg-cal-head">
				<div class="pg-cal-nav">
					<button class="btn ghost" aria-label={escala === 'mes' ? t('Mes anterior') : t('Semana anterior')} onclick={() => mover(-1)}>‹</button>
					<b>{titulo}</b>
					<button class="btn ghost" aria-label={escala === 'mes' ? t('Mes siguiente') : t('Semana siguiente')} onclick={() => mover(1)}>›</button>
					<button class="btn ghost" onclick={() => (ancla = hoy0())}>{t('Hoy')}</button>
				</div>
				<div class="seg" role="group" aria-label={t('Escala')}>
					<button aria-pressed={escala === 'semana'} onclick={() => { escala = 'semana'; recordar('pg-escala', 'semana'); }}>{t('Semana')}</button>
					<button aria-pressed={escala === 'mes'} onclick={() => { escala = 'mes'; recordar('pg-escala', 'mes'); }}>{t('Mes')}</button>
				</div>
			</div>
			<p class="pg-nota pg-arrastre">{t('Arrastra una publicación a otro día para cambiarle la fecha (mantiene la hora).')}</p>
			<div class="pg-cal" class:semana={escala === 'semana'}>
				{#if escala === 'mes'}{#each diasSemana as d (d)}<div class="pg-dsem">{d}</div>{/each}{/if}
				{#each celdas as d, i (i)}
					{#if d}
						{@const k = d.toDateString()}
						<div class="pg-dia" class:hoy={mismoDia(d, new Date())} class:pasado={d < hoy0()} class:sobre={sobre === k} role="group" aria-label={new Intl.DateTimeFormat(loc(), { weekday: 'long', day: 'numeric', month: 'long' }).format(d)}
							ondragover={(e) => { if (arrastrada && d >= hoy0()) { e.preventDefault(); sobre = k; } }} ondragleave={() => { if (sobre === k) sobre = null; }} ondrop={(e) => { e.preventDefault(); soltar(d); }}>
							<div class="pg-dia-h">
								{#if escala === 'semana'}<span class="pg-dia-sem">{new Intl.DateTimeFormat(loc(), { weekday: 'short' }).format(d)}</span>{/if}
								<button type="button" class="pg-n" onclick={() => nueva(d)} aria-label={t('Nueva publicación el {d}', { d: d.getDate() })}>{d.getDate()}</button>
							</div>
							{#each delDia(d) as c (c.key)}{@render evento(c, escala === 'semana')}{/each}
							{#if escala === 'semana' && d >= hoy0()}<button type="button" class="pg-mas-dia" onclick={() => nueva(d)} aria-label={t('Nueva publicación el {d}', { d: d.getDate() })}>＋</button>{/if}
						</div>
					{:else}<div class="pg-dia vacio"></div>{/if}
				{/each}
			</div>
		{/if}
		<!-- cambio de fecha al soltar una publicación en otro día (lista o calendario) -->
		<form method="POST" action="?/reprogramar" bind:this={formRepro} use:enhance={simple} hidden>{#each repro.ids as id (id)}<input type="hidden" name="id" value={id} />{/each}<input type="hidden" name="fecha" value={repro.fecha} /></form>
	</div>
</section>

{#if ed}
	<div class="pg-fondo" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) ed = null; }}>
		<div class="pg-editor" role="dialog" aria-modal="true" aria-labelledby="pg-ed-t">
			<div class="pg-ed-head"><h2 id="pg-ed-t">{ed.ids.length ? t('Editar publicación') : t('Programar publicación')}</h2><button type="button" class="pg-x" aria-label={t('Cerrar')} onclick={() => (ed = null)}>✕</button></div>
			<div class="pg-ed-grid">
				<fieldset class="pg-cuentas-ed"><legend>{t('Publicar en')}</legend>
					{#each REDES as [k, n] (k)}
						{@const fija = ed.fijas.find((x) => x.red === k)}
						{@const sinYt = k === 'youtube' && ed.tipo !== 'reel'}
						{@const con = conexionDe(k)}
						<label class="pg-acct" class:sel={ed.redes.includes(k) || !!fija} class:pg-off={sinYt || !!fija}>
							<input type="checkbox" disabled={sinYt || !!fija} checked={ed.redes.includes(k) || !!fija} onchange={(e) => tildar(k, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
							{@render icono(k, 20)}
							<span><b>{n}</b><small>{fija ? t(ESTADO[/** @type {keyof typeof ESTADO} */ (fija.estado)] ?? fija.estado) : sinYt ? t('Solo videos (tipo «Reel»)') : con ? (k === 'instagram' ? '@' + con.usuario : con.usuario) : t('Sin conectar')}</small></span>
						</label>
					{/each}
				</fieldset>

				<div class="pg-ed-form">
					<fieldset class="pg-tipos"><legend>{t('Tipo')}</legend>
						{#each TIPOS as [k, n, d] (k)}<label class:sel={ed.tipo === k}><input type="radio" name="tipo-ui" value={k} checked={ed.tipo === k} disabled={ed.medios.length > 0 && ((k === 'reel' && ed.medios.some((m) => m.tipo === 'img')) || (k === 'post' && ed.medios.some((m) => m.tipo === 'video')))} onchange={() => { if (ed) { ed.tipo = k; if (k !== 'carrusel') ed.medios = ed.medios.slice(0, 1); if (k !== 'reel') tildar('youtube', false); } }} /><b>{t(n)}</b><small>{t(d)}</small></label>{/each}
					</fieldset>

					<div class="pg-lbl">{t('Fotos y videos')} <small>{ed.medios.length}/{maximo}</small></div>
					<div class="pg-medios">
						{#each ed.medios as m, i (`${i}:${m.ruta ?? m.drive_file_id}`)}
							<div class="pg-medio">
								<button type="button" class="pg-medio-ver" aria-label={t('Ver en grande: archivo {n} de {total}', { n: i + 1, total: ed.medios.length })} onclick={() => ed && verEnGrande(ed.medios, i, nombreTipo(ed.tipo))}>
									{#if m.tipo === 'img'}<img src={mini(m)} alt="" />{:else}<video src={mini(m)} muted playsinline preload="metadata"></video>{/if}
								</button>
								<div class="pg-medio-acc">
									{#if ed.medios.length > 1}<button type="button" aria-label={t('Mover antes')} onclick={() => moverMedio(i, -1)}>‹</button><button type="button" aria-label={t('Mover después')} onclick={() => moverMedio(i, 1)}>›</button>{/if}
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

					<div class="pg-lbl">{t('Texto')} <small class:pg-limite={textoActual.length > 2100}>{textoActual.length}/2200</small></div>
					{#if ed.redes.length > 1}
						<div class="pg-txtabs" role="tablist" aria-label={t('Texto por red')}>
							<button type="button" role="tab" aria-selected={ed.pestana === 'todas'} onclick={() => ed && (ed.pestana = 'todas')}>{t('Para todas')}</button>
							{#each ed.redes as r (r)}<button type="button" role="tab" aria-selected={ed.pestana === r} onclick={() => ed && (ed.pestana = r)}>{@render icono(r, 16)}{nombreRed(r)}{#if ed.textos[r] != null}<i class="pg-propio" title={t('Texto propio')}></i>{/if}</button>{/each}
						</div>
					{/if}
					{#if ed.pestana !== 'todas' && ed.textos[ed.pestana] == null}
						<div class="pg-usa-comun">
							<p>{t('{red} usa el texto para todas.', { red: nombreRed(ed.pestana) })}</p>
							<p class="pg-previo">{ed.comun || t('(sin texto)')}</p>
							<button type="button" class="btn ghost" onclick={async () => { if (!ed) return; ed.textos[ed.pestana] = ed.comun; await tick(); document.getElementById(ed?.pestana === 'youtube' ? 'pg-yt-t' : 'pg-texto')?.focus(); }}>{t('Personalizar para {red}', { red: nombreRed(ed.pestana) })}</button>
						</div>
					{:else if ed.pestana === 'youtube'}
						{@const [tit, desc] = partesYt(textoActual)}
						<label class="pg-lbl" for="pg-yt-t">{t('Título del video')} <small>{tit.length}/100</small></label>
						<input id="pg-yt-t" class="field" maxlength="100" value={tit} oninput={(e) => ponerTexto(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\n/g, ' ') + '\n' + desc)} />
						<label class="pg-lbl" for="pg-texto">{t('Descripción')}</label>
						<textarea id="pg-texto" class="field" rows="6" maxlength="2100" value={desc} oninput={(e) => ponerTexto(tit + '\n' + /** @type {HTMLTextAreaElement} */ (e.currentTarget).value)}></textarea>
					{:else}
						<textarea id="pg-texto" class="field" rows="7" maxlength="2200" aria-label={t('Texto')} value={textoActual} oninput={(e) => ponerTexto(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} placeholder={ed.tipo === 'historia' ? t('Las historias no llevan texto en Instagram; esto queda solo como nota.') : t('Escribe el texto de la publicación…')}></textarea>
					{/if}
					{#if ed.pestana === 'todas' && ed.redes.includes('youtube') && ed.textos.youtube == null}<small class="pg-nota">{t('En YouTube, la primera línea es el título del video.')}</small>{/if}
					{#if ed.pestana !== 'todas' && ed.textos[ed.pestana] != null}<button type="button" class="pg-vermas" onclick={() => { if (ed) { ed.textos[ed.pestana] = null; } }}>{t('Volver al texto para todas')}</button>{/if}
					{#if !(ed.pestana !== 'todas' && ed.textos[ed.pestana] == null)}<div class="pg-hashtags">{#each HASHTAGS as h (h)}<button type="button" class="chip" onclick={() => hashtag(h)}>{h}</button>{/each}</div>{/if}

					<label class="pg-lbl" for="pg-fecha">{t('Fecha y hora')}</label>
					<input id="pg-fecha" class="field" type="datetime-local" bind:value={ed.fecha} />
					<small class="pg-nota">{t('En tu hora local. Sale en los 5 minutos siguientes.')}
						{#if proximoLibre}<button type="button" class="pg-vermas" onclick={() => { if (ed && proximoLibre) ed.fecha = aLocal(proximoLibre.toISOString()); }}>{t('Próximo lugar libre: {d}', { d: new Intl.DateTimeFormat(loc(), { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(proximoLibre) })}</button>{/if}</small>

					<form method="POST" action="?/guardar" use:enhance={guardar} class="pg-guardar">
						{#each ed.ids as id (id)}<input type="hidden" name="id" value={id} />{/each}
						{#each ed.redes as r (r)}<input type="hidden" name="redes" value={r} />{/each}
						<input type="hidden" name="textos" value={JSON.stringify(Object.fromEntries(ed.redes.map((r) => [r, textoDe(r)])))} />
						<input type="hidden" name="tipo" value={ed.tipo} />
						<input type="hidden" name="medios" value={JSON.stringify(ed.medios)} />
						<input type="hidden" name="fecha" value={ed.fecha ? new Date(ed.fecha).toISOString() : ''} />
						<input type="hidden" name="confirmo" value={ed.confirmo ? 'si' : ''} />
						<label class="pg-confirmo"><input type="checkbox" bind:checked={ed.confirmo} />{t('Revisé el texto, los archivos y los permisos de las fotos.')}</label>
						<div class="pg-fila">
							<button class="btn" name="accion" value="programar" disabled={guardando || !!subiendo || !ed.confirmo || !ed.redes.length}>{ed.redes.length > 1 ? t('Programar en {n} redes', { n: ed.redes.length }) : t('Programar')}</button>
							<button class="btn ghost" name="accion" value="borrador" disabled={guardando || !!subiendo || !ed.redes.length}>{t('Guardar borrador')}</button>
						</div>
					</form>
				</div>

				<div class="pg-previa" aria-label={t('Vista previa')}>
					<div class="pg-lbl">{t('Vista previa')} · {nombreRed(redPrevia)}</div>
					<div class="pg-tel" class:vertical={ed.tipo === 'reel' || ed.tipo === 'historia'}>
						<div class="pg-tel-head"><img src="/marca/Circle-Barley.png" alt="" /><b>{conexionDe(redPrevia)?.usuario ?? 'acts29.latinoamerica'}</b></div>
						<div class="pg-tel-media">
							{#if ed.medios[0]?.tipo === 'img'}<img src={mini(ed.medios[0])} alt="" />{:else if ed.medios[0]}<video src={mini(ed.medios[0])} muted playsinline loop autoplay></video>{:else}<span>{t('Sin archivos')}</span>{/if}
							{#if ed.medios.length > 1}<i class="pg-tel-n">1/{ed.medios.length}</i>{/if}
						</div>
						{#if redPrevia === 'youtube'}
							{@const [tit, desc] = partesYt(textoDe('youtube'))}
							<p class="pg-tel-tx"><b>{tit || 'Acts 29 América Latina'}</b>{#if desc}<br />{desc}{/if}</p>
						{:else if ed.tipo !== 'historia'}<p class="pg-tel-tx"><b>{conexionDe(redPrevia)?.usuario ?? 'acts29.latinoamerica'}</b> {textoDe(redPrevia)}</p>{/if}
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

{#if visor}<Visor lista={visor.lista} inicio={visor.inicio} titulo={visor.titulo} onCerrar={() => (visor = null)} />{/if}

<style>
	.pg { max-width: 1100px; padding-bottom: 80px; }
	.pg-volver { color: inherit; text-decoration: none; }
	.pg-volver::before { content: '‹ '; }
	.pg-ico { flex: none; }
	.pg-ico.instagram { color: #f2a5c4; }
	.pg-ico.facebook { color: #9cc8ff; }
	.pg-ico.youtube { color: #ff9b8f; }

	/* cuentas conectadas, en una línea */
	.pg-cuentas { display: flex; gap: 8px 14px; flex-wrap: wrap; align-items: center; margin: 2px 0 14px; font-size: 13px; }
	.pg-cuenta { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
	.pg-cuenta::after { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--danger); }
	.pg-cuenta.ok { color: var(--ink); }
	.pg-cuenta.ok::after { background: var(--ok); }
	.pg-vermas { background: none; border: 0; padding: 0; color: var(--gold-2); text-decoration: underline; font: inherit; font-size: 12.5px; cursor: pointer; min-height: 32px; justify-self: start; text-align: left; }
	.pg-conexion { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; border: 1px solid var(--line); border-radius: 14px; padding: 12px 16px; margin: 0 0 10px; background: rgba(240, 122, 107, .06); color: var(--ink); }
	.pg-conexion.ok { background: rgba(120, 200, 140, .07); }
	.pg-aviso { border: 1px solid rgba(240, 122, 107, .4); background: rgba(240, 122, 107, .08); border-radius: 12px; padding: 10px 14px; font-size: 14px; margin: 0 0 16px; overflow-wrap: anywhere; }
	.pg-aviso small { color: var(--muted); font-size: 12.5px; }
	.pg-tx { flex: 1 1 260px; display: grid; gap: 2px; font-size: 14px; }
	.pg-tx small { color: var(--muted); font-size: 12.5px; }

	/* filtro por red y pestañas */
	.pg-filtro { display: flex; gap: 6px; align-items: center; margin: 6px 0 10px; flex-wrap: wrap; }
	.pg-f { min-height: 36px; min-width: 40px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line); background: none; color: var(--muted); font: inherit; font-size: 12.5px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
	.pg-f[aria-pressed='true'] { border-color: var(--gold); background: rgba(189, 149, 85, .16); color: var(--ink); }
	.pg-tabs { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
	.pg-tabs button { white-space: nowrap; }
	.pg-tabs button span { margin-left: 4px; opacity: .75; }
	.pg-tabs button.err { color: var(--danger); border-color: rgba(240, 122, 107, .45); }
	.pg-tabs button.err[aria-selected='true'] { background: var(--danger); color: var(--deep); }

	/* lista por día */
	.pg-dia-t { font-size: 15px; font-weight: 600; margin: 20px 0 8px; display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
	.pg-dia-t span { color: var(--muted); font-weight: 500; font-size: 13.5px; }
	.pg-dia-t .cap::first-letter, .pg-dia-t span::first-letter { text-transform: uppercase; }
	.pg-lista { display: grid; gap: 8px; }
	.pg-item { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 10px; border: 1px solid var(--line); border-radius: 14px; padding: 12px; background: rgba(0, 26, 41, .35); }
	.pg-item.revisar { border-color: rgba(156, 200, 255, .35); }
	.pg-item.error { border-color: rgba(240, 122, 107, .45); }
	.pg-hora { font-weight: 700; font-size: 14px; color: var(--gold-2); padding-top: 2px; font-variant-numeric: tabular-nums; }
	.pg-cuerpo { min-width: 0; display: grid; gap: 6px; }
	.pg-chips { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
	.pg-redes-ic { display: inline-flex; gap: 5px; align-items: center; }
	.pg-tipo { font-size: 12px; color: var(--muted); font-weight: 600; }
	.pg-estado { font-size: 11.5px; font-weight: 800; border-radius: 999px; padding: 2px 8px; border: 1px solid currentColor; color: var(--gold-2); }
	.pg-texto { font-size: 14px; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
	.pg-texto.abierto { display: block; }
	/* Miniaturas grandes (4:5, como en Instagram), todas a la vista; se desliza de costado si son muchas */
	.pg-thumbs { display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x proximity; padding-bottom: 4px; scrollbar-width: thin; }
	.pg-thumb { position: relative; flex: 0 0 auto; width: 132px; aspect-ratio: 4 / 5; border-radius: 12px; overflow: hidden; background: var(--navy-3); display: grid; place-items: center; color: var(--muted); border: 1px solid var(--line); padding: 0; cursor: zoom-in; scroll-snap-align: start; font-size: 22px; }
	.pg-thumb:hover { border-color: var(--gold); }
	.pg-thumb:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
	.pg-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
	.pg-thumb i { position: absolute; right: 6px; top: 6px; padding: 2px 7px; border-radius: 999px; background: rgba(0, 10, 18, .7); color: #fff; font-style: normal; font-weight: 700; font-size: 11px; }
	@media (max-width: 600px) { .pg-thumb { width: 38vw; max-width: 150px; } }
	.pg-medio-ver { display: block; width: 100%; height: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; }
	.pg-error { font-size: 12.5px; color: var(--danger); overflow-wrap: anywhere; }
	.pg-acc { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 2px; }
	.pg-acc .btn { min-height: 38px; padding: 8px 14px; font-size: 13px; }
	.pg-mas { position: relative; }
	.pg-menu { position: absolute; right: 0; bottom: calc(100% + 6px); z-index: 20; min-width: 200px; background: var(--navy-2); border: 1px solid var(--line-2); border-radius: 12px; padding: 6px; display: grid; box-shadow: 0 10px 30px rgba(0, 0, 0, .4); }
	.pg-menu button { width: 100%; text-align: left; background: none; border: 0; color: var(--ink); font: inherit; font-size: 14px; padding: 10px 12px; border-radius: 8px; cursor: pointer; min-height: 42px; }
	.pg-menu button:hover, .pg-menu button:focus-visible { background: rgba(240, 240, 232, .08); }
	.pg-menu button.peligro { color: var(--danger); }
	.pg-libre { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 10px; align-items: center; text-align: left; border: 1px dashed var(--line-2); border-radius: 14px; padding: 10px 12px; background: none; color: var(--muted); font: inherit; font-size: 13.5px; cursor: pointer; min-height: 46px; }
	.pg-libre .pg-hora { color: var(--muted); padding: 0; }
	.pg-libre:hover { color: var(--ink); border-color: var(--gold); }

	/* calendario */
	.pg-cal-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
	.pg-cal-nav { display: flex; align-items: center; gap: 8px; }
	.pg-cal-nav b { min-width: 150px; text-align: center; }
	.pg-cal-nav b::first-letter { text-transform: uppercase; }
	.pg-arrastre { margin-bottom: 8px; }
	.pg-cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
	.pg-dsem { font-size: 11.5px; font-weight: 700; color: var(--muted); text-transform: uppercase; text-align: center; padding: 4px 0; }
	.pg-dia { min-height: 92px; border: 1px solid var(--line); border-radius: 10px; padding: 4px; display: flex; flex-direction: column; gap: 3px; background: rgba(0, 26, 41, .3); min-width: 0; transition: border-color .15s, background .15s; }
	.pg-dia.vacio { border: 0; background: none; }
	.pg-dia.hoy { border-color: var(--gold); }
	.pg-dia.pasado { opacity: .7; }
	.pg-dia.sobre { border-color: var(--gold-2); background: rgba(189, 149, 85, .14); }
	.pg-dia-h { display: flex; align-items: center; gap: 4px; }
	.pg-dia-sem { font-size: 11.5px; font-weight: 700; color: var(--muted); text-transform: uppercase; padding-left: 4px; }
	.pg-n { font-size: 12px; font-weight: 700; color: var(--muted); background: none; border: 0; min-width: 28px; min-height: 28px; border-radius: 8px; cursor: pointer; }
	.pg-n:hover { background: rgba(240, 240, 232, .08); color: var(--ink); }
	.pg-ev { font: inherit; font-size: 11.5px; text-align: left; border-radius: 6px; padding: 3px 5px; background: rgba(189, 149, 85, .18); color: var(--ink); border: 0; cursor: pointer; overflow: hidden; display: grid; gap: 3px; min-width: 0; }
	.pg-ev[draggable='true'] { cursor: grab; }
	.pg-ev-top { display: flex; gap: 4px; align-items: center; white-space: nowrap; }
	.pg-ev-top :global(svg) { width: 13px; height: 13px; }
	.pg-ev.publicada { background: rgba(120, 200, 140, .18); }
	.pg-ev.error { background: rgba(240, 122, 107, .25); }
	.pg-ev.borrador, .pg-ev.revisar { background: rgba(240, 240, 232, .08); color: var(--muted); }
	.pg-ev.grande { padding: 6px; border-radius: 8px; }
	.pg-ev.grande img, .pg-ev-vid { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 6px; background: var(--navy-3); }
	.pg-ev-vid { display: grid; place-items: center; color: var(--muted); font-size: 18px; }
	.pg-ev-tx { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; line-height: 1.35; }
	.pg-ev-est { font-size: 11.5px; color: var(--muted); }
	.pg-mas-dia { margin-top: auto; min-height: 34px; border: 1px dashed var(--line); border-radius: 8px; background: none; color: var(--muted); cursor: pointer; font-size: 16px; }
	.pg-mas-dia:hover { color: var(--ink); border-color: var(--gold); }
	.pg-cal.semana .pg-dia { min-height: 260px; }

	/* editor */
	.pg-fondo { position: fixed; inset: 0; z-index: 60; background: rgba(0, 10, 18, .7); display: grid; place-items: center; padding: 12px; }
	.pg-fondo.arriba { z-index: 70; }
	.pg-editor { width: min(1080px, 100%); max-height: calc(100dvh - 24px); overflow-y: auto; background: var(--navy-2, #00263B); border: 1px solid var(--line-2); border-radius: 18px; padding: 16px; }
	.pg-ed-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
	.pg-ed-head h2 { font-size: 17px; }
	.pg-x { width: 40px; height: 40px; border-radius: 10px; background: none; border: 1px solid var(--line); color: var(--ink); cursor: pointer; }
	.pg-ed-grid { display: grid; gap: 18px; }
	.pg-ed-form { display: grid; gap: 10px; min-width: 0; align-content: start; }
	.pg-cuentas-ed { border: 0; padding: 0; margin: 0; display: grid; gap: 6px; align-content: start; min-width: 0; }
	.pg-cuentas-ed legend { font-size: 12px; color: var(--muted); margin-bottom: 6px; }
	.pg-acct { display: flex; gap: 10px; align-items: center; border: 1px solid var(--line); border-radius: 12px; padding: 8px 10px; cursor: pointer; min-height: 48px; }
	.pg-acct.sel { border-color: var(--gold); background: rgba(189, 149, 85, .1); }
	.pg-acct.pg-off { cursor: not-allowed; }
	.pg-acct.pg-off:not(.sel) { opacity: .5; }
	.pg-acct input { accent-color: var(--gold); width: 18px; height: 18px; flex: none; }
	.pg-acct span { display: grid; min-width: 0; }
	.pg-acct b { font-size: 14px; }
	.pg-acct small { font-size: 11.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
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
	.pg-txtabs { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
	.pg-txtabs button { display: inline-flex; gap: 6px; align-items: center; white-space: nowrap; min-height: 38px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line); background: none; color: var(--muted); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; }
	.pg-txtabs button[aria-selected='true'] { background: var(--ink); color: var(--navy); border-color: var(--ink); }
	.pg-txtabs button[aria-selected='true'] :global(.pg-ico) { color: var(--navy); }
	.pg-propio { width: 7px; height: 7px; border-radius: 50%; background: var(--gold); }
	.pg-usa-comun { border: 1px dashed var(--line-2); border-radius: 12px; padding: 12px; display: grid; gap: 8px; font-size: 13.5px; }
	.pg-previo { color: var(--muted); font-size: 13px; white-space: pre-line; max-height: 110px; overflow: hidden; overflow-wrap: anywhere; }
	.pg-usa-comun .btn { justify-self: start; }
	.pg-medios { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; }
	.pg-medio { position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden; background: var(--navy-3); }
	.pg-medio img, .pg-medio video { width: 100%; height: 100%; object-fit: cover; }
	.pg-medio.cargando { display: grid; place-items: center; font-size: 12px; color: var(--muted); }
	.pg-medio-acc { position: absolute; inset: auto 4px 4px 4px; display: flex; gap: 4px; justify-content: flex-end; }
	.pg-medio-acc button { width: 30px; height: 30px; border-radius: 8px; border: 0; background: rgba(0, 0, 0, .65); color: #fff; cursor: pointer; }
	.pg-fila { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
	.pg-fila label.btn { cursor: pointer; display: inline-flex; align-items: center; }
	.pg-nota { font-size: 11.5px; color: var(--dim, var(--muted)); line-height: 1.5; }
	.pg-nota .pg-vermas { font-size: 11.5px; min-height: 28px; margin-left: 4px; }
	.pg-ed-form textarea, .pg-ed-form input.field { width: 100%; font-size: 16px; }
	.pg-hashtags { display: flex; gap: 6px; flex-wrap: wrap; }
	.pg-hashtags .chip { cursor: pointer; }
	.pg-guardar { display: grid; gap: 10px; margin-top: 6px; border-top: 1px solid var(--line); padding-top: 12px; }
	/* arrastrar en la lista: la tarjeta se puede tomar y soltar en otro día */
	.pg-item[draggable='true'] { cursor: grab; }
	.pg-item.arrastrando { opacity: .45; }
	.pg-dia-t.sobre { color: var(--gold-2); text-decoration: underline; text-decoration-color: var(--gold); text-underline-offset: 6px; }
	.pg-franja { position: fixed; z-index: 90; left: 50%; top: calc(var(--hh, 64px) + 10px); translate: -50% 0; display: flex; align-items: stretch; gap: 6px; max-width: calc(100vw - 24px); overflow-x: auto;
		padding: 8px; border-radius: 16px; background: rgba(10, 44, 65, .97); border: 1px solid var(--line-2); box-shadow: 0 18px 44px rgba(0, 0, 0, .5); animation: rise .2s var(--ease) both; }
	.pg-franja-t { align-self: center; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); padding: 0 6px; white-space: nowrap; }
	.pg-franja-d { flex: none; width: 54px; padding: 6px 0; border-radius: 12px; border: 1px dashed var(--line-2); display: flex; flex-direction: column; align-items: center; gap: 2px; transition: background .15s, border-color .15s; }
	.pg-franja-d small { font-size: 10.5px; color: var(--muted); text-transform: capitalize; white-space: nowrap; }
	.pg-franja-d b { font-family: 'Bebas Neue'; font-size: 22px; line-height: 1; font-weight: 400; }
	.pg-franja-d.actual { opacity: .4; }
	.pg-franja-d.sobre { background: var(--gold); border-color: var(--gold); }
	.pg-franja-d.sobre small, .pg-franja-d.sobre b { color: var(--deep); }
	.pg-confirmo { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; cursor: pointer; }
	.pg-cola { margin-top: 12px; padding: 14px; border-radius: 14px; border: 1px solid var(--line-2); background: rgba(189, 149, 85, .07); display: flex; flex-direction: column; gap: 12px; animation: rise .25s var(--ease) both; }
	.pg-cola-f { display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
	.pg-cola-f .field { min-width: 0; max-width: 280px; text-transform: none; letter-spacing: 0; font-weight: 400; }
	.pg-cola-b { display: flex; gap: 8px; flex-wrap: wrap; }
	.pg-confirmo input { margin-top: 3px; accent-color: var(--gold); width: 18px; height: 18px; flex: none; }
	.pg-previa { min-width: 0; }
	.pg-tel { margin-top: 6px; width: min(300px, 100%); border-radius: 18px; overflow: hidden; background: #fff; color: #111; border: 1px solid var(--line-2); }
	.pg-tel-head { display: flex; align-items: center; gap: 8px; padding: 8px 10px; font-size: 13px; }
	.pg-tel-head img { width: 28px; height: 28px; border-radius: 50%; background: #00263B; }
	.pg-tel-media { position: relative; aspect-ratio: 4 / 5; background: #eee; display: grid; place-items: center; color: #888; font-size: 13px; }
	.pg-tel.vertical .pg-tel-media { aspect-ratio: 9 / 16; }
	.pg-tel-media img, .pg-tel-media video { width: 100%; height: 100%; object-fit: cover; }
	.pg-tel-n { position: absolute; top: 8px; right: 8px; font-style: normal; font-size: 11.5px; background: rgba(0, 0, 0, .6); color: #fff; border-radius: 10px; padding: 2px 7px; }
	.pg-tel-tx { padding: 8px 10px 12px; font-size: 13px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 180px; overflow-y: auto; }
	.pg-banco { max-width: 760px; }
	.pg-banco-filtro { width: 100%; margin-bottom: 10px; }
	.pg-banco-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 6px; }
	.pg-bf { aspect-ratio: 1; border-radius: 10px; overflow: hidden; border: 0; padding: 0; cursor: pointer; background: var(--navy-3); }
	.pg-bf img { width: 100%; height: 100%; object-fit: cover; }
	.pg-bf:disabled { opacity: .35; cursor: default; }

	@media (min-width: 900px) {
		.pg-ed-grid { grid-template-columns: 200px minmax(0, 1fr) 300px; }
		.pg-tipos { grid-template-columns: repeat(4, minmax(0, 1fr)); }
	}
	@media (min-width: 600px) and (max-width: 899px) {
		.pg-ed-grid { grid-template-columns: 180px minmax(0, 1fr); }
		.pg-previa { grid-column: 1 / -1; }
	}
	@media (max-width: 599px) {
		.pg-cuentas-ed { grid-template-columns: repeat(3, minmax(0, 1fr)); }
		.pg-cuentas-ed legend { grid-column: 1 / -1; }
		.pg-acct { flex-direction: column; align-items: flex-start; gap: 4px; padding: 8px; }
		.pg-acct span { width: 100%; }
		.pg-acct input { position: absolute; opacity: 0; pointer-events: none; }
		.pg-acct { position: relative; }
		.pg-acct:has(input:focus-visible) { outline: 2px solid var(--gold-2); }
	}
	@media (max-width: 719px) {
		/* semana en el celular: un día debajo del otro */
		.pg-cal.semana { grid-template-columns: 1fr; }
		.pg-cal.semana .pg-dia { min-height: 0; padding: 8px; }
		.pg-cal.semana .pg-ev.grande { grid-template-columns: auto minmax(0, 1fr); align-items: start; column-gap: 10px; }
		.pg-cal.semana .pg-ev.grande > * { grid-column: 2; }
		.pg-cal.semana .pg-ev.grande > img, .pg-cal.semana .pg-ev.grande > .pg-ev-vid { grid-row: 1 / span 3; grid-column: 1; width: 64px; aspect-ratio: 1; }
		.pg-cal.semana .pg-mas-dia { margin-top: 0; }
		.pg-arrastre { display: none; }
	}
	@media (max-width: 560px) {
		.pg-dia { min-height: 64px; }
		.pg-cal:not(.semana) .pg-ev { font-size: 0; height: 8px; padding: 0; }
		.pg-cal:not(.semana) .pg-ev :global(svg) { display: none; }
		.pg-fondo { align-items: end; padding: 0; }
		.pg-editor { padding: 14px 14px calc(14px + env(safe-area-inset-bottom)); border-radius: 18px 18px 0 0; max-height: 94dvh; }
		.pg-item { grid-template-columns: 44px minmax(0, 1fr); padding: 10px; }
		.pg-acc .btn { flex: 1 1 auto; }
		.pg-cal-nav b { min-width: 0; }
	}
	@media (prefers-reduced-motion: reduce) { .pg-dia { transition: none; } }
</style>
