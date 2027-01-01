// 17b Paso 4: herramientas para los bots (OpenBot, BrokBot, Claude). Las expone la API (/api/v1)
// y el servidor MCP (/api/mcp). La llave y el nivel los revisa la base (bot_herramienta).
import { createClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY } from '$app/env/public';
import { RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO } from '$app/env/private';
import { enviarResend } from '#lib/server/recordatorios.js';
import { bajarDiseno, copiarFotos, guardarDiseno } from '#lib/server/disenos.js';
import { archivo } from '#lib/server/drive.js';

const REGIONES = ['mex', 'car', 'cam', 'atl', 'and', 'cs'];
const ETAPAS = ['rec', 'ent', 'ass', 'c1', 'c2'];
const lista = { type: 'array', items: { type: 'string' } };
const publicacion = { type: 'integer', description: 'id de la publicación (sale de listar_publicaciones o crear_publicacion)' };
const REGLA = 'REGLA: úsala solo con el OK explícito de Facundo para esta publicación en particular; un OK general o para otra pieza no alcanza. Pide el permiso «Puede programar y publicar» de la llave.';
const confirmo = { type: 'boolean', description: 'true solo si Facundo dio su OK para esta publicación y se revisaron el texto, los archivos y los permisos de las fotos' };
const JUNTAS = 'Si la misma publicación va a varias redes y están en el mismo estado, se aplica a todas.';

