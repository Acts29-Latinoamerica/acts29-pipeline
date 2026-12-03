// Qué secciones ve cada rol (PRODUCT.md §3). Los roles se suman.
// Esto decide el menú; los datos los protege la base (RLS), no la pantalla.

/** @typedef {'admin'|'direction'|'region_leader'|'evaluator'|'member'|'planter'} Role */
/** @typedef {{ role: Role, region_id: string | null }} UserRole */

export const VIEWS = {
	map: { href: '/', label: 'Mapa' },
	people: { href: '/personas', label: 'Personas' },
	evals: { href: '/evaluaciones', label: 'Evaluaciones' },
	planter: { href: '/plantador', label: 'Vista del plantador' },
	archive: { href: '/archivo', label: 'Archivo' },
	acts: { href: '/actividades', label: 'Actividades' },
	media: { href: '/medios', label: 'Medios y marca' },
	budget: { href: '/presupuesto', label: 'Presupuesto' },
	report: { href: '/reporte', label: 'Reporte anual' },
	sync: { href: '/sincronizacion', label: 'Sincronización' },
	reminders: { href: '/recordatorios', label: 'Recordatorios' },
	bots: { href: '/bots', label: 'Bots' },
	profile: { href: '/perfil', label: 'Mi perfil' }
};

/** @type {Record<Role, (keyof typeof VIEWS)[]>} */
const BY_ROLE = {
	admin: ['map', 'people', 'evals', 'planter', 'archive', 'acts', 'media', 'budget', 'report', 'sync', 'reminders', 'bots'],
	// Dirección (Francisco, Mariana, Alex): todo menos lo técnico y el seguimiento del coordinador
	direction: ['map', 'people', 'evals', 'planter', 'archive', 'acts', 'media', 'budget', 'report'],
	region_leader: ['map', 'people', 'evals', 'archive', 'acts', 'budget', 'media'],
	evaluator: ['map', 'people', 'evals', 'archive'],
	member: ['map', 'acts', 'media'],
	planter: ['planter']
};

/** Menú: 5 grupos con sub-pestañas (PRODUCT.md §5) */
export const GROUPS = [
	{ id: 'red', label: 'Red', views: ['map'] },
	{ id: 'pipe', label: 'Pipeline', views: ['people', 'evals', 'planter', 'archive'] },
	{ id: 'acts', label: 'Actividades', views: ['acts'] },
	{ id: 'media', label: 'Medios', views: ['media'] },
	{ id: 'admin', label: 'Gestión', views: ['budget', 'report', 'sync', 'reminders', 'bots'] }
];

/**
 * @param {UserRole[]} roles
 * @param {boolean} hasProfile cuenta vinculada a una ficha de pastor o iglesia
 */
export function allowedViews(roles, hasProfile) {
	/** @type {Set<string>} */
	const set = new Set(roles.flatMap((r) => BY_ROLE[r.role] ?? []));
	if (hasProfile) set.add('profile');
	return Object.keys(VIEWS).filter((v) => set.has(v));
}

/** @param {UserRole[]} roles */
export function capabilities(roles) {
	const has = (/** @type {Role} */ r) => roles.some((x) => x.role === r);
	const gestion = has('admin') || has('direction');
	return {
		admin: gestion, // edita fichas, etapas, evaluaciones, presupuesto, medios
		owner: has('admin'), // el administrador de la app (Facundo): accesos, bots, sincronización
		// seguimiento del coordinador de evaluaciones: próxima acción, «Te toca a ti»,
		// vencidos y alertas. Solo el administrador (PRODUCT.md §3, 3 dic 2026)
		seguimiento: has('admin'),
		team: gestion || has('evaluator') || has('region_leader'), // ve el pipeline
		seesPrivate: gestion || has('evaluator'), // ve «Solo equipo»
		member: has('member'),
		onlyMember: has('member') && !(gestion || has('evaluator') || has('region_leader')),
		leaderRegions: roles.filter((r) => r.role === 'region_leader').map((r) => r.region_id)
	};
}

/** Vista que corresponde a una ruta */
/** @param {string} path */
export function viewOf(path) {
	const hit = Object.entries(VIEWS).find(([, v]) => (v.href === '/' ? path === '/' : path.startsWith(v.href)));
	return /** @type {keyof typeof VIEWS | undefined} */ (hit?.[0]);
}
