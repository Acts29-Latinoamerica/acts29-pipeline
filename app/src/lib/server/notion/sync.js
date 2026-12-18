// Orquesta la sincronización con Notion: lee la base, pide el estado a la base de la app,
// decide (plan.js), escribe en Notion y guarda todo de una sola vez (notion_sync_apply).
import { leerPagina, canonApp, haciaApp, haciaNotion, personaDesdeNotion, EXTRAS, DE_LA_APP, PROP } from './campos.js';
import { planificarNotion } from './plan.js';

/**
 * @typedef {{ leer: () => Promise<any[]>, actualizar: (id: string, props: Record<string, any>) => Promise<void>, crear: (props: Record<string, any>) => Promise<string> }} NotionApi
 * @typedef {{ rpc: (fn: string, args: Record<string, unknown>) => Promise<any>, notion: NotionApi, token?: string | null, incluirEjemplo?: boolean }} CtxN
 */

const estadoDe = async (/** @type {CtxN} */ ctx) => /** @type {import('./plan.js').EstadoN} */ (await ctx.rpc('notion_sync_state', { p_token: ctx.token ?? null }));
/** @param {CtxN} ctx @param {Record<string, unknown>} plan @param {import('../sheet/sync.js').Origen|'accion'} origen */
const aplicar = (ctx, plan, origen) => ctx.rpc('notion_sync_apply', { p_plan: plan, p_origin: origen, p_token: ctx.token ?? null });

/** Sincronización completa con Notion. @param {CtxN} ctx @param {import('../sheet/sync.js').Origen} origen */
export async function sincronizarNotion(ctx, origen) {
	try {
		const [estado, crudas] = await Promise.all([estadoDe(ctx), ctx.notion.leer()]);
		const paginas = crudas.map(leerPagina);
		const { plan, escrituras } = planificarNotion({ paginas, estado, incluirEjemplo: ctx.incluirEjemplo });
		// Primero Notion. Si una escritura falla, lo ya escrito queda registrado y el resto se reintenta la próxima vez.
		const porPersona = new Map(estado.people.map((p) => [p.id, p]));
		let hechas = 0;
		/** @type {string | null} */
		let error = null;
		for (const e of escrituras) {
			try {
				if (e.page_id) await ctx.notion.actualizar(e.page_id, e.properties);
				else {
					const page_id = await ctx.notion.crear(e.properties);
					const A = canonApp(porPersona.get(e.person_id));
					plan.links.push({ person_id: e.person_id, page_id, base_notion: A, base_app: A, linked_by: 'creada_app' });
				}
				hechas++;
			} catch (err) {
				error = err instanceof Error ? err.message : String(err);
				break;
			}
		}
		// lo que no se llegó a escribir no actualiza sus bases: así la próxima corrida lo vuelve a intentar
		for (const e of escrituras.slice(hechas)) for (const l of plan.links) if (l.person_id === e.person_id)
			for (const c of e.campos) { if (l.base_notion) delete l.base_notion[c]; if (l.base_app) delete l.base_app[c]; }
		plan.summary.paginas_escritas = escrituras.slice(0, hechas).filter((e) => e.page_id).length;
		plan.summary.paginas_creadas = escrituras.slice(0, hechas).filter((e) => !e.page_id).length;
		plan.summary.quedan_para_notion += escrituras.length - hechas;
		if (!error) {
			try { Object.assign(plan.summary, await fechasMiembro(ctx, paginas)); }
			catch (err) { error = `Fecha miembro A29: ${err instanceof Error ? err.message : String(err)}`; }
		}
		await aplicar(ctx, error ? { ...plan, summary: { ...plan.summary, aviso: error } } : plan, origen);
		if (error) throw new Error(`Se guardó lo demás, pero Notion falló: ${error}`);
		return plan.summary;
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		if (!/Sin permiso|Se guardó lo demás/.test(msg)) await aplicar(ctx, { error: msg }, origen).catch(() => {});
		throw e;
	}
}

/**
 * «Fecha miembro A29»: es de la iglesia, no de la persona, así que va aparte del plan.
 * La base decide por iglesia qué lado cambió (notion_fechas_miembro); acá se escribe en Notion lo que pide.
 * @param {CtxN} ctx @param {import('./campos.js').PaginaNotion[]} paginas
 */
async function fechasMiembro(ctx, paginas) {
	const r = await ctx.rpc('notion_fechas_miembro', { p_items: paginas.map((p) => ({ page_id: p.page_id, fecha: p.raw.miembro ?? '' })), p_token: ctx.token ?? null });
	for (const x of r?.para_notion ?? []) await ctx.notion.actualizar(x.page_id, { [PROP.miembro]: { date: { start: x.fecha } } });
	return {
		iglesias_fecha_miembro: (r?.actualizadas ?? []).length,
		fechas_miembro_a_notion: (r?.para_notion ?? []).length,
		fecha_miembro_sin_iglesia: (r?.sin_iglesia ?? []).map((/** @type {any} */ s) => s.nombre)
	};
}

