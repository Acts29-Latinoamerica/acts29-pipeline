// Catálogo fijo de la app: etapas, regiones, responsables, etc.
// Lo que cambia (personas, iglesias, evaluaciones) vive en Supabase.

/** Etapas del pipeline (PRODUCT.md §4.1). El color identifica la etapa en todas las vistas. */
export const STAGES = [
	{ id: 'rec', name: 'Reclutamiento', hex: '#8FA6B5' },
	{ id: 'ent', name: 'Entrenamiento', hex: '#4FB0A8' },
	{ id: 'ass', name: 'Assessment', hex: '#E2B85F' },
	{ id: 'c1', name: 'Condiciones · Cohort 1', hex: '#DE8550' },
	{ id: 'c2', name: 'Cohort 2', hex: '#CF5A4E' }
];
export const ST = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export const STAGE_ORDER = STAGES.map((s) => s.id);

/** Pasos de Assessment (1, 2, 3). */
export const ASS_STEPS = ['Aplicación inicial', 'Formularios completos', 'Pronto para evaluación presencial'];

/** Miembros activos: plantaciones (= Cohort 2) y establecidas. */
export const MEMBER_TYPES = [
	{ id: 'plantation', name: 'Plantaciones', one: 'Plantación', hex: '#EBD3A0' },
	{ id: 'established', name: 'Establecidas', one: 'Establecida', hex: '#BD9555' }
];

/** Quién tiene que actuar en la próxima acción. */
export const OWNER = {
	coordinator: { t: 'Te toca a ti', cls: 'mine' },
	planter: { t: 'Le toca al plantador' },
	mentor: { t: 'Le toca al mentor' },
	evaluator: { t: 'Le toca al evaluador' },
	team: { t: 'Le toca al equipo' }
};

export const FORMS = ['A29 Values', 'Usted y Acts 29', 'Antecedentes', 'Plantación', 'Iglesia Existente'];
export const FORM_LBL = { pending: 'Pendiente', following: 'En seguimiento', approved: 'Aprobado' };
export const FORM_CLS = { pending: 'pe', following: 'se', approved: 'ap' };

export const ROLE_LBL = {
	admin: 'Administrador',
	direction: 'Dirección de la red',
	region_leader: 'Líder de región',
	evaluator: 'Evaluador',
	member: 'Miembro de la red',
	planter: 'Plantador'
};

/** @param {number} lon @param {number} lat */
const C = (lon, lat) => [lon, lat];

/**
 * Las 6 subregiones (PRODUCT.md §5). `ids` son los códigos ISO numéricos del mapa.
 * Brasil y Canadá quedan afuera.
 */