/** Herramientas: nombre, qué hace, qué nivel pide y qué recibe (JSON Schema). */
export const HERRAMIENTAS = [
	{
		name: 'buscar_personas', nivel: 'lectura',
		description: 'Busca personas del pipeline de Acts 29 América Latina. Devuelve etapa, próxima acción, responsable y fecha límite de cada una.',
		inputSchema: { type: 'object', properties: {
			texto: { type: 'string', description: 'Nombre, ciudad, país o iglesia' },
			region: { type: 'string', enum: REGIONES, description: 'mex México, car Caribe, cam Centroamérica, atl Atlántico, and Andina, cs Cono Sur' },
			etapa: { type: 'string', enum: ETAPAS, description: 'rec Reclutamiento, ent Entrenamiento, ass Assessment, c1 Condiciones/Cohort 1, c2 Cohort 2' },
			estado: { type: 'string', enum: ['active', 'paused', 'not_recommended', 'former_member', 'archived'], description: 'Por defecto, solo las activas' },
			solo_vencidas: { type: 'boolean', description: 'Solo las que tienen la próxima acción vencida' },
			limite: { type: 'integer', minimum: 1, maximum: 200 }
		} }
	},
	{
		name: 'ver_ficha', nivel: 'lectura',
		description: 'La ficha completa de una persona: contacto, familia, iglesia, proceso, formularios e historial reciente. Con nivel «lectura_equipo» incluye «Solo equipo» (resúmenes, fortalezas, áreas de crecimiento, preguntas y red flags).',
		inputSchema: { type: 'object', properties: { id: { type: 'integer', description: 'id de la persona (sale de buscar_personas)' } }, required: ['id'] }
	},
	{
		name: 'trabados', nivel: 'lectura',
		description: 'Personas activas con la próxima acción vencida o más de 15 días sin contacto, con quién tiene que actuar.',
		inputSchema: { type: 'object', properties: { limite: { type: 'integer', minimum: 1, maximum: 200 } } }
	},
	{
		name: 'evaluaciones', nivel: 'lectura',
		description: 'Evaluaciones presenciales con sus aplicantes y evaluadores. Por defecto solo las próximas.',
		inputSchema: { type: 'object', properties: { solo_proximas: { type: 'boolean' } } }
	},
	{
		name: 'actividades', nivel: 'lectura',
		description: 'Actividades de la red (conferencias, retiros, visitas…) con cantidad de fotos y carpeta del Drive.',
		inputSchema: { type: 'object', properties: { region: { type: 'string', enum: REGIONES }, anio: { type: 'string', description: 'Por ejemplo 2026' }, limite: { type: 'integer', minimum: 1, maximum: 200 } } }
	},
	{
		name: 'fotos_aptas', nivel: 'lectura',
		description: 'Fotos del banco marcadas «Apta para redes» (se pueden publicar), con su enlace al Drive de Acts 29. Vienen de las actividades (con actividad, región y fecha) y del banco general (con «coleccion»: Unsplash por tema —Oración, Predicación, Bautismo, Biblia abierta, Culto y congregación, Comunidad y comunión, Estudio bíblico y grupos pequeños, Templos y lugares de reunión—, Iglesias de la red, Evaluaciones 2023 y otras). Para fotos genéricas por tema, filtra con «coleccion» o «solo_banco_general».',
		inputSchema: { type: 'object', properties: {
			region: { type: 'string', enum: REGIONES }, actividad: { type: 'integer' },
			coleccion: { type: 'string', description: 'Parte del nombre de la colección, por ejemplo «Oración» o «Iglesias de la red»' },
			solo_banco_general: { type: 'boolean', description: 'Solo fotos del banco general (sin actividad)' },
			limite: { type: 'integer', minimum: 1, maximum: 200 }
		} }
	},
	{
		name: 'guardar_resumen', nivel: 'escritura',
		description: 'Guarda en «Solo equipo» de una ficha lo que preparó la IA: resumen biográfico, lo relevante de los formularios, fortalezas, áreas de crecimiento y preguntas. Queda marcado «Preparado con IA · revisar antes de usar». Solo se cambian los campos que se mandan.',
		inputSchema: { type: 'object', properties: {
			id: { type: 'integer' }, resumen_biografico: { type: 'string' }, lo_relevante_de_formularios: lista, fortalezas: lista, areas_de_crecimiento: lista,
			preguntas_llamada: lista, preguntas_formularios: lista, preguntas_evaluacion: lista
		}, required: ['id'] }
	},
	{
		name: 'agregar_nota', nivel: 'escritura',
		description: 'Agrega una nota al historial de una ficha, firmada con el nombre del bot.',
		inputSchema: { type: 'object', properties: { id: { type: 'integer' }, texto: { type: 'string' } }, required: ['id', 'texto'] }
	},
	{
		name: 'actualizar_accion', nivel: 'gestion',
		description: 'Cierra o cambia la próxima acción de una persona y carga la que sigue. Lo que había queda anotado en el historial, que solo ve el administrador. Si «responsable» es planter, el texto le llega por email en el recordatorio: escríbelo para que lo lea él y sin links.',
		inputSchema: { type: 'object', properties: {
			id: { type: 'integer' }, hecha: { type: 'boolean', description: 'true si la acción anterior se hizo; false si solo se cambia' },
			siguiente: { type: 'string', description: 'La próxima acción, hasta 300 caracteres' },
			responsable: { type: 'string', enum: ['coordinator', 'planter', 'mentor', 'evaluator', 'team'], description: 'Por defecto, coordinator (Facundo)' },
			fecha: { type: 'string', description: 'Fecha límite AAAA-MM-DD, de hoy a un año' },
			nota: { type: 'string', description: 'Cómo salió (opcional)' }
		}, required: ['id', 'siguiente', 'fecha'] }
	},
	{
		name: 'registrar_contacto', nivel: 'gestion',
		description: 'Anota en el historial un contacto que ya ocurrió (email, mensaje o reunión) y actualiza el último contacto. No envía nada.',
		inputSchema: { type: 'object', properties: {
			id: { type: 'integer' }, medio: { type: 'string', enum: ['email', 'message', 'meeting'] }, resumen: { type: 'string' },
			fecha: { type: 'string', description: 'AAAA-MM-DD; por defecto, hoy' }
		}, required: ['id', 'medio', 'resumen'] }
	},
	{
		name: 'guardar_confidencial', nivel: 'gestion',
		description: 'Agrega notas a «Confidencial» de una ficha, que lee solo el administrador. Va acá lo delicado: lo que sale del cuestionario confidencial y del financiero. No lo pongas en guardar_resumen ni en agregar_nota. Ningún bot puede leer lo guardado.',
		inputSchema: { type: 'object', properties: { id: { type: 'integer' }, notas: lista }, required: ['id', 'notas'] }
	},
	{
		name: 'proponer_decision', nivel: 'gestion',
		description: 'Deja una propuesta en «Decisiones» para que el administrador la apruebe, la edite o la descarte. No envía ni cambia nada. Úsala para todo lo que no puedes resolver solo: un email ya escrito, un cambio de próxima acción o ambos. El email sale a la dirección de la ficha. Con «decision_id» rehaces una propuesta que te pidieron cambiar.',
		inputSchema: { type: 'object', properties: {
			id: { type: 'integer', description: 'id de la persona (opcional si no tiene ficha; sin ficha no puede llevar email)' },
			decision_id: { type: 'integer', description: 'Para rehacer una propuesta pendiente' },
			titulo: { type: 'string', description: 'Qué hay que decidir, en una frase' },
			que_paso: { type: 'string', description: 'El contexto en dos o tres frases' },
			recomendacion: { type: 'string', description: 'Qué recomiendas y por qué' },
			email_asunto: { type: 'string' }, email_cuerpo: { type: 'string', description: 'Email completo, listo para enviar' },
			gmail_hilo: { type: 'string', description: 'threadId de Gmail, para contestar en la misma conversación' },
			siguiente: { type: 'string', description: 'La próxima acción si se aprueba' },
			responsable: { type: 'string', enum: ['coordinator', 'planter', 'mentor', 'evaluator', 'team'] },
			fecha: { type: 'string', description: 'Fecha límite AAAA-MM-DD de la próxima acción' },
			urgente: { type: 'boolean', description: 'Solo si no puede esperar una semana' }
		}, required: ['titulo'] }
	},
	{
		name: 'listar_decisiones', nivel: 'gestion',
		description: 'Las propuestas pendientes, con lo que el administrador pidió cambiar («pedido»), y sus últimas correcciones, para escribir mejor la próxima.',
		inputSchema: { type: 'object', properties: { solo_cambios: { type: 'boolean', description: 'Solo las que esperan que las rehagas' } } }
	},
	{
		name: 'listar_publicaciones', nivel: 'lectura',
		description: 'Publicaciones del programador de redes (Instagram y la página de Facebook): para revisar, programadas, publicadas y con error, con fecha, texto y enlace. Lo que todavía no salió trae «falta» y «alertas» (mismas imágenes, o mismo día y hora en la misma red, que otra publicación: avisan, no bloquean); lo que no está en la cola, también «lista_para_programar». Las fotos del Drive se copian solas al programar.',
		inputSchema: { type: 'object', properties: {
			estado: { type: 'string', enum: ['borrador', 'revisar', 'programada', 'publicando', 'publicada', 'error'] },
			red: { type: 'string', enum: ['instagram', 'facebook'] },
			desde: { type: 'string', description: 'Fecha AAAA-MM-DD' }, hasta: { type: 'string', description: 'Fecha AAAA-MM-DD' },
			limite: { type: 'integer', minimum: 1, maximum: 200 }
		} }
	},
	{
		name: 'avisos_programador', nivel: 'lectura',
		description: 'Lo que hay que atender en el programador de redes: publicaciones «con_error» y «atrasadas» (más de 30 minutos), con el motivo; el estado de las «conexiones» (la de Instagram se revisa una vez por día: si se cortó o está por vencer, lo dice «problema»); y lo que está en la cola con algo que falta o con alertas de duplicados. Conviene mirarla al empezar a trabajar con publicaciones.',
		inputSchema: { type: 'object', properties: {} }
	},
	{
		name: 'subir_diseno', nivel: 'escritura',
		description: 'Sube una imagen propia (una lámina de carrusel, un post o una historia diseñados en Canva o en la computadora) para usarla en crear_publicacion. Una imagen por llamada: JPEG, PNG o WebP de hasta 25 MB; para Instagram conviene 1080×1350 (4:5). Dos formas: (1) con «url», una dirección https pública de la imagen (por ejemplo la descarga que da Canva al exportar): la app la descarga y devuelve «archivo» al instante. (2) Sin «url»: devuelve «subida», un enlace de un solo uso (vence en 30 minutos) al que se manda el archivo con PUT, por ejemplo: curl -X PUT -H "Content-Type: application/octet-stream" --data-binary @lamina1.png "<subida>?nombre=lamina1.png". La respuesta de ese PUT trae «archivo». Después pasa los «archivo» en «fotos» de crear_publicacion o editar_publicacion, en el orden del carrusel.',
		inputSchema: { type: 'object', properties: {
			url: { type: 'string', description: 'Dirección https pública de la imagen (opcional)' },
			nombre: { type: 'string', description: 'Nombre corto para reconocerla en el Drive, por ejemplo «Carrusel Pascua 1» (opcional)' }
		} }
	},
	{
		name: 'crear_publicacion', nivel: 'escritura',
		description: 'Carga una publicación en el programador, en estado «Para revisar» y firmada con el nombre del bot. No se publica sola: un administrador la revisa, la aprueba y elige la hora (o el bot, con programar_publicacion, si su llave tiene el permiso y hay OK). Devuelve los «ids» y «revision»: por red, si está «lista_para_programar», qué le «falta» y las «alertas» de duplicados. En «fotos» van fotos del banco marcadas «Apta para redes» (los archivo_drive de fotos_aptas) o diseños propios subidos con subir_diseno (su «archivo»), en el orden en que se ven. Texto en español, de «tú», con el hashtag #Acts29AL.',
		inputSchema: { type: 'object', properties: {
			redes: { type: 'array', items: { type: 'string', enum: ['instagram', 'facebook'] }, description: 'Por defecto, solo Instagram' },
			tipo: { type: 'string', enum: ['post', 'carrusel', 'historia'], description: 'post: 1 foto; carrusel: de 2 a 10; historia: 1 foto' },
			texto: { type: 'string', description: 'Hasta 2200 caracteres' },
			fotos: { ...lista, description: 'archivo_drive de fotos_aptas o «archivo» de subir_diseno, en orden' },
			programada_para: { type: 'string', description: 'Fecha y hora sugerida, ISO 8601 con zona horaria, por ejemplo 2027-01-05T20:00:00-03:00 (opcional; la confirma el administrador)' }
		}, required: ['tipo', 'fotos'] }
	},
	{
		name: 'ver_publicacion', nivel: 'lectura',
		description: 'Una publicación completa: estado, fecha, quién la cargó y quién la puso en la cola, el texto en cada red y las fotos en orden, con «ver» (enlace para revisar cada imagen; si todavía está en el Drive, el enlace es temporal) y «foto» (para reordenarlas en editar_publicacion). «revision» dice, por red, si está «lista_para_programar», qué le «falta» y las «alertas» de duplicados.',
		inputSchema: { type: 'object', properties: { id: publicacion }, required: ['id'] }
	},
	{
		name: 'editar_publicacion', nivel: 'escritura',
		description: `Cambia el texto, la fecha, las fotos y su orden, el tipo o las redes de una publicación que todavía no salió. Solo cambia lo que mandas. Si estaba en la cola, sale de la cola y vuelve a «Para revisar»: hay que revisarla y programarla otra vez. ${JUNTAS} Sin el permiso para programar, solo sirve para lo que cargó esta llave y no está en la cola.`,
		inputSchema: { type: 'object', properties: {
			id: publicacion,
			texto: { type: 'string', description: 'El mismo texto para todas las redes, hasta 2200 caracteres' },
			textos: { type: 'object', description: 'Texto distinto por red', properties: { instagram: { type: 'string' }, facebook: { type: 'string' }, youtube: { type: 'string' } } },
			fotos: { ...lista, description: 'La lista completa, en orden: «foto» de ver_publicacion, archivo_drive de fotos_aptas o «archivo» de subir_diseno. Lo que no está en la lista se quita' },
			tipo: { type: 'string', enum: ['post', 'carrusel', 'reel', 'historia'] },
			redes: { type: 'array', items: { type: 'string', enum: ['instagram', 'facebook', 'youtube'] }, description: 'La lista completa de redes; las que no están se cancelan' },
			fecha: { type: 'string', description: 'Fecha y hora sugerida con zona horaria, por ejemplo 2027-01-05T20:00:00-03:00. No la programa' }
		}, required: ['id'] }
	},
	{
		name: 'programar_publicacion', nivel: 'escritura', permiso: true,
		description: `Pone en la cola una publicación (borrador, «Para revisar» o con error) para que salga SOLA y en público a la fecha y hora elegidas. También cambia la fecha de una que ya está en la cola. Copia las fotos del Drive si hace falta. ${JUNTAS} ${REGLA}`,
		inputSchema: { type: 'object', properties: {
			id: publicacion, fecha: { type: 'string', description: 'Fecha y hora futura con zona horaria, por ejemplo 2027-01-05T20:00:00-03:00 (20:00 de Uruguay)' }, confirmo
		}, required: ['id', 'fecha', 'confirmo'] }
	},
	{
		name: 'publicar_ahora', nivel: 'escritura', permiso: true,
		description: `Publica YA, en público: sale en los próximos 5 minutos y desde acá no se puede deshacer. Para elegir una fecha, usa programar_publicacion. ${JUNTAS} ${REGLA}`,
		inputSchema: { type: 'object', properties: { id: publicacion, confirmo }, required: ['id', 'confirmo'] }
	},
	{
		name: 'volver_a_borrador', nivel: 'escritura',
		description: `Saca una publicación de la cola y la deja en borrador, con su texto y sus fotos. ${JUNTAS} Si está en la cola, pide el permiso para programar.`,
		inputSchema: { type: 'object', properties: { id: publicacion }, required: ['id'] }
	},
	{
		name: 'cancelar_publicacion', nivel: 'escritura',
		description: `Cancela una publicación que todavía no salió. No se puede reactivar. ${JUNTAS} Si está en la cola, pide el permiso para programar.`,
		inputSchema: { type: 'object', properties: { id: publicacion }, required: ['id'] }
	}
];

