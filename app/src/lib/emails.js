// §8 y §9: emails tipo de las evaluaciones presenciales. Basados en las plantillas de Notion
// «Emails y Respuestas para Assessment», reescritos de «tú», en español neutro y según la guía
// de voz. La app nunca envía: abre la ventana «Redactar» de Gmail con todo completo, una por
// persona, y el coordinador revisa y envía (o guarda como borrador).

const fLarga = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fDia = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const D = (/** @type {string} */ s) => new Date(s + 'T12:00:00Z');

/** «del 24 al 25 de julio de 2026» / «el 24 de julio de 2026» @param {any} e */
export function fechasLargas(e) {
	const a = D(e.start_date), b = D(e.end_date);
	if (e.start_date === e.end_date) return `el ${fLarga.format(a)}`;
	if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) return `del ${a.getUTCDate()} al ${fLarga.format(b)}`;
	return `del ${fDia.format(a)} al ${fLarga.format(b)}`;
}
/** @param {string} iso @param {number} meses */
function mover(iso, meses) { const d = D(iso); d.setUTCMonth(d.getUTCMonth() + meses); return d; }

/** @param {any} e */
const lugar = (e) => (e.venue_name ? ` Será en ${e.venue_name}${e.venue_address ? `, ${e.venue_address}` : ''}.` : ' El lugar exacto te lo confirmo pronto.');

/**
 * @typedef {{ id: string, name: string, to: 'apl'|'ev', check: string, hito: number, adjunto?: string,
 *   subj: (e: any) => string, body: (e: any) => string }} Plantilla
 * `hito` es el índice del paso en el cronograma de la evaluación (para sugerir la que toca).
 * @type {Plantilla[]}
 */
export const PLANTILLAS = [
	{
		id: 'inv2', name: 'Invitación · 2 meses antes', to: 'apl', check: 'Comunicación con aplicantes', hito: 3,
		subj: (e) => `Invitación a la evaluación presencial de Acts 29 en ${e.city}`,
		body: (e) => `Hola, {nombre}:

Si recibes este email es porque consideramos que estás listo para el siguiente paso: la evaluación presencial para ser miembro de Acts 29, junto con tu esposa.

La próxima evaluación presencial en tu región será ${fechasLargas(e)} en ${e.city}, ${e.country}.${lugar(e)}

No es un examen para descalificar a nadie ni un trámite frío: es una forma de cuidarte a ti, a tu familia y a la iglesia que va a nacer.

Para participar te pido:

1. Terminar la aplicación en línea. Si te queda alguna tarea pendiente, complétala antes del ${fLarga.format(mover(e.start_date, -1))}.
2. Planificar el viaje. Tú y tu esposa necesitan estar disponibles los dos días completos, así que pide vacaciones o libera tu agenda con tiempo. Si necesitan ayuda con el cuidado de sus hijos, avísame.
3. Confirmar tu asistencia respondiendo este email en las próximas dos semanas.
4. Costos. La evaluación no tiene costo. Ustedes cubren el traslado y el alojamiento, y nosotros las comidas durante la evaluación. Si alguno de estos gastos es un problema, conversémoslo y buscamos juntos cómo ayudarte.

Estamos orando para que este tiempo sea de bendición para ustedes y para la iglesia. Cualquier duda, escríbeme.`
	},
	{
		id: 'apl1', name: 'Aplicantes · 1 mes antes', to: 'apl', check: 'Comunicación con aplicantes', hito: 4,
		subj: (e) => `Falta un mes: detalles de la evaluación presencial en ${e.city}`,
		body: (e) => `Hola, {nombre}:

Falta un mes para la evaluación presencial en ${e.city}. Te comparto los detalles para que puedas prepararte con tiempo.

¿Dónde y cuándo?
${fechasLargas(e).replace(/^./, (c) => c.toUpperCase())}.${lugar(e)} Te recomiendo llegar el día anterior para empezar descansado.

¿Cómo prepararte?
1. Presentación estratégica de tu plantación: 15 minutos, más 10 de preguntas.
2. Predicación: 20 minutos, más 10 de conversación, sobre el pasaje que te indicaremos.
3. Habrá un café con las esposas, por eso es importante que tu esposa pueda estar los dos días completos.

¿Quiénes vienen?
Tú y tu esposa, los dos días completos. Si tienen un bebé de pecho, avísame y vemos juntos cómo organizarnos.

¿Cuánto cuesta?
La evaluación no tiene costo. Ustedes cubren el traslado y el alojamiento, y nosotros las comidas durante la evaluación.

En los próximos días te confirmo los horarios.`
	},
	{
		id: 'ev1', name: 'Evaluadores · 1 mes antes', to: 'ev', check: 'Comunicación con evaluadores', hito: 5,
		adjunto: 'Adjunta el paquete para evaluadores en PDF (el botón «Descargar paquete» de arriba).',
		subj: (e) => `Evaluación presencial en ${e.city}: paquete y programa`,
		body: (e) => `Hola, {nombre}:

Gracias por tu tiempo y por apartar ${fechasLargas(e).replace(/^del /, 'los días del ')} para servir como evaluador en la evaluación presencial de ${e.city}, ${e.country}.${lugar(e)}

Te adjunto el paquete para evaluadores, con el programa y una página por aplicante: un resumen, lo más relevante de sus formularios, fortalezas, áreas de crecimiento y preguntas sugeridas. Es material confidencial: por favor, no lo compartas.

Te pido leerlo con tiempo y orar por cada aplicante y su familia. Si quieres repasar cómo es una evaluación presencial, avísame y te paso el material de capacitación para evaluadores.

De parte de todo el equipo de Acts 29 América Latina, gracias por servir a la red de esta manera. Cualquier cosa que necesites, escríbeme.`
	},
	{
		id: 'sem', name: 'Recordatorio · semanas antes', to: 'apl', check: 'Comunicación con aplicantes', hito: 6,
		subj: (e) => `Nos vemos pronto en ${e.city}`,
		body: (e) => `Hola, {nombre}:

Ya casi estamos. Te esperamos ${fechasLargas(e)} en ${e.city}.${lugar(e)}

Algunos recordatorios:
- Lee con calma el horario y la información de la evaluación, para saber qué preparar.
- Prepara la predicación de 20 minutos sobre el pasaje indicado.
- Trae ropa cómoda y tu Biblia.
- Tú y tu esposa deben estar listos a primera hora del primer día; te confirmo el horario exacto.
- Si te queda alguna tarea de la aplicación, termínala antes de la evaluación.

Estamos orando por ti y por tu familia. Cualquier duda, escríbeme.`
	},
	{
		id: 'rep', name: 'Reporte de evaluación', to: 'apl', check: 'Reporte y condiciones', hito: 9,
		adjunto: 'Adjunta el reporte en PDF de cada aplicante. Van con copia su esposa y los evaluadores.',
		subj: () => 'Reporte de tu evaluación presencial · Acts 29',
		body: (e) => `Hola, {nombre}:

Espero que estén bien y que el Señor haya seguido animándolos y desafiándolos desde su tiempo con nosotros en ${e.city}. Gracias a los dos por su tiempo y su compromiso con el proceso de Acts 29.

Te adjunto el reporte oficial del equipo de evaluadores. Léanlo completo y con calma, y escríbeme cualquier pregunta que tengan. Al final del reporte están los datos de los evaluadores, por si quieren contactar a alguno.

Te agradecería que respondas este email para confirmar que lo recibieron.`
	}
];

