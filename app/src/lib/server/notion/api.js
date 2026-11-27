// Conexión con la API de Notion usando la clave de la conexión «Pipeline A29» (secreto de
// Cloudflare NOTION_TOKEN; nunca llega al navegador). Sin librerías.
const API = 'https://api.notion.com/v1';
const VERSION = '2025-09-03';
const espera = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {{ token: string, dataSourceId: string, fetch?: typeof fetch, pausa?: number }} o
 */
export function crearNotion({ token, dataSourceId, fetch: f = globalThis.fetch, pausa = 350 }) {
	const headers = { Authorization: `Bearer ${token}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' };

	/** @param {string} url @param {RequestInit} init @param {string} que */
	async function pedir(url, init, que) {
		for (let intento = 0; intento < 3; intento++) {
			const r = await f(url, { ...init, headers });
			if (r.ok) return r.json();
			if (r.status === 429) { await espera(1000 * (intento + 1)); continue; } // Notion pide ir más despacio
			if (r.status === 401) throw new Error('Notion no acepta la clave de la conexión (NOTION_TOKEN). Revísala.');
			if (r.status === 403 || r.status === 404) throw new Error(`Notion no deja ${que}: comparte la base «Partners, Candidates & Aplicants» con la conexión de la app.`);
			throw new Error(`Error de Notion al ${que} (${r.status}).`);
		}
		throw new Error(`Notion está pidiendo ir más despacio; prueba de nuevo en un rato.`);
	}

	return {
		/** Todas las páginas de la base (de a 100). @returns {Promise<any[]>} */
		async leer() {
			/** @type {any[]} */
			const todas = [];
			let cursor;
			do {
				const j = await pedir(`${API}/data_sources/${dataSourceId}/query`, { method: 'POST', body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }) }, 'leer la base');
				todas.push(...j.results);
				cursor = j.has_more ? j.next_cursor : null;
			} while (cursor);
			return todas;
		},
		/** @param {string} pageId @param {Record<string, any>} properties */
		async actualizar(pageId, properties) {
			await pedir(`${API}/pages/${pageId}`, { method: 'PATCH', body: JSON.stringify({ properties }) }, 'escribir en la base');
			await espera(pausa);
		},
		/** @param {Record<string, any>} properties @returns {Promise<string>} id de la página nueva */
		async crear(properties) {
			const j = await pedir(`${API}/pages`, { method: 'POST', body: JSON.stringify({ parent: { type: 'data_source_id', data_source_id: dataSourceId }, properties }) }, 'crear páginas en la base');
			await espera(pausa);
			return String(j.id).replace(/-/g, '');
		}
	};
}
