// Link público para sustentadores y partners (PRODUCT.md §9d-bis): Red, Actividades y Reporte anual,
// sin cuenta. La base revisa el token en cada función y solo entrega datos aptos para compartir.
/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, params, url, setHeaders }) {
	setHeaders({ 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'private, no-store' });
	const token = params.token;
	const hoy = new Date().getFullYear();
	const anio = Number(url.searchParams.get('anio')) || hoy;
	const db = locals.supabase;
	const [red, acts, rep] = await Promise.all([
		db.rpc('publico_red', { p_token: token }),
		db.rpc('publico_actividades', { p_token: token }),
		db.rpc('reporte_datos', { p_anio: anio, p_token: token })
	]);
	if (red.error || acts.error || rep.error) return { valido: false, token, anio, hoy };
	return {
		valido: true, token, anio, hoy,
		anios: Array.from({ length: hoy - 2018 + 1 }, (_, i) => hoy - i),
		red: red.data, actividades: acts.data ?? [], reporte: rep.data
	};
}