/** La llave del encabezado «Authorization: Bearer a29_…». @param {Request} req */
export const llaveDe = (req) => (req.headers.get('authorization') ?? '').replace(/^Bearer(\s+|$)/i, '').trim();

const conectar = () => createClient(/** @type {string} */ (PUBLIC_SUPABASE_URL), /** @type {string} */ (PUBLIC_SUPABASE_PUBLISHABLE_KEY), { auth: { persistSession: false, autoRefreshToken: false } });

/**
 * Comprueba la llave antes de contestar nada. Devuelve null si sirve, o el motivo (sin mostrar la llave).
 * @param {string} llave @returns {Promise<{ estado: number, error: string } | null>}
 */
export async function problemaDeLlave(llave) {
	if (!llave) return { estado: 401, error: 'Falta la llave del bot (Authorization: Bearer a29_…).' };
	if (!/^a29_[0-9a-f]{48}$/.test(llave)) return { estado: 401, error: 'La llave del bot está mal escrita o incompleta: es «a29_» y 48 caracteres más, después de un solo «Bearer».' };
	const { data, error } = await conectar().rpc('bot_llave_estado', { p_llave: llave });
	if (error) return { estado: 503, error: 'No se pudo comprobar la llave del bot. Prueba de nuevo en un momento.' };
	if (data === 'activa') return null;
	return { estado: 401, error: data === 'revocada' ? 'La llave del bot está revocada.' : 'La llave del bot no existe.' };
}

