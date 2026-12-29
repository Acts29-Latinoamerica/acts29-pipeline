import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { HERRAMIENTAS } from '#lib/server/bots.js';
import { tr } from '#lib/i18n/core.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	await requireView(parent, 'bots');
	const [{ data: llaves }, { data: log }] = await Promise.all([
		locals.supabase.from('bot_keys').select('id, nombre, nivel, pista, activa, puede_programar, created_at, usada_at').order('created_at', { ascending: false }),
		locals.supabase.from('bot_log').select('id, bot_id, herramienta, detalle, ok, created_at').order('created_at', { ascending: false }).limit(60)
	]);
	return { llaves: llaves ?? [], log: log ?? [], herramientas: HERRAMIENTAS.map(({ name, nivel, permiso, description }) => ({ name, nivel, permiso: !!permiso, description })), origen: url.origin };
}

/** @type {import('./$types').Actions} */
export const actions = {
	crear: async ({ locals, request }) => {
		const f = await request.formData();
		const nombre = String(f.get('nombre') ?? '').trim().slice(0, 60);
		const nivel = String(f.get('nivel') ?? 'lectura');
		if (!nombre) return fail(400, { error: tr(locals.lang, 'Ponle un nombre al bot (por ejemplo, OpenBot).') });
		const { data, error } = await locals.supabase.rpc('crear_llave_bot', { p_nombre: nombre, p_nivel: nivel });
		if (error) return fail(400, { error: error.message });
		return { llave: /** @type {string} */ (data), nombre };
	},
	nivel: async ({ locals, request }) => {
		const f = await request.formData();
		const nivel = String(f.get('nivel'));
		if (!['lectura', 'lectura_equipo', 'escritura', 'gestion'].includes(nivel)) return fail(400, { error: tr(locals.lang, 'Nivel inválido.') });
		const r = await locals.supabase.from('bot_keys').update({ nivel }).eq('id', Number(f.get('id'))).select('id');
		return r.error || !r.data?.length ? fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo cambiar.') }) : { ok: tr(locals.lang, 'Nivel cambiado.') };
	},
	programar: async ({ locals, request }) => {
		const f = await request.formData();
		const puede = f.get('puede') === 'on';
		const r = await locals.supabase.from('bot_keys').update({ puede_programar: puede }).eq('id', Number(f.get('id'))).select('id');
		return r.error || !r.data?.length ? fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo cambiar.') }) : { ok: puede ? tr(locals.lang, 'Ese bot ahora puede programar y publicar.') : tr(locals.lang, 'Ese bot ya no puede programar ni publicar.') };
	},
	revocar: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await locals.supabase.from('bot_keys').update({ activa: f.get('activa') === 'true' }).eq('id', Number(f.get('id'))).select('id');
		return r.error || !r.data?.length ? fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo cambiar.') }) : { ok: f.get('activa') === 'true' ? tr(locals.lang, 'Llave reactivada.') : tr(locals.lang, 'Llave revocada: ese bot ya no puede entrar.') };
	}
};
