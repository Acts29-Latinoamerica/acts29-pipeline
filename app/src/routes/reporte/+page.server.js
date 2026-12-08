import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';

// §9d: el reporte anual (boletín) se calcula solo con lo que hay en la app (función reporte_datos).
// Acá también se manejan los textos del año y el link público para sustentadores (§9d-bis).
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const { caps } = await requireView(parent, 'report');
	const db = locals.supabase;
	const hoy = new Date().getFullYear();
	const anio = Number(url.searchParams.get('anio')) || hoy;
	const [{ data: d, error }, { data: links }] = await Promise.all([
		db.rpc('reporte_datos', { p_anio: anio }),
		caps.admin ? db.from('public_links').select('id, token, label, active, created_at').eq('active', true).order('created_at', { ascending: false }) : Promise.resolve({ data: [] })
	]);
	if (error) throw new Error(error.message);
	// el presupuesto no va en ningún reporte (8 dic 2026): ni siquiera se manda a la pantalla
	if (d) { delete d.presupuesto; delete d.gastos; }
	return {
		anio, hoy,
		anios: Array.from({ length: hoy - 2018 + 1 }, (_, i) => hoy - i),
		d,
		links: links ?? [],
		origen: url.origin,
		puedeEditar: caps.admin
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	// carta de apertura y cierre del año, en un idioma
	textos: async ({ locals, request }) => {
		const f = await request.formData();
		const anio = String(Number(f.get('anio')));
		const lang = f.get('lang') === 'en' ? 'en' : 'es';
		const intro = String(f.get('intro') ?? '').trim().slice(0, 4000);
		const cierre = String(f.get('cierre') ?? '').trim().slice(0, 4000);
		const db = locals.supabase;
		const { data: fila } = await db.from('app_settings').select('value').eq('key', 'reporte_textos').maybeSingle();
		const value = /** @type {Record<string, any>} */ (fila?.value ?? {});
		value[anio] = { ...(value[anio] ?? {}), [lang]: { intro, cierre } };
		const { error } = await db.from('app_settings').upsert({ key: 'reporte_textos', value, updated_at: new Date().toISOString() });
		if (error) return fail(400, { message: error.message });
		return { ok: tr(locals.lang, 'Textos guardados.') };
	},
	crearLink: async ({ locals, request }) => {
		const f = await request.formData();
		const label = String(f.get('label') ?? '').trim().slice(0, 80) || 'Sustentadores';
		const { error } = await locals.supabase.from('public_links').insert({ label });
		if (error) return fail(400, { message: error.message });
		return { ok: tr(locals.lang, 'Link creado.') };
	},
	apagarLink: async ({ locals, request }) => {
		const f = await request.formData();
		const { error } = await locals.supabase.from('public_links').update({ active: false, revoked_at: new Date().toISOString() }).eq('id', Number(f.get('id')));
		if (error) return fail(400, { message: error.message });
		return { ok: tr(locals.lang, 'Link apagado: ya no funciona.') };
	}
};