export const REGIONS = [
	{
		id: 'mex', name: 'México', color: '#CF6A4C', label: C(-103, 25.5), ids: ['484'],
		cities: { 'México': { 'Ciudad de México': C(-99.13, 19.43), Monterrey: C(-100.31, 25.67), Guadalajara: C(-103.35, 20.67), Puebla: C(-98.2, 19.04), 'Mérida': C(-89.62, 20.97) } }
	},
	{
		id: 'car', name: 'Caribe', color: '#3FA9C9', label: C(-72.5, 23.2),
		ids: ['192', '214', '332', '630', '388', '044', '780', '052', '662', '670', '308', '212', '028', '659', '531', '533', '850', '092', '136', '796', '660', '500', '534', '663', '652', 'FRA-ANT'],
		cities: { Cuba: { 'La Habana': C(-82.37, 23.11), 'Santiago de Cuba': C(-75.82, 20.02) }, 'República Dominicana': { 'Santo Domingo': C(-69.93, 18.49), Santiago: C(-70.7, 19.45) }, 'Puerto Rico': { 'San Juan': C(-66.1, 18.47) }, 'Haití': { 'Puerto Príncipe': C(-72.34, 18.54) }, Jamaica: { Kingston: C(-76.79, 18.0) }, 'Trinidad y Tobago': { 'Puerto España': C(-61.52, 10.66) } }
	},
	{
		id: 'cam', name: 'Centroamérica', color: '#6FB36F', label: C(-93.5, 11.2), ids: ['320', '084', '340', '222', '558', '188', '591'],
		cities: { Guatemala: { 'Ciudad de Guatemala': C(-90.51, 14.63), Quetzaltenango: C(-91.52, 14.83) }, Belice: { 'Belmopán': C(-88.77, 17.25) }, Honduras: { Tegucigalpa: C(-87.2, 14.07), 'San Pedro Sula': C(-88.03, 15.5) }, 'El Salvador': { 'San Salvador': C(-89.19, 13.69) }, Nicaragua: { Managua: C(-86.25, 12.13) }, 'Costa Rica': { 'San José': C(-84.09, 9.93), Heredia: C(-84.12, 10.0) }, 'Panamá': { 'Ciudad de Panamá': C(-79.52, 8.98) } }
	},
	{
		id: 'atl', name: 'Atlántico', color: '#9C86DA', label: C(-66, 6.5), ids: ['170', '862', '328', '740', 'GUF'],
		cities: { Colombia: { 'Bogotá': C(-74.07, 4.71), 'Medellín': C(-75.57, 6.24), Cali: C(-76.53, 3.45), 'Ibagué': C(-75.23, 4.44) }, Venezuela: { Caracas: C(-66.9, 10.48), Maracaibo: C(-71.64, 10.65) }, Guyana: { Georgetown: C(-58.16, 6.8) }, Surinam: { Paramaribo: C(-55.2, 5.85) } }
	},
	{
		id: 'and', name: 'Andina', color: '#D9A25F', label: C(-75.5, -9.5), ids: ['218', '604', '068'],
		cities: { Ecuador: { Quito: C(-78.47, -0.18), Guayaquil: C(-79.89, -2.19) }, 'Perú': { Lima: C(-77.04, -12.05), Arequipa: C(-71.54, -16.41), Trujillo: C(-79.03, -8.11) }, Bolivia: { 'La Paz': C(-68.15, -16.5), 'Santa Cruz': C(-63.18, -17.78) } }
	},
	{
		id: 'cs', name: 'Cono Sur', color: '#5B8FE3', label: C(-65, -36), ids: ['858', '152', '032', '600'],
		cities: { Uruguay: { Montevideo: C(-56.16, -34.9) }, Chile: { Santiago: C(-70.67, -33.45), 'Concepción': C(-73.05, -36.83) }, Argentina: { 'Buenos Aires': C(-58.38, -34.6), 'Córdoba': C(-64.18, -31.42), Rosario: C(-60.64, -32.95) }, Paraguay: { 'Asunción': C(-57.58, -25.26) } }
	}
];
export const RG = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

/** Región de cada país de la red (PRODUCT.md §5) */
export const COUNTRY_REGION = {
	'México': 'mex',
	Cuba: 'car', 'República Dominicana': 'car', 'Puerto Rico': 'car', 'Haití': 'car', Jamaica: 'car', Bahamas: 'car', 'Trinidad y Tobago': 'car',
	Guatemala: 'cam', Belice: 'cam', Honduras: 'cam', 'El Salvador': 'cam', Nicaragua: 'cam', 'Costa Rica': 'cam', 'Panamá': 'cam',
	Colombia: 'atl', Venezuela: 'atl', Guyana: 'atl', Surinam: 'atl', 'Guayana Francesa': 'atl',
	Ecuador: 'and', 'Perú': 'and', Bolivia: 'and',
	Uruguay: 'cs', Chile: 'cs', Argentina: 'cs', Paraguay: 'cs'
};

/** Código ISO de cada país de la red (para limitar el buscador de direcciones) */
export const COUNTRY_CODE = {
	'México': 'mx', Cuba: 'cu', 'República Dominicana': 'do', 'Puerto Rico': 'pr', 'Haití': 'ht', Jamaica: 'jm', Bahamas: 'bs', 'Trinidad y Tobago': 'tt',
	Guatemala: 'gt', Belice: 'bz', Honduras: 'hn', 'El Salvador': 'sv', Nicaragua: 'ni', 'Costa Rica': 'cr', 'Panamá': 'pa',
	Colombia: 'co', Venezuela: 've', Guyana: 'gy', Surinam: 'sr', 'Guayana Francesa': 'gf',
	Ecuador: 'ec', 'Perú': 'pe', Bolivia: 'bo', Uruguay: 'uy', Chile: 'cl', Argentina: 'ar', Paraguay: 'py'
};

/**
 * Coordenadas de una ciudad conocida del catálogo, o null.
 * @param {string} region @param {string} country @param {string} city
 * @returns {[number, number] | null}
 */
export function cityLL(region, country, city) {
	const c = /** @type {any} */ (RG[region])?.cities?.[country]?.[city];
	return c ? /** @type {[number, number]} */ (c) : null;
}