/** Busca la página actual de una persona en Notion. */
async function paginaActual(/** @type {CtxN} */ ctx, /** @type {string} */ pageId) {
	const pg = (await ctx.notion.leer()).map(leerPagina).find((x) => x.page_id === pageId);
	if (!pg) throw new Error('No encuentro su página en Notion. Sincroniza de nuevo.');
	return pg;
}

/**
 * Conflicto de Notion: el coordinador elige.
 * @param {CtxN} ctx @param {number} id @param {'app'|'sheet'|'dismissed'} eleccion «sheet» = quedarse con lo de Notion
 */
export async function resolverConflictoNotion(ctx, id, eleccion) {
	const estado = await estadoDe(ctx);
	const k = /** @type {any} */ (estado.conflicts.find((c) => c.id === id));
	if (!k) throw new Error('Ese conflicto ya se resolvió.');
	const p = estado.people.find((x) => x.id === k.person_id);
	const v = estado.links.find((l) => l.person_id === k.person_id);
	if (!p || !v) throw new Error('No encuentro la ficha o su página de Notion.');
	const campo = k.field;
	const a = canonApp(p)[campo];
	/** @type {Record<string, any>} */
	const plan = { conflicts_close: [{ id, status: eleccion }], summary: { conflicto: id, eleccion } };
	if (eleccion === 'sheet') {
		const r = haciaApp(campo, k.sheet_value ?? '', p);
		if (r && 'forms' in r) plan.forms = [{ person_id: p.id, ...r.forms }];
		else if (r && 'iglesia' in r) plan.churches = [{ church_id: r.iglesia.id, name: r.iglesia.name }];
		else if (r) plan.updates = [{ person_id: p.id, patch: r.patch }];
		plan.links = [{ person_id: p.id, page_id: v.page_id, base_notion: { [campo]: k.sheet_value ?? '' }, base_app: { [campo]: k.sheet_value ?? '' } }];
	} else if (eleccion === 'app') {
		const pg = await paginaActual(ctx, v.page_id);
		const props = haciaNotion(campo, a, pg);
		if (props) await ctx.notion.actualizar(v.page_id, props);
		plan.links = [{ person_id: p.id, page_id: v.page_id, base_notion: { [campo]: a }, base_app: { [campo]: a } }];
	} else {
		plan.links = [{ person_id: p.id, page_id: v.page_id, base_notion: { [campo]: k.sheet_value ?? '' }, base_app: { [campo]: a } }];
	}
	return aplicar(ctx, plan, 'accion');
}

const SALIDA = { s_transicion: 'transicion', s_abandono: 'abandono', s_pausa: 'pausa', s_no_recomendado: 'no_recomendado' };

/**
 * Acciones sobre las listas de Notion.
 *   dudosa: vincular · crear · ignorar   ·  vieja: crear · ignorar
 *   status: s_transicion · s_abandono · s_pausa · s_no_recomendado · anciano · mantener
 * @param {CtxN} ctx @param {number} id @param {string} accion @param {string} hoy
 */
export async function accionNotion(ctx, id, accion, hoy) {
	const estado = await estadoDe(ctx);
	const x = (estado.pending ?? []).find((y) => y.id === id);
	if (!x) throw new Error('Ese pendiente ya no está. Puede que otra persona lo haya resuelto.');
	/** @type {Record<string, any>} */
	const plan = { pending_delete: [id], summary: { pendiente: id, accion, fuente: 'notion' } };
	if (accion === 'ignorar') plan.ignore = [`notion:${x.page_id}`];
	else if (accion === 'vincular') {
		if (!x.candidate_id) throw new Error('No hay a quién vincular.');
		plan.links = [{ person_id: x.candidate_id, page_id: x.page_id, linked_by: 'manual' }];
	} else if (accion === 'crear') {
		const pg = await paginaActual(ctx, x.page_id);
		if (!pg.region_id) throw new Error('La ficha de Notion no tiene País ni Región de la red: complétalos en Notion primero.');
		const { persona, forms } = personaDesdeNotion(pg);
		plan.create = [{ page_id: pg.page_id, person: persona, forms, base_notion: { ...pg.canon } }];
	} else if (x.kind === 'status') {
		const p = estado.people.find((y) => y.id === x.person_id);
		if (!p) throw new Error('No encuentro la ficha.');
		if (accion in SALIDA) await ctx.rpc('registrar_salida', { p_person: p.id, p_motivo: SALIDA[/** @type {keyof typeof SALIDA} */ (accion)], p_fecha: hoy, p_nota: `marcado en Notion como «${x.data.status}»`, p_etapa: null });
		else if (accion === 'anciano') plan.updates = [{ person_id: p.id, patch: { dashboard: 'anciano' } }];
		else if (accion !== 'mantener') throw new Error('Acción inválida.');
		// se anota lo que dice Notion como visto: si se eligió «mantener», la próxima corrida lo pisa con lo de la app
		plan.links = [{ person_id: p.id, page_id: x.page_id, base_notion: { status: x.data.status } }];
	} else throw new Error('Acción inválida.');
	return aplicar(ctx, plan, 'accion');
}

export { EXTRAS, DE_LA_APP };
