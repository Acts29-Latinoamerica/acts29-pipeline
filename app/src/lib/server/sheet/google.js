// Conexión con Google Sheets usando la cuenta de servicio de Acts 29 (un usuario
// robot de Google). Su llave vive solo en el servidor (secreto de Cloudflare
// GOOGLE_SERVICE_ACCOUNT_KEY) y nunca llega al navegador. Sin librerías: la firma
// se hace con la criptografía que ya trae el entorno (WebCrypto).
import { letra } from './campos.js';

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

/** @param {ArrayBuffer | Uint8Array | string} x */
export const b64url = (x) => {
	const bytes = typeof x === 'string' ? new TextEncoder().encode(x) : new Uint8Array(x);
	let s = '';
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** @param {string} pem */
export function pemABytes(pem) {
	const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

/**
 * Un texto que el Sheet podría tomar como fórmula (empieza con igual, más, menos o arroba) se guarda como texto.
 * @param {string} v
 */
const comoTexto = (v) => (/^[=+\-@]/.test(v) ? `'${v}` : v);

/**
 * @param {{ llave: string, sheetId: string, hoja?: string, fetch?: typeof fetch }} o
 */
export function crearSheets({ llave, sheetId, hoja = 'Latam', fetch: f = globalThis.fetch }) {
	/** @type {{ client_email: string, private_key: string }} */
	let sa;
	try { sa = JSON.parse(llave); } catch { throw new Error('La llave de la cuenta de servicio (GOOGLE_SERVICE_ACCOUNT_KEY) no es un JSON válido.'); }
	if (!sa.client_email || !sa.private_key) throw new Error('A la llave de la cuenta de servicio le falta client_email o private_key.');
	/** @type {{ token: string, vence: number } | null} */
	let cache = null;

	async function token() {
		const ahora = Math.floor(Date.now() / 1000);
		if (cache && cache.vence > ahora + 60) return cache.token;
		const cuerpo = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 }))}`;
		const clave = await crypto.subtle.importKey('pkcs8', pemABytes(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
		const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', clave, new TextEncoder().encode(cuerpo));
		const r = await f('https://oauth2.googleapis.com/token', {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${cuerpo}.${b64url(firma)}` })
		});
		if (!r.ok) throw new Error(`Google no aceptó la cuenta de servicio (${r.status}). Revisa la llave.`);
		const j = await r.json();
		cache = { token: j.access_token, vence: ahora + (j.expires_in ?? 3600) };
		return cache.token;
	}

	/** @param {Response} r @param {string} que */
	async function revisar(r, que) {
		if (r.ok) return;
		if (r.status === 403) throw new Error(`Google no deja ${que}: comparte el Sheet con ${sa.client_email}${que.startsWith('escribir') ? ' como editor' : ''}.`);
		if (r.status === 404) throw new Error('No encuentro el Sheet o la pestaña Latam. Revisa PIPELINE_SHEET_ID.');
		throw new Error(`Error de Google al ${que} (${r.status}).`);
	}

	return {
		robot: sa.client_email,
		/** Todos los valores de la hoja, como se ven en pantalla. @returns {Promise<string[][]>} */
		async leer() {
			const r = await f(`${API}/${sheetId}/values/${encodeURIComponent(`${hoja}!A1:Z2000`)}?valueRenderOption=FORMATTED_VALUE`, {
				headers: { Authorization: `Bearer ${await token()}` }
			});
			await revisar(r, 'leer el Sheet');
			return (await r.json()).values ?? [];
		},
		/** @param {{ fila: number, columna: number, valor: string }[]} celdas */
		async escribir(celdas) {
			if (!celdas.length) return;
			const r = await f(`${API}/${sheetId}/values:batchUpdate`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
				body: JSON.stringify({
					valueInputOption: 'USER_ENTERED',
					data: celdas.map((c) => ({ range: `${hoja}!${letra(c.columna)}${c.fila}`, values: [[comoTexto(c.valor)]] }))
				})
			});
			await revisar(r, 'escribir en el Sheet');
		},
		/** Borra una fila entera de la pestaña (las de abajo suben). @param {number} fila número de fila, empezando en 1 */
		borrarFila: (fila) => borrarFilas([fila]),
		borrarFilas
	};

	/** Borra varias filas en un solo pedido, de abajo hacia arriba (así los números no se corren). @param {number[]} filas */
	async function borrarFilas(filas) {
		if (!filas.length) return;
		const auth = { Authorization: `Bearer ${await token()}` };
		const m = await f(`${API}/${sheetId}?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`, { headers: auth });
		await revisar(m, 'leer el Sheet');
		const pest = ((await m.json()).sheets ?? []).find((/** @type {any} */ s) => s.properties?.title === hoja);
		if (!pest) throw new Error(`No encuentro la pestaña ${hoja} en el Sheet.`);
		const r = await f(`${API}/${sheetId}:batchUpdate`, {
			method: 'POST',
			headers: { ...auth, 'Content-Type': 'application/json' },
			body: JSON.stringify({ requests: [...new Set(filas)].sort((a, b) => b - a).map((fila) => ({ deleteDimension: { range: { sheetId: pest.properties.sheetId, dimension: 'ROWS', startIndex: fila - 1, endIndex: fila } } })) })
		});
		await revisar(r, 'escribir en el Sheet');
	}
}
