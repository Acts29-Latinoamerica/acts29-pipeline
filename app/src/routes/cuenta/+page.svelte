<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { sb } from '#lib/supabase-browser.js';
	import { ROLE_LBL, RG } from '#lib/catalog.js';
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData, form: import('./$types').ActionData }} */
	let { data, form } = $props();

	let guardando = $state(false);
	let subiendo = $state(false);
	let avisoFoto = $state('');
	/** @type {HTMLInputElement | undefined} */ let archivo = $state();
	const foto = $derived(data.perfil.avatar_url);
	const iniciales = $derived((data.perfil.full_name || data.email || '?').split(/[\s@]/).filter(Boolean).slice(0, 2).map((/** @type {string} */ w) => w[0]).join('').toUpperCase());

	/** Achica la foto a 320 px (cuadrada, recortada al centro) antes de subirla. @param {File} f @returns {Promise<Blob>} */
	async function achicar(f) {
		const img = await createImageBitmap(f);
		const lado = Math.min(img.width, img.height);
		const c = document.createElement('canvas');
		c.width = c.height = 320;
		/** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 320, 320);
		return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error(t('No se pudo leer la imagen')))), 'image/jpeg', 0.85));
	}

	/** @param {Event} e */
	async function subir(e) {
		const f = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
		if (!f) return;
		if (!/^image\//.test(f.type)) { avisoFoto = t('Elige una imagen (JPG, PNG o WebP).'); return; }
		subiendo = true; avisoFoto = '';
		try {
			const c = sb();
			const { data: u } = await c.auth.getUser();
			if (!u.user) throw new Error(t('Tu sesión venció. Vuelve a entrar.'));
			const ruta = `${u.user.id}/foto-${Date.now()}.jpg`;
			const { error: e1 } = await c.storage.from('avatars').upload(ruta, await achicar(f), { contentType: 'image/jpeg', upsert: true });
			if (e1) throw e1;
			const url = c.storage.from('avatars').getPublicUrl(ruta).data.publicUrl;
			const { error: e2 } = await c.from('profiles').update({ avatar_url: url }).eq('id', u.user.id);
			if (e2) throw e2;
			// se borran las fotos anteriores de esta cuenta
			const { data: viejas } = await c.storage.from('avatars').list(u.user.id);
			const borrar = (viejas ?? []).map((x) => `${u.user.id}/${x.name}`).filter((x) => x !== ruta);
			if (borrar.length) await c.storage.from('avatars').remove(borrar);
			avisoFoto = t('Listo, tu foto quedó cambiada.');
			await invalidateAll();
		} catch (err) {
			avisoFoto = t('No se pudo subir la foto: {e}', { e: err instanceof Error ? err.message : String(err) });
		} finally {
			subiendo = false;
			if (archivo) archivo.value = '';
		}
	}

	async function usarGoogle() {
		if (!data.fotoGoogle) return;
		subiendo = true;
		const c = sb();
		const { data: u } = await c.auth.getUser();
		const { error } = await c.from('profiles').update({ avatar_url: data.fotoGoogle }).eq('id', /** @type {any} */ (u.user).id);
		subiendo = false;
		avisoFoto = error ? t('No se pudo cambiar: {e}', { e: error.message }) : t('Listo, vuelves a usar tu foto de Google.');
		if (!error) await invalidateAll();
	}
</script>

<svelte:head><title>{t('Mi cuenta')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv cu">
		<div class="eyebrow">{t('Tu cuenta')}</div>
		<h1 class="bebas">{t('Mi cuenta')}</h1>
		<p class="p-sub">{t('Tus datos dentro de la app. Los ve el equipo de la red; los plantadores no.')}</p>

		<article class="caja foto">
			<div class="avatar">{#if foto}<img src={foto} alt={t('Tu foto')} referrerpolicy="no-referrer" />{:else}<span>{iniciales}</span>{/if}</div>
			<div class="foto-acc">
				<h2>{t('Foto')}</h2>
				<p class="p-sub">{t('Se ve en el menú y, más adelante, en el historial de las fichas.')}</p>
				<div class="fila">
					<label class="btn" class:dis={subiendo}>
						{subiendo ? t('Subiendo…') : t('Subir una foto')}
						<input bind:this={archivo} type="file" accept="image/jpeg,image/png,image/webp" onchange={subir} disabled={subiendo} hidden />
					</label>
					{#if data.fotoGoogle && foto !== data.fotoGoogle}<button type="button" class="btn ghost" disabled={subiendo} onclick={usarGoogle}>{t('Usar mi foto de Google')}</button>{/if}
				</div>
				{#if avisoFoto}<p class="aviso" role="status">{avisoFoto}</p>{/if}
			</div>
		</article>

		<form class="caja datos" method="POST" action="?/guardar" use:enhance={() => { guardando = true; return async ({ update }) => { await update({ reset: false }); guardando = false; }; }}>
			<h2>{t('Datos')}</h2>
			<label>{t('Nombre como quieres que aparezca')}<input class="field" name="full_name" value={data.perfil.full_name ?? ''} required maxlength="120" /></label>
			<label>{t('Cargo o función en la red')}<input class="field" name="title" value={data.perfil.title ?? ''} maxlength="120" placeholder={t('Ej.: Coordinador Latinoamérica')} /></label>
			<label>WhatsApp<input class="field" name="phone" type="tel" value={data.perfil.phone ?? ''} maxlength="40" placeholder={t('Ej.: +598 99 123 456')} /></label>
			<label>{t('Idioma de la app')}
				<select class="field" name="language" value={data.perfil.language}>
					<option value="es">Español</option>
					<option value="en">English</option>
				</select>
				<small>{t('Cambia los textos de toda la app. Los emails a plantadores se eligen aparte, en cada envío.')}</small>
			</label>
			<label>{t('Email')}<input class="field" value={data.email} disabled /><small>{t('Es el de tu cuenta de Google; no se cambia acá.')}</small></label>
			<div class="roles"><span class="eyebrow">{t('Tus roles')}</span>
				{#each data.roles as r}<span class="chip">{t(ROLE_LBL[r.role])}{r.region_id ? ' · ' + t(RG[r.region_id]?.name ?? '') : ''}</span>{/each}
			</div>
			{#if form?.error}<p class="aviso mal" role="alert">{form.error}</p>{/if}
			{#if form?.ok}<p class="aviso" role="status">{form.ok}</p>{/if}
			<div class="fila"><button class="btn" disabled={guardando}>{guardando ? t('Guardando…') : t('Guardar')}</button></div>
		</form>
	</div>
</section>

<style>
	.cu { max-width: 640px; }
	.caja { border: 1px solid var(--line); border-radius: 14px; padding: 16px; margin-top: 14px; background: linear-gradient(160deg, rgba(240, 240, 232, .05), rgba(240, 240, 232, .015)); }
	.caja h2 { font-size: 15px; margin-bottom: 4px; }
	.foto { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
	.avatar { width: 96px; height: 96px; border-radius: 50%; overflow: hidden; flex: none; background: var(--navy-3); display: grid; place-items: center; border: 2px solid var(--line-2); }
	.avatar img { width: 100%; height: 100%; object-fit: cover; }
	.avatar span { font-family: "Bebas Neue"; font-size: 40px; color: var(--gold-2); }
	.foto-acc { flex: 1; min-width: 200px; }
	.fila { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
	label.btn { cursor: pointer; display: inline-flex; align-items: center; }
	label.btn.dis { opacity: .6; pointer-events: none; }
	.datos { display: grid; gap: 12px; }
	.datos label { display: grid; gap: 5px; font-size: 12.5px; color: var(--muted); }
	.datos small { font-size: 11.5px; color: var(--dim); }
	.datos .field { width: 100%; }
	.roles { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
	.roles .eyebrow { width: 100%; }
	.aviso { margin-top: 8px; font-size: 13px; color: var(--ok); }
	.aviso.mal { color: var(--danger); }
</style>
