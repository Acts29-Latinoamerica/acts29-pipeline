import { error, json } from '@sveltejs/kit';
import { GEOAPIFY_API_KEY } from '$app/env/private';

// Buscador de direcciones: Geoapify Address Autocomplete (datos de OpenStreetMap, plan gratuito).
// La clave queda en el servidor; el navegador nunca la ve.
/** @type {import('./$types').RequestHandler} */
export async function GET({ url, locals, fetch }) {
	if (!locals.user) error(401, 'Entra para buscar direcciones.');
	const key = GEOAPIFY_API_KEY;
	if (!key) error(503, 'Falta GEOAPIFY_API_KEY en el archivo .env');

	const text = (url.searchParams.get('text') ?? '').trim().slice(0, 200);
	const cc = (url.searchParams.get('cc') ?? '').toLowerCase();
	const city = (url.searchParams.get('city') ?? '').slice(0, 80);
	if (text.length < 3) return json({ results: [] });

	const q = new URL('https://api.geoapify.com/v1/geocode/autocomplete');
	q.searchParams.set('text', city && !text.toLowerCase().includes(city.toLowerCase()) ? `${text}, ${city}` : text);
	q.searchParams.set('lang', 'es');
	q.searchParams.set('limit', '5');
	q.searchParams.set('format', 'json');
	if (/^[a-z]{2}$/.test(cc)) q.searchParams.set('filter', `countrycode:${cc}`);
	q.searchParams.set('apiKey', key);

	// La clave está limitada en Geoapify a las direcciones de la app; desde el servidor
	// hay que decir explícitamente desde qué dirección se consulta.
	const res = await fetch(q, { headers: { Referer: `${url.origin}/`, Origin: url.origin } });
	if (!res.ok) error(502, 'El buscador de direcciones no respondió. Intenta de nuevo.');
	const data = await res.json();
	const results = (data.results ?? []).map((/** @type {any} */ r) => ({
		main: r.address_line1 ?? r.formatted,
		sec: r.address_line2 ?? '',
		text: r.formatted,
		lat: r.lat,
		lng: r.lon,
		place_id: r.place_id
	}));
	return json({ results }, { headers: { 'cache-control': 'private, max-age=300' } });
}