/**
 * Ejecuta una herramienta con la llave del bot (antes, problemaDeLlave). Devuelve { ok, datos } o { ok: false, error, estado }.
 * @param {string} llave @param {string} herramienta @param {any} args
 * @param {string} [origen] dirección de la app, para armar el enlace de subida de subir_diseno
 */
export async function llamar(llave, herramienta, args, origen = 'https://app.acts29latinos.com') {
	if (!HERRAMIENTAS.some((h) => h.name === herramienta)) return { ok: false, estado: 404, error: `Herramienta desconocida: ${herramienta}` };
	const db = conectar();
	const pedir = () => db.rpc('bot_herramienta', { p_llave: llave, p_herramienta: herramienta, p_args: args ?? {} });
	let { data, error } = await pedir();
	// la base ya revisó llave, permiso, fecha y fotos: solo falta traer las fotos del Drive
	if (!error && data?.falta_copiar) {
		try { await copiarFotos(Number(args.id)); } catch (e) { return { ok: false, estado: 400, error: e instanceof Error ? e.message : String(e) }; }
		({ data, error } = await pedir());
		if (!error && data?.falta_copiar) return { ok: false, estado: 400, error: 'Quedó algún archivo sin copiar del Drive. No se programó: ábrela en la app con «Editar».' };
	}
	if (error) return { ok: false, estado: error.code === '42501' ? 403 : 400, error: error.message };
	if (herramienta === 'ver_publicacion') {
		data.fotos = await Promise.all(data.fotos.map(async (/** @type {any} */ f) => ({ ...f, ver: f.copiada
			? `${PUBLIC_SUPABASE_URL}/storage/v1/object/public/publicaciones/${f.foto}`
			: await archivo(f.foto).then((a) => String(a.thumbnailLink ?? '').replace(/=s\d+$/, '=s1440')).catch(() => '') || `https://drive.google.com/file/d/${f.foto}/view` })));
	}
	// subir_diseno: la base da un enlace de un solo uso; con «url» la app baja la imagen y la guarda ya
	if (herramienta === 'subir_diseno') {
		const d = /** @type {any} */ (data);
		const subida = `${origen}/api/v1/subida/${d.token}`;
		if (!args?.url) return { ok: true, datos: { subida, metodo: 'PUT', vence: d.vence, como: `curl -X PUT -H "Content-Type: application/octet-stream" --data-binary @archivo.png "${subida}?nombre=archivo.png"` } };
		try {
			const b = await bajarDiseno(String(args.url));
			return { ok: true, datos: await guardarDiseno({ subida: d.token, bytes: b.bytes, nombre: String(args.nombre ?? '') || b.nombre }) };
		} catch (e) { return { ok: false, estado: 400, error: e instanceof Error ? e.message : String(e) }; }
	}
	// lo que carga un bot queda «Para revisar»: se avisa al coordinador
	if (herramienta === 'crear_publicacion' && RESEND_API_KEY && RESEND_REPLY_TO) {
		const avisos = [...new Set(/** @type {any[]} */ (/** @type {any} */ (data)?.revision ?? []).flatMap((x) => [...x.falta, ...x.alertas]))];
		const texto = `Un bot cargó una publicación para revisar en el programador de redes (`+ ((/** @type {any} */ (data)?.redes ?? []).join(' y ') || 'Instagram') + `).${avisos.length ? `\n\nPara tener en cuenta:\n${avisos.map((a) => `· ${a}`).join('\n')}` : ''}\n\nRevísala, apruébala y elige la hora en https://app.acts29latinos.com/medios/programador`;
		await enviarResend({ clave: RESEND_API_KEY, from: /** @type {string} */ (RESEND_FROM), to: [RESEND_REPLY_TO], asunto: 'Publicación para revisar', texto, html: `<p>${texto.replace(/\n/g, '<br>')}</p>` }).catch(() => {});
	}
	return { ok: true, datos: data };
}
