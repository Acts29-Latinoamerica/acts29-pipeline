import { fail } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { REGIONS } from '#lib/catalog.js';
import { CAT } from '#lib/presupuesto.js';
import { tr } from '#lib/i18n/core.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent, url }) {
	const db = locals.supabase;
	const hoy = new Date().getFullYear();
	const anio = Number(url.searchParams.get('anio')) || hoy;
	// la base filtra: un líder solo recibe su región. Las consultas salen ya, junto con la revisión del permiso.
	const datos = Promise.all([
		db.from('budgets').select('year, region_id, amount_usd').eq('year', anio),
		db.from('expenses').select('id, region_id, activity_id, spent_on, category, amount_usd, detail, receipt_path, receipt_name, created_by, is_example')
			.gte('spent_on', `${anio}-01-01`).lte('spent_on', `${anio}-12-31`).order('spent_on'),
		db.from('activities').select('id, name, region_id, city, country, start_date').gte('start_date', `${anio - 1}-07-01`).lte('start_date', `${anio}-12-31`).order('start_date', { ascending: false }),
		db.from('budgets').select('year')
	]);
	const { caps } = await requireView(parent, 'budget');
	const [{ data: budgets }, { data: gastos }, { data: acts }, { data: anios }] = await datos;
	// nombres de quien cargó cada gasto (solo los administradores ven los perfiles)
	const ids = [...new Set((gastos ?? []).map((g) => g.created_by).filter(Boolean))];
	const { data: perfiles } = ids.length ? await db.from('profiles').select('id, full_name, email').in('id', /** @type {string[]} */ (ids)) : { data: [] };
	return {
		anio, hoy,
		anios: [...new Set([...(anios ?? []).map((b) => b.year), hoy, hoy + 1, anio])].sort((a, b) => b - a),
		presupuesto: Object.fromEntries((budgets ?? []).map((b) => [b.region_id, Number(b.amount_usd)])),
		gastos: (gastos ?? []).map((g) => ({ ...g, amount_usd: Number(g.amount_usd) })),
		actividades: acts ?? [],
		quien: Object.fromEntries((perfiles ?? []).map((p) => [p.id, p.full_name || String(p.email ?? '').split('@')[0]])),
		admin: caps.admin, regiones: /** @type {string[]} */ (caps.leaderRegions ?? [])
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	presupuesto: async ({ locals, request }) => {
		const f = await request.formData();
		const year = Number(f.get('anio'));
		if (!(year >= 2020 && year <= 2100)) return fail(400, { error: tr(locals.lang, 'Año inválido.') });
		const filas = REGIONS.map((r) => ({ year, region_id: r.id, amount_usd: Math.max(0, Math.round(Number(f.get(r.id)) || 0)), updated_by: locals.user?.id, updated_at: new Date().toISOString() }));
		const r = await locals.supabase.from('budgets').upsert(filas, { onConflict: 'year,region_id' }).select('year');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'Solo un administrador fija el presupuesto anual.') });
		return { ok: tr(locals.lang, 'Presupuesto {anio} guardado.', { anio: year }) };
	},
	gasto: async ({ locals, request }) => {
		const f = await request.formData();
		const region_id = String(f.get('region') ?? '');
		const category = String(f.get('categoria') ?? '');
		const monto = Math.round(Number(f.get('monto')) * 100) / 100;
		const spent_on = String(f.get('fecha') ?? '');
		if (!REGIONS.some((r) => r.id === region_id)) return fail(400, { error: tr(locals.lang, 'Elige la región.') });
		if (!CAT[category]) return fail(400, { error: tr(locals.lang, 'Elige la categoría.') });
		if (!(monto > 0)) return fail(400, { error: tr(locals.lang, 'Escribe un monto mayor que cero.') });
		if (!/^\d{4}-\d{2}-\d{2}$/.test(spent_on)) return fail(400, { error: tr(locals.lang, 'Elige la fecha.') });
		const recibo = String(f.get('recibo') ?? '');
		if (recibo && !recibo.startsWith(`${region_id}/`)) return fail(400, { error: tr(locals.lang, 'El recibo no corresponde a esta región.') });
		const r = await locals.supabase.from('expenses').insert({
			region_id, category, amount_usd: monto, spent_on, activity_id: Number(f.get('actividad')) || null,
			detail: String(f.get('detalle') ?? '').trim().slice(0, 300) || null, receipt_path: recibo || null,
			receipt_name: String(f.get('recibo_nombre') ?? '').slice(0, 200) || null, created_by: locals.user?.id
		}).select('id').single();
		if (r.error) return fail(400, { error: r.error.message.includes('row-level') ? tr(locals.lang, 'Solo puedes registrar gastos de tu región.') : r.error.message });
		return { ok: tr(locals.lang, 'Gasto registrado.'), anio: Number(spent_on.slice(0, 4)) };
	},
	borrar: async ({ locals, request }) => {
		const id = Number((await request.formData()).get('id'));
		const { data: g } = await locals.supabase.from('expenses').select('receipt_path').eq('id', id).maybeSingle();
		const r = await locals.supabase.from('expenses').delete().eq('id', id).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No puedes borrar este gasto.') });
		if (g?.receipt_path) await locals.supabase.storage.from('recibos').remove([g.receipt_path]);
		return { ok: tr(locals.lang, 'Gasto borrado.') };
	}
};
