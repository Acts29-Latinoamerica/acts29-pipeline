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
const fLargaEn = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fDiaEn = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** «July 24–25, 2026» / «July 24, 2026» @param {any} e */
export function fechasEn(e) {
	const a = D(e.start_date), b = D(e.end_date);
	if (e.start_date === e.end_date) return fLargaEn.format(a);
	if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) return `${fDiaEn.format(a)}–${b.getUTCDate()}, ${b.getUTCFullYear()}`;
	return `${fDiaEn.format(a)} – ${fLargaEn.format(b)}`;
}
/** @param {any} e */
const lugarEn = (e) => (e.venue_name ? ` It will be held at ${e.venue_name}${e.venue_address ? `, ${e.venue_address}` : ''}.` : ' I will confirm the exact venue soon.');

/** @param {string} iso @param {number} meses */
function mover(iso, meses) { const d = D(iso); d.setUTCMonth(d.getUTCMonth() + meses); return d; }

/** @param {any} e */
const lugar = (e) => (e.venue_name ? ` Será en ${e.venue_name}${e.venue_address ? `, ${e.venue_address}` : ''}.` : ' El lugar exacto te lo confirmo pronto.');

/**
 * @typedef {{ id: string, name: string, to: 'apl'|'ev', check: string, hito: number, adjunto?: string,
 *   subj: (e: any) => string, body: (e: any) => string, en: { subj: (e: any) => string, body: (e: any) => string } }} Plantilla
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

Estamos orando para que este tiempo sea de bendición para ustedes y para la iglesia. Cualquier duda, escríbeme.`,
		en: {
			subj: (e) => `Invitation to the Acts 29 in-person assessment in ${e.city}`,
			body: (e) => `Hi {nombre},

If you're receiving this email, it's because we believe you're ready for the next step: the in-person assessment for membership in Acts 29, together with your wife.

The next in-person assessment in your region will be on ${fechasEn(e)} in ${e.city}, ${e.country}.${lugarEn(e)}

It is not a test meant to disqualify anyone, nor a cold formality: it's a way to care for you, your family and the church that is about to be born.

To take part, please:

1. Finish the online application. If you have any tasks left, complete them before ${fLargaEn.format(mover(e.start_date, -1))}.
2. Plan your trip. You and your wife need to be available for both full days, so request time off or clear your schedule early. If you need help with childcare, let me know.
3. Confirm your attendance by replying to this email within the next two weeks.
4. Costs. The assessment is free. You cover travel and lodging, and we cover meals during the assessment. If any of these costs is a problem, let's talk and find a way to help.

We're praying that this time will be a blessing for you and for the church. If you have any questions, write to me.`
		}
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

En los próximos días te confirmo los horarios.`,
		en: {
			subj: (e) => `One month to go: in-person assessment details for ${e.city}`,
			body: (e) => `Hi {nombre},

The in-person assessment in ${e.city} is one month away. Here are the details so you can prepare ahead of time.

Where and when?
${fechasEn(e)}.${lugarEn(e)} I recommend arriving the day before so you start well rested.

How to prepare
1. Strategic presentation of your church plant: 15 minutes, plus 10 for questions.
2. Preaching: 20 minutes, plus 10 for conversation, on the passage we will send you.
3. There will be a coffee time with the wives, so it's important that your wife can be there both full days.

Who comes?
You and your wife, both full days. If you have a nursing baby, let me know and we'll work it out together.

What does it cost?
The assessment is free. You cover travel and lodging, and we cover meals during the assessment.

I'll confirm the schedule in the next few days.`
		}
	},
	{
		id: 'ev1', name: 'Evaluadores · 1 mes antes', to: 'ev', check: 'Comunicación con evaluadores', hito: 5,
		adjunto: 'Adjunta el paquete para evaluadores en PDF (el botón «Descargar paquete» de arriba).',
		subj: (e) => `Evaluación presencial en ${e.city}: paquete y programa`,
		body: (e) => `Hola, {nombre}:

Gracias por tu tiempo y por apartar ${fechasLargas(e).replace(/^del /, 'los días del ')} para servir como evaluador en la evaluación presencial de ${e.city}, ${e.country}.${lugar(e)}

Te adjunto el paquete para evaluadores, con el programa y una página por aplicante: un resumen, lo más relevante de sus formularios, fortalezas, áreas de crecimiento y preguntas sugeridas. Es material confidencial: por favor, no lo compartas.

Te pido leerlo con tiempo y orar por cada aplicante y su familia. Si quieres repasar cómo es una evaluación presencial, avísame y te paso el material de capacitación para evaluadores.

De parte de todo el equipo de Acts 29 América Latina, gracias por servir a la red de esta manera. Cualquier cosa que necesites, escríbeme.`,
		en: {
			subj: (e) => `In-person assessment in ${e.city}: assessor packet and schedule`,
			body: (e) => `Hi {nombre},

Thank you for your time and for setting aside ${fechasEn(e)} to serve as an assessor at the in-person assessment in ${e.city}, ${e.country}.${lugarEn(e)}

Attached is the assessor packet, with the schedule and one page per applicant: a summary, the highlights of their forms, strengths, growth areas and suggested questions. This material is confidential: please don't share it.

Please read it ahead of time and pray for each applicant and their family. If you'd like to review how an in-person assessment works, let me know and I'll send you the assessor training material.

On behalf of the whole Acts 29 Latin America team, thank you for serving the network this way. If you need anything, write to me.`
		}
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

Estamos orando por ti y por tu familia. Cualquier duda, escríbeme.`,
		en: {
			subj: (e) => `See you soon in ${e.city}`,
			body: (e) => `Hi {nombre},

We're almost there. We look forward to seeing you on ${fechasEn(e)} in ${e.city}.${lugarEn(e)}

A few reminders:
- Read the schedule and assessment information carefully so you know what to prepare.
- Prepare the 20-minute sermon on the assigned passage.
- Bring comfortable clothes and your Bible.
- You and your wife should be ready first thing on the first day; I'll confirm the exact time.
- If you have any application tasks left, finish them before the assessment.

We're praying for you and your family. If you have any questions, write to me.`
		}
	},
	{
		id: 'rep', name: 'Reporte de evaluación', to: 'apl', check: 'Reporte y condiciones', hito: 9,
		adjunto: 'Adjunta el reporte en PDF de cada aplicante. Van con copia su esposa y los evaluadores.',
		subj: () => 'Reporte de tu evaluación presencial · Acts 29',
		body: (e) => `Hola, {nombre}:

Espero que estén bien y que el Señor haya seguido animándolos y desafiándolos desde su tiempo con nosotros en ${e.city}. Gracias a los dos por su tiempo y su compromiso con el proceso de Acts 29.

Te adjunto el reporte oficial del equipo de evaluadores. Léanlo completo y con calma, y escríbeme cualquier pregunta que tengan. Al final del reporte están los datos de los evaluadores, por si quieren contactar a alguno.

Te agradecería que respondas este email para confirmar que lo recibieron.`,
		en: {
			subj: () => 'Your in-person assessment report · Acts 29',
			body: (e) => `Hi {nombre},

I hope you're both well and that the Lord has kept encouraging and challenging you since your time with us in ${e.city}. Thank you both for your time and commitment to the Acts 29 process.

Attached is the official report from the assessment team. Please read it in full and carefully, and send me any questions you have. The assessors' contact details are at the end of the report in case you'd like to reach any of them.

I'd appreciate it if you reply to this email to confirm you received it.`
		}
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
 * @param {{ cuenta?: string, to?: string[], cc?: string[], bcc?: string[], asunto: string, cuerpo: string }} m
 */
export function linkGmail({ cuenta, to = [], cc = [], bcc = [], asunto, cuerpo }) {
	// encodeURIComponent (espacios como %20): con «+» Gmail a veces muestra el signo literal
	const lista = (/** @type {string[]} */ a) => [...new Set(a.filter(Boolean).map((x) => x.trim()))].join(',');
	/** @type {[string, string][]} */
	const q = [['view', 'cm'], ['fs', '1']];
	if (cuenta) q.push(['authuser', cuenta]);
	if (lista(to)) q.push(['to', lista(to)]);
	if (lista(cc)) q.push(['cc', lista(cc)]);
	if (lista(bcc)) q.push(['bcc', lista(bcc)]);
	q.push(['su', asunto], ['body', cuerpo]);
	return 'https://mail.google.com/mail/?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}