/** @param {{ name?: string | null, title?: string | null }} yo */
export function firma(yo) {
	return `\n\nUn abrazo,\n${yo.name || 'Facundo Luzardo'}\n${yo.title || 'Coordinador de Evaluaciones'} · Acts 29 América Latina`;
}

/**
 * La plantilla que toca según el cronograma: la primera sin marcar cuyo paso no pasó hace más de 30 días.
 * @param {string[]} fechasHitos fechas ISO del cronograma (mismo orden que en la pantalla)
 * @param {Record<string, string>} enviados id → fecha en que se marcó como enviada
 * @param {string} hoy ISO
 */
export function sugerida(fechasHitos, enviados, hoy) {
	const limite = new Date(D(hoy).getTime() - 30 * 864e5).toISOString().slice(0, 10);
	const orden = [...PLANTILLAS].sort((a, b) => a.hito - b.hito);
	return (orden.find((t) => !enviados[t.id] && (fechasHitos[t.hito] ?? '') >= limite)
		?? orden.find((t) => !enviados[t.id]) ?? orden[0]).id;
}

/** Primer nombre para el saludo: sin «Pr.» ni «Pastor». @param {string} n */
export const primerNombre = (n) => String(n ?? '').replace(/^(pr|pastor|pra|rev)\.?\s+/i, '').trim().split(/\s+/)[0] ?? '';

/**
 * Link a la ventana «Redactar» de Gmail, en la cuenta indicada.
 * @param {{ cuenta?: string, to?: string[], cc?: string[], asunto: string, cuerpo: string }} m
 */
export function linkGmail({ cuenta, to = [], cc = [], asunto, cuerpo }) {
	// encodeURIComponent (espacios como %20): con «+» Gmail a veces muestra el signo literal
	const lista = (/** @type {string[]} */ a) => [...new Set(a.filter(Boolean).map((x) => x.trim()))].join(',');
	/** @type {[string, string][]} */
	const q = [['view', 'cm'], ['fs', '1']];
	if (cuenta) q.push(['authuser', cuenta]);
	if (lista(to)) q.push(['to', lista(to)]);
	if (lista(cc)) q.push(['cc', lista(cc)]);
	q.push(['su', asunto], ['body', cuerpo]);
	return 'https://mail.google.com/mail/?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}
