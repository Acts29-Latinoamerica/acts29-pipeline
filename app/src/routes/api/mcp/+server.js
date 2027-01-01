// Servidor MCP (Streamable HTTP, sin estado) para Claude y otros asistentes. Mismas herramientas
// y la misma llave que la API: «Authorization: Bearer a29_…». Responde JSON-RPC 2.0.
import { json } from '@sveltejs/kit';
import { HERRAMIENTAS, llaveDe, llamar, problemaDeLlave } from '#lib/server/bots.js';

const VERSION = '2025-06-18';

/** @param {any} id @param {any} result */
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
/** @param {any} id @param {number} code @param {string} message */
const mal = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

/** @param {any} m @param {string} llave @param {string} origen */
async function responder(m, llave, origen) {
	const id = m?.id ?? null;
	switch (m?.method) {
		case 'initialize':
			return ok(id, {
				protocolVersion: VERSION,
				capabilities: { tools: { listChanged: false } },
				serverInfo: { name: 'pipeline-a29', title: 'Pipeline A29 · Acts 29 América Latina', version: '1.0.0' },
				instructions: 'Datos del pipeline de plantadores de Acts 29 América Latina. Son confidenciales: úsalos solo para el trabajo del equipo y no los copies a servicios externos. Lo que guardes con guardar_resumen queda marcado «Preparado con IA · revisar antes de usar».'
			});
		case 'ping': return ok(id, {});
		case 'tools/list':
			return ok(id, { tools: HERRAMIENTAS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
		case 'tools/call': {
			const r = await llamar(llave, String(m.params?.name ?? ''), m.params?.arguments ?? {}, origen);
			if (!r.ok && (r.estado === 401 || r.estado === 403)) return mal(id, -32001, /** @type {string} */ (r.error));
			return ok(id, r.ok
				? { content: [{ type: 'text', text: JSON.stringify(r.datos, null, 1) }], structuredContent: Array.isArray(r.datos) ? { resultados: r.datos } : r.datos }
				: { content: [{ type: 'text', text: /** @type {string} */ (r.error) }], isError: true });
		}
		default:
			return id === null ? null : mal(id, -32601, `Método no disponible: ${m?.method}`);
	}
}

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, url }) {
	const llave = llaveDe(request);
	const origen = url.origin;
	// también en initialize y tools/list: así la prueba de conexión falla si la llave no sirve
	const p = await problemaDeLlave(llave);
	if (p) return json(mal(null, -32001, p.error), { status: p.estado, headers: p.estado === 401 ? { 'www-authenticate': 'Bearer' } : {} });
	const cuerpo = await request.json().catch(() => null);
	if (!cuerpo) return json(mal(null, -32700, 'JSON inválido'), { status: 400 });
	if (Array.isArray(cuerpo)) {
		const rs = (await Promise.all(cuerpo.map((m) => responder(m, llave, origen)))).filter(Boolean);
		return rs.length ? json(rs) : new Response(null, { status: 202 });
	}
	const r = await responder(cuerpo, llave, origen);
	// las notificaciones (sin id) no llevan respuesta
	return r ? json(r, { headers: { 'mcp-protocol-version': VERSION } }) : new Response(null, { status: 202 });
}

/** Sin sesiones ni avisos del servidor: no hay canal GET. @type {import('./$types').RequestHandler} */
export function GET() {
	return new Response('Usa POST (MCP Streamable HTTP).', { status: 405, headers: { allow: 'POST' } });
}
