// §8: emails tipo que se mandan desde la ficha de una persona. Basados en las plantillas de Notion
// «Emails y Respuestas para Assessment» (Antes, Progreso, Aplicantes, Red Flag y Recibimiento de
// miembro), reescritos de «tú», en español neutro, según marca/guia-de-voz.md, y con versión en inglés.
// Las de evaluaciones presenciales están en emails.js. «{nombre}» se reemplaza al crear cada email.
// Las del grupo «Red flag» son respuestas para situaciones delicadas: solo las ve el equipo.

export const LINKS = {
	agenda: 'https://calendar.notion.so/meet/facundoluzardo/reuniones',
	portal: 'https://plant.acts29.com', // portal nuevo: se entra con una invitación (22 dic 2026)
	video: 'https://youtu.be/tGqg3Vbn_Fk',
	pacto: 'https://forms.gle/oc2xbhwDtZyxSTKp9',
	redes: 'https://docs.google.com/forms/d/e/1FAIpQLSc4fm2Gk-8p3q4XTgFWf0-f7RlpHjLaWYgvCxiT_d0zaOZpmA/viewform',
	recursosIglesia: 'https://drive.google.com/drive/folders/1QfsTkchtPakqJLn21XAtHCaLcGKY3KnC?usp=sharing',
	distintivaLiderazgo: 'https://drive.google.com/file/d/1H6p8jI42viL4SXiqyG8nlOxuya6NccTB/view?usp=sharing',
	soberania: 'https://www.dropbox.com/s/eou5zj3t33m1gw6/Quien%20es%20A29%20-%20Soberan%C3%ADa%20de%20Dios.pdf?dl=0',
	competencias: 'https://www.acts29.com/competencies/?lang=es',
	competenciasEn: 'https://www.acts29.com/competencies/',
	pureza: 'https://www.coalicionporelevangelio.org/articulo/corre-viento-del-pecado-sexual/',
	encontrar: 'https://www.acts29.com/find-a-church/'
};

export const GRUPOS = /** @type {const} */ ({
	antes: 'Antes de aplicar',
	progreso: 'Progreso',
	aplicantes: 'Aplicantes',
	redflag: 'Red flag · solo equipo',
	bienvenida: 'Bienvenida'
});

/**
 * @typedef {{ nombre: string, iglesia: string, ciudad: string, pais: string, conyuge: string, evaluacion: string }} Ctx
 * @typedef {{ subj: (c: Ctx) => string, body: (c: Ctx) => string }} Texto
 * @typedef {{ id: string, grupo: keyof typeof GRUPOS, name: string, nameEn: string, to: 'persona'|'evaluadores',
 *   ccConyuge?: boolean, bcc?: string[], nota?: string, etapas?: string[], es: Texto, en: Texto }} PlantillaFicha
 * `etapas`: en qué etapas se sugiere primero (solo ordena la lista; todas se pueden usar siempre).
 * @type {PlantillaFicha[]}
 */
export const PLANTILLAS_FICHA = [
	// ---------- Antes ----------
	{
		id: 'interes', grupo: 'antes', name: 'Interesados en Acts 29', nameEn: 'Interested in Acts 29', to: 'persona', etapas: ['rec', 'ent'],
		nota: 'Cuando conteste, invítalo desde el portal (Usuarios › Invitar). Si es plantador, déjalo en Reclutamiento. Puedes adjuntar el PDF con la información de Acts 29.',
		es: {
			subj: () => 'Acts 29 América Latina: cómo acompañamos a los plantadores',
			body: () => `Hola, {nombre}:

Qué alegría saber de ti. Te escribo para contarte un poco más de Acts 29 y de cómo acompañamos a quienes sienten el llamado a plantar.

¿Por qué ser parte de una red?
Plantar una iglesia es hermoso y también es duro. Acts 29 es una familia de iglesias que plantan iglesias: acompañamos a la iglesia local mientras identifica, forma y envía plantadores, para que nazcan iglesias sanas que a su vez planten otras. Ese camino empieza con la evaluación, que no es un examen para descalificar a nadie, sino una forma de cuidar al plantador, a su familia y a la iglesia que va a nacer.

Lo que encuentras en la red:
1. Comunidad: pastores e iglesias de casi 50 países con quienes caminar, pedir consejo y orar. Nadie planta solo.
2. Formación: cohorts, residencias, retiros y conferencias para cada etapa de la plantación.
3. Cuidado: acompañamiento de pastores con experiencia, apoyo para las esposas y espacios de descanso y renovación.

¿Es Acts 29 para ti?
- Buscas un lugar al que pertenecer mientras plantas: no quieres plantar solo.
- Estás de acuerdo con nuestras convicciones teológicas y misionales.
- Quieres sumarte a un esfuerzo mundial para plantar iglesias que den a conocer a Jesús.

Si es así, respóndeme este email y cuéntame cuál es tu caso:
- Plantador de iglesias: tienes 28 años o más, plantas en los próximos 18 meses y tu iglesia local te respalda.
- Iglesia existente que quiere unirse a la red.

Con eso te mando la invitación a nuestro portal, donde se hace la aplicación.

Te dejo también un video con la visión de Acts 29: ${LINKS.video}

Si quieres que conversemos antes, elige un horario aquí: ${LINKS.agenda}`
		},
		en: {
			subj: () => 'Acts 29 Latin America: how we walk with church planters',
			body: () => `Hi {nombre},

It's great to hear from you. I'm writing to tell you a bit more about Acts 29 and how we walk with those who sense a call to plant.

Why join a network?
Planting a church is beautiful, and it is also hard. Acts 29 is a family of church-planting churches: we come alongside the local church as it identifies, trains and sends planters, so that healthy churches are born and go on to plant others. That journey starts with assessment, which is not a test meant to disqualify anyone but a way to care for the planter, his family and the church that is about to be born.

What you'll find in the network:
1. Community: pastors and churches in nearly 50 countries to walk with, seek counsel from and pray with. No one plants alone.
2. Training: cohorts, residencies, retreats and conferences for every stage of planting.
3. Care: experienced pastors who walk with you, support for wives, and spaces for rest and renewal.

Is Acts 29 for you?
- You're looking for a place to belong while you plant: you don't want to plant alone.
- You agree with our theological and missional convictions.
- You want to join a global effort to plant churches that make Jesus known.

If so, reply to this email and tell me which one fits you:
- Church planter: 28 or older, planting within 18 months, affirmed by your local church.
- Existing church that wants to join the network.

With that, I'll send you an invitation to our portal, where the application takes place.

Here is a short video on the vision of Acts 29: ${LINKS.video}

If you'd like to talk first, pick a time here: ${LINKS.agenda}`
		}
	},
	// ---------- Progreso ----------
	{
		id: 'solicitud', grupo: 'progreso', name: 'Recibimos tu solicitud inicial', nameEn: 'Initial application received', to: 'persona', etapas: ['ass'],
		es: {
			subj: () => 'Recibimos tu solicitud inicial a Acts 29',
			body: () => `Hola, {nombre}:

Gracias por completar la solicitud inicial a Acts 29. Soy el coordinador de evaluaciones para América Latina y voy a acompañarte en cada fase del proceso.

Los emails automáticos de la plataforma de aplicación son solo avisos: si los respondes, la respuesta no me llega. Para cualquier duda o para responder algo que te pregunte, escríbeme directamente a este email.

Si tienes preguntas sobre Acts 29 o sobre el proceso de evaluación, cuéntame. Estamos orando por ti y por tu familia.`
		},
		en: {
			subj: () => 'We received your initial application to Acts 29',
			body: () => `Hi {nombre},

Thank you for completing the initial application to Acts 29. I'm the assessment coordinator for Latin America, and I'll walk with you through each phase of the process.

The automatic emails from the application platform are only notifications: if you reply to them, I won't get your answer. For any question, or to reply to something I ask you, write to me directly at this email address.

If you have questions about Acts 29 or the assessment process, let me know. We're praying for you and your family.`
		}
	},
	{
		id: 'acceso', grupo: 'progreso', name: 'Tu acceso a la app', nameEn: 'Your access to the app', to: 'persona', etapas: ['rec', 'ent', 'ass', 'c1', 'c2'],
		nota: 'Antes, invítalo desde «Lo que ve en la app» para que su email tenga acceso.',
		es: {
			subj: () => 'Sigue tu proceso en la app de Acts 29 América Latina',
			body: () => `Hola, {nombre}:

Desde ahora puedes seguir tu proceso con Acts 29 en nuestra app. Ahí vas a ver en qué etapa estás, cuál es tu próximo paso y para cuándo, el estado de tus formularios y los documentos que te pidamos. También puedes escribirme por ahí y agendar una reunión conmigo.

Entra aquí: https://app.acts29latinos.com

Usa este mismo email: puedes entrar con tu cuenta de Google o pedir un link que te llega por email. No hace falta contraseña.

Cualquier duda, escríbeme.`
		},
		en: {
			subj: () => 'Follow your process in the Acts 29 Latin America app',
			body: () => `Hi {nombre},

From now on you can follow your Acts 29 process in our app. There you'll see which stage you're in, your next step and its due date, the status of your forms and any documents we ask for. You can also message me there and schedule a meeting with me.

Log in here: https://app.acts29latinos.com

Use this same email address: you can sign in with your Google account or request a link sent to your email. No password needed.

If you have any questions, write to me.`
		}
	},
	{
		id: 'zoom', grupo: 'progreso', name: 'Invitación a una llamada', nameEn: 'Invitation to a call', to: 'persona', etapas: ['rec', 'ent', 'ass'],
		es: {
			subj: () => '¿Conversamos esta semana?',
			body: () => `Hola, {nombre}:

¿Tendrías un tiempo esta semana para conversar por videollamada? Me gustaría conocerte mejor y ver juntos los próximos pasos del proceso.

Puedes elegir el horario que te quede mejor aquí: ${LINKS.agenda}

¡Gracias!`
		},
		en: {
			subj: () => 'Can we talk this week?',
			body: () => `Hi {nombre},

Would you have some time this week for a video call? I'd like to get to know you better and look at the next steps of the process together.

You can pick the time that works best for you here: ${LINKS.agenda}

Thanks!`
		}
	},
	{
		id: 'fase3', grupo: 'progreso', name: 'Paso a Condiciones / Cohort 1', nameEn: 'Moving to Conditions / Cohort 1', to: 'persona', ccConyuge: true, etapas: ['c1'],
		es: {
			subj: () => 'Siguiente paso: condiciones y Cohort 1',
			body: () => `Hola, {nombre}:

¡Qué alegría! Pasaste a la etapa de condiciones y Cohort 1 en Acts 29. Damos gracias a Dios por lo que está haciendo en tu vida y en tu familia.

En esta etapa vas a trabajar en las condiciones que surgieron de la evaluación presencial. Tienes 12 meses para completarlas; en ese momento revisamos juntos el avance. Si las terminas antes y ya cuentas con el núcleo de adultos comprometidos que se pide, puedes solicitar la membresía antes.

Mantenme al tanto, a mí y a tu mentor, de cómo vas avanzando con cada condición. No caminas solo: estamos para ayudarte.`
		},
		en: {
			subj: () => 'Next step: conditions and Cohort 1',
			body: () => `Hi {nombre},

What joy! You've moved into the conditions and Cohort 1 stage in Acts 29. We thank God for what he is doing in your life and your family.

In this stage you'll work on the conditions that came out of the in-person assessment. You have 12 months to complete them; at that point we'll review your progress together. If you finish earlier and already have the required core of committed adults, you can apply for membership sooner.

Please keep me and your mentor updated on how you're progressing with each condition. You don't walk alone: we're here to help.`
		}
	},
	// ---------- Aplicantes ----------
	{
		id: 'seguir', grupo: 'aplicantes', name: 'Seguir con la aplicación', nameEn: 'Keep going with the application', to: 'persona', etapas: ['ass'],
		es: {
			subj: () => '¿Cómo vas con la aplicación a Acts 29?',
			body: () => `Hola, {nombre}:

Te escribo para saber cómo vas con la aplicación. Vi que todavía quedan algunas tareas pendientes en el portal: ${LINKS.portal}

Cuando puedas, entra y sigue con las que faltan: cada una nos ayuda a conocerte mejor a ti, a tu familia y a la iglesia que quieres plantar. Si algo te está trabando o tienes alguna duda, cuéntame y lo resolvemos juntos.

Si te sirve conversar, elige un horario aquí: ${LINKS.agenda}`
		},
		en: {
			subj: () => 'How is your Acts 29 application going?',
			body: () => `Hi {nombre},

I'm writing to see how your application is going. I noticed there are still a few tasks pending in the portal: ${LINKS.portal}

Whenever you can, log in and keep going with the ones left: each one helps us get to know you, your family and the church you want to plant. If something is holding you up or you have any questions, let me know and we'll sort it out together.

If it helps to talk, pick a time here: ${LINKS.agenda}`
		}
	},
	{
		id: 'condiciones', grupo: 'aplicantes', name: 'Condiciones terminadas (a evaluadores)', nameEn: 'Conditions completed (to assessors)', to: 'evaluadores', etapas: ['c1'],
		nota: 'Va a los evaluadores de su última evaluación presencial. Adjunta el documento con las condiciones cumplidas. Cuando aprueben, mándale el formulario de pacto (plantilla «Bienvenida a Acts 29»).',
		es: {
			subj: (c) => `Membresía de ${c.nombre}: condiciones cumplidas`,
			body: (c) => `Hola, {nombre}:

${c.nombre}${c.ciudad ? `, de ${c.ciudad}` : ''}, a quien evaluamos ${c.evaluacion || 'en la evaluación presencial'}, solicita su membresía en Acts 29. Tenía condiciones para cumplir antes de ser miembro, y en el documento adjunto puedes ver cómo las cumplió. Por favor, léelo con atención para confirmar que el cumplimiento es satisfactorio.

Siguiente paso: responde este email a favor o en contra de su membresía.

Gracias por tu tiempo y por servir a la plantación de más y mejores iglesias.`
		},
		en: {
			subj: (c) => `${c.nombre}'s membership: conditions completed`,
			body: (c) => `Hi {nombre},

${c.nombre}${c.ciudad ? `, from ${c.ciudad}` : ''}, whom we assessed ${c.evaluacion || 'at the in-person assessment'}, is applying for membership in Acts 29. He had conditions to complete before becoming a member, and the attached document shows how he completed them. Please read it carefully to confirm that they have been satisfactorily met.

Next step: reply to this email for or against his membership.

Thank you for your time and for serving the planting of more and better churches.`
		}
	},
	// ---------- Red flag (solo equipo) ----------
	{
		id: 'rf-igualitario', grupo: 'redflag', name: 'Liderazgo igualitario', nameEn: 'Egalitarian leadership', to: 'persona', etapas: ['ass'],
		nota: 'Revisa el número de pregunta antes de enviar.',
		es: {
			subj: () => 'Sobre tu solicitud inicial a Acts 29',
			body: () => `Hola, {nombre}:

Gracias por completar la solicitud inicial a Acts 29. Al revisarla vi una respuesta que no coincide con una de las convicciones de nuestra red.

En la pregunta sobre quién puede ser pastor o anciano, marcaste la opción igualitaria: que tanto hombres como mujeres pueden ocupar ese cargo.

Las iglesias de Acts 29 sostenemos un liderazgo complementario: creemos que hombres y mujeres tienen igual dignidad y valor ante Dios, y que el cargo de anciano o pastor lo ocupan hombres. Aquí puedes leer nuestra convicción sobre el tema: ${LINKS.distintivaLiderazgo}

Por eso, por ahora no podemos seguir adelante con tu solicitud. Si marcaste esa opción por error, avísame y la revisamos juntos.

Cualquier duda, estoy para servirte.`
		},
		en: {
			subj: () => 'About your initial application to Acts 29',
			body: () => `Hi {nombre},

Thank you for completing the initial application to Acts 29. As I reviewed it, I saw an answer that doesn't match one of our network's convictions.

On the question about who can serve as pastor or elder, you chose the egalitarian option: that both men and women can hold that office.

Acts 29 churches hold to complementarian leadership: we believe men and women are equal in dignity and worth before God, and that the office of elder or pastor is held by men. You can read our conviction on this here: ${LINKS.distintivaLiderazgo}

For that reason, we can't move forward with your application for now. If you chose that option by mistake, let me know and we'll review it together.

If you have any questions, I'm here to help.`
		}
	},
	{
		id: 'rf-soteriologia', grupo: 'redflag', name: 'Predestinación y orden de la salvación', nameEn: 'Predestination and order of salvation', to: 'persona', etapas: ['ass'],
		nota: 'Ajusta el número de pregunta y los recursos antes de enviar.',
		es: {
			subj: () => 'Algunas aclaraciones sobre tus respuestas',
			body: () => `Hola, {nombre}:

Gracias por tus respuestas. Te escribo para aclarar algunos puntos de la tarea teológica. Si necesitas cambiar tus respuestas, puedes hacerlo directamente en el formulario; si quieres comentarme algo, respóndeme este email.

1. Predestinación. Tu respuesta va en buena dirección, pero hay una parte que no coincide del todo con una de las convicciones centrales de Acts 29: la soberanía de Dios en la salvación. Creemos que Dios es completamente soberano al salvar, y que por gracia lleva al pecador a creer en él; el mérito no está en la decisión del hombre (Efesios 2:4-10 NBLA). Te recomiendo leer «Escogidos por Dios», de R. C. Sproul, que explica muy bien esta convicción. También puedes ver este documento: ${LINKS.soberania}

2. Orden de la salvación (ordo salutis). Te pido leer los capítulos 32 a 43 de la «Teología sistemática» de Wayne Grudem y volver a responder esa pregunta. Si después de leer sigues pensando lo mismo, cuéntamelo y lo conversamos.

Creo que con estas lecturas vas a poder responder de nuevo toda esa sección. Cualquier duda, estoy para servirte.`
		},
		en: {
			subj: () => 'A few clarifications on your answers',
			body: () => `Hi {nombre},

Thank you for your answers. I'm writing to clarify a few points in the theology assignment. If you need to change your answers, you can do it directly in the form; if you want to comment on anything, just reply to this email.

1. Predestination. Your answer is heading in a good direction, but one part doesn't fully match one of the core convictions of Acts 29: God's sovereignty in salvation. We believe God is completely sovereign in saving, and that by grace he brings the sinner to believe in him; the merit is not in man's decision (Ephesians 2:4-10). I recommend reading "Chosen by God" by R. C. Sproul, which explains this conviction very well. You can also look at this document: ${LINKS.soberania}

2. Order of salvation (ordo salutis). Please read chapters 32 to 43 of Wayne Grudem's "Systematic Theology" and answer that question again. If after reading you still think the same, let me know and we'll talk about it.

I think these readings will help you answer that whole section again. If you have any questions, I'm here to help.`
		}
	},
	{
		id: 'rf-teologia', grupo: 'redflag', name: 'Respuestas con poca profundidad teológica', nameEn: 'Answers lacking theological depth', to: 'persona', etapas: ['ass'],
		es: {
			subj: () => 'Tus respuestas teológicas: te pido revisarlas',
			body: () => `Hola, {nombre}:

Gracias por tu tiempo con los formularios. Te pido estudiar un poco más tus respuestas teológicas y volver a responderlas con más profundidad.

Plantar una iglesia es una tarea teológica. En la Gran Comisión, Jesús manda hacer discípulos enseñándoles a guardar todo lo que él mandó (Mateo 28:18-20 NBLA). Por eso en Acts 29 pedimos a todos los aplicantes claridad teológica: manejar las Escrituras con claridad para equipar a la iglesia, proteger a la iglesia de la falsa doctrina y comunicar el evangelio con fidelidad. Puedes ver las competencias que buscamos en un plantador aquí: ${LINKS.competencias}

En la mayoría de tus respuestas falta un orden más sistemático y el respaldo de las Escrituras. Además, te pido no copiar textos de libros o de internet sin citar la fuente, sobre todo en lo que cree tu iglesia. Lo que queremos es conocerlos a ustedes y lo que creen, con sus propias palabras.

Revisa cada respuesta según lo que tu iglesia cree a la luz de la Biblia. Si necesitas recursos para estudiar algún tema, avísame y con gusto te recomiendo material.

Gracias, y quedo atento a tu respuesta.`
		},
		en: {
			subj: () => 'Your theology answers: please review them',
			body: () => `Hi {nombre},

Thank you for your time on the forms. I'd like to ask you to study your theology answers a bit more and answer them again with more depth.

Planting a church is a theological task. In the Great Commission, Jesus commands us to make disciples, teaching them to observe all that he commanded (Matthew 28:18-20). That's why Acts 29 asks every applicant for theological clarity: handling the Scriptures clearly to equip the church, protecting the church from false doctrine and communicating the gospel faithfully. You can see the competencies we look for in a planter here: ${LINKS.competenciasEn}

Most of your answers need a more systematic structure and support from Scripture. Also, please don't copy text from books or the internet without citing the source, especially regarding what your church believes. What we want is to get to know you and what you believe, in your own words.

Please review each answer according to what your church believes in light of the Bible. If you need resources to study any topic, let me know and I'll gladly recommend material.

Thank you, and I look forward to your reply.`
		}
	},
	{
		id: 'rf-prematuro', grupo: 'redflag', name: 'Solicitud prematura', nameEn: 'Premature application', to: 'persona', etapas: ['rec', 'ent', 'ass'],
		es: {
			subj: () => 'Sobre tu solicitud a Acts 29',
			body: () => `Hola, {nombre}:

Gracias por completar la solicitud inicial a Acts 29. Al leerla, me parece que es un poco pronto para avanzar con el proceso, porque todavía estás discerniendo si Dios te llama específicamente a plantar una iglesia.

Pedimos que la solicitud la complete quien tiene confianza en que Dios lo está llamando a plantar en los próximos 12 meses. El llamado a plantar no se descubre a solas: te animo a seguir discerniéndolo con tu pastor, a involucrarte en una plantación o en una iglesia comprometida con plantar, y a pasar un tiempo acompañado por un plantador con experiencia.

Cuando tengas más claridad, nos encantará retomar la conversación. Si tienes cualquier pregunta, escríbeme.`
		},
		en: {
			subj: () => 'About your application to Acts 29',
			body: () => `Hi {nombre},

Thank you for completing the initial application to Acts 29. As I read it, it seems a little early to move forward with the process, because you're still discerning whether God is specifically calling you to plant a church.

We ask that the application be completed by those who are confident God is calling them to plant within the next 12 months. The call to plant isn't discovered alone: I encourage you to keep discerning it with your pastor, to get involved in a church plant or a church committed to planting, and to spend some time being mentored by an experienced planter.

When you have more clarity, we'd love to pick up the conversation again. If you have any questions, write to me.`
		}
	},
	{
		id: 'rf-soltero', grupo: 'redflag', name: 'Preguntas para aplicantes solteros', nameEn: 'Questions for single applicants', to: 'persona', etapas: ['ass'],
		es: {
			subj: () => 'Algunas preguntas más para tu aplicación',
			body: () => `Hola, {nombre}:

Gracias por avanzar con la aplicación. Como eres soltero, te pido responder algunas preguntas adicionales. Puedes responderlas en este mismo email.

1. ¿Estuviste casado antes? Si es así, ¿qué circunstancias hacen que hoy estés soltero?
2. ¿Cómo ves a futuro el noviazgo y el matrimonio? ¿Tienes un deseo claro de seguir soltero o de casarte? Explícalo.
3. ¿Cómo confías en la soberanía de Dios en esta área de tu vida?
4. ¿Cómo cuidas la pureza sexual? ¿Qué rendición de cuentas tienes con tu autoridad espiritual más cercana?
5. Más allá de una novia, ¿cómo es tu vida de relaciones? ¿Cuántos buenos amigos tienes (hombres, mujeres, solteros, casados)?
6. ¿Cómo usas tu tiempo libre? ¿Cuáles son tus pasatiempos e intereses?
7. ¿Hay otros hombres en tu vida que te ayuden a rendir cuentas y que puedan liderar contigo en la iglesia? Si es así, cuéntanos de esas relaciones.
8. ¿Tienes hijos? Si es así, escribe sus nombres y edades, cuál es el acuerdo de custodia y cómo los cuidas y provees para ellos en lo espiritual, lo físico y lo emocional.

Gracias por tu sinceridad. Cualquier duda, escríbeme.`
		},
		en: {
			subj: () => 'A few more questions for your application',
			body: () => `Hi {nombre},

Thank you for moving forward with your application. Since you're single, I'd like to ask you a few additional questions. You can answer them by replying to this email.

1. Have you been married before? If so, what circumstances mean you are single today?
2. How do you see dating and marriage in the future? Do you have a clear desire to remain single or to marry? Please explain.
3. How do you trust God's sovereignty in this area of your life?
4. How do you guard sexual purity? What accountability do you have with your closest spiritual authority?
5. Apart from a girlfriend, what are your relationships like? How many good friends do you have (men, women, single, married)?
6. How do you use your free time? What are your hobbies and interests?
7. Are there other men in your life who hold you accountable and could lead alongside you in the church? If so, tell us about those relationships.
8. Do you have children? If so, write their names and ages, the custody arrangement, and how you care and provide for them spiritually, physically and emotionally.

Thank you for your honesty. If you have any questions, write to me.`
		}
	},
	{
		id: 'rf-pornografia', grupo: 'redflag', name: 'Lucha con la pornografía', nameEn: 'Struggle with pornography', to: 'persona', etapas: ['ass'],
		es: {
			subj: () => 'Preguntas de seguimiento: matrimonio y familia',
			body: () => `Hola, {nombre}:

Gracias por tu sinceridad en la tarea de matrimonio y familia. Contaste que recientemente luchaste con la pornografía. Para todos los aplicantes en esa situación, pedimos responder algunas preguntas que nos ayudan a entender mejor dónde estás tú y cómo está tu matrimonio.

Sabemos que Jesús perdona y redime, y nos alegra ver que el evangelio está trayendo perdón y reconciliación a tu matrimonio. Te pido disculpas si estas preguntas traen a la memoria momentos difíciles para ustedes dos; las hacemos porque cuidamos mucho la salud de los matrimonios de quienes van a liderar una iglesia.

Lo que pasó:
1. ¿Qué estaba pasando en esa etapa que te llevó a ver pornografía?
2. ¿Cuándo pasó? ¿Fueron varias veces o una caída aislada?
3. ¿Cuánto tiempo pasó hasta que lo confesaste a tu esposa? ¿Lo confesaste antes de que otros lo descubrieran?

Después de confesarlo:
4. ¿Dejaste de hacerlo de inmediato o poco a poco?
5. ¿Tenías un cargo de liderazgo en la iglesia cuando ocurrió? ¿Cuál?
6. ¿Cómo mostraste arrepentimiento?
7. ¿Qué hiciste o estás haciendo para buscar la reconciliación con tu esposa?
8. ¿Buscaron consejería bíblica para su matrimonio? Si no, ¿por qué? Si sí, ¿con quién y cuáles fueron los resultados?
9. ¿Cuánto se recuperaron la confianza y el amor en el matrimonio? (Idealmente, que responda tu esposa.)

Comparte cualquier otra información que nos ayude a decidir los próximos pasos.

Tarea: elige un recurso sobre el tema (un libro, un artículo o una predicación) y escribe un resumen de 1 o 2 páginas sobre cómo te ayuda a pelear esta batalla. Por ejemplo: ${LINKS.pureza}

Nuestro deseo es ver la obra del evangelio en esta área y que, como anciano y plantador, seas «irreprensible» (1 Timoteo 3:2 NBLA) durante mucho tiempo. Estamos orando por ustedes.`
		},
		en: {
			subj: () => 'Follow-up questions: marriage and family',
			body: () => `Hi {nombre},

Thank you for your honesty in the marriage and family assignment. You shared that you've recently struggled with pornography. For every applicant in that situation, we ask a few questions that help us better understand where you are and how your marriage is doing.

We know that Jesus forgives and redeems, and we're glad to see the gospel bringing forgiveness and reconciliation to your marriage. I'm sorry if these questions bring back hard moments for the two of you; we ask them because we care deeply about the health of the marriages of those who will lead a church.

What happened:
1. What was going on in that season that led you to view pornography?
2. When did it happen? Was it several times or an isolated fall?
3. How long until you confessed it to your wife? Did you confess before others found out?

After confessing:
4. Did you stop right away or gradually?
5. Were you in a leadership role in the church when it happened? Which one?
6. How did you show repentance?
7. What have you done, or are you doing, to seek reconciliation with your wife?
8. Did you seek biblical counseling for your marriage? If not, why not? If so, with whom, and what were the results?
9. How much have trust and love been restored in your marriage? (Ideally, your wife answers this one.)

Share any other information that would help us decide on next steps.

Assignment: choose one resource on this topic (a book, an article or a sermon) and write a 1–2 page summary of how it helps you fight this battle.

Our desire is to see the gospel at work in this area and for you, as an elder and planter, to be "above reproach" (1 Timothy 3:2) over a long period of time. We're praying for you both.`
		}
	},
	{
		id: 'rf-financiamiento', grupo: 'redflag', name: 'Expectativa de financiamiento', nameEn: 'Funding expectations', to: 'persona', etapas: ['rec', 'ent', 'ass'],
		es: {
			subj: () => 'Una aclaración sobre el apoyo económico',
			body: () => `Hola, {nombre}:

Por tu respuesta sobre el financiamiento, quería aclararte algo importante.

Acts 29 es una red relacional. Te ofrece una familia de pastores en todo el mundo, entrenamiento, acompañamiento y cuidado. La red como tal no da apoyo económico a los plantadores. El apoyo económico, cuando llega, viene de otras iglesias de la red que deciden sumarse a una plantación, y eso depende mucho de las relaciones: participar en los encuentros y conferencias, conocer a otros pastores y trabajar en red con ellos.

Muchas plantaciones de la red han sido muy bendecidas por el apoyo de otras iglesias de esta manera. Si quieres, conversamos cómo empezar a construir esas relaciones.`
		},
		en: {
			subj: () => 'A clarification about financial support',
			body: () => `Hi {nombre},

Based on your answer about funding, I wanted to clarify something important.

Acts 29 is a relational network. It offers you a family of pastors around the world, training, coaching and care. The network itself does not provide financial support to planters. Financial support, when it comes, comes from other churches in the network that choose to partner with a plant, and that depends a lot on relationships: taking part in gatherings and conferences, getting to know other pastors and networking with them.

Many plants in the network have been greatly blessed by other churches' support in this way. If you'd like, we can talk about how to start building those relationships.`
		}
	},
	// ---------- Bienvenida ----------
	{
		id: 'bienvenida', grupo: 'bienvenida', name: 'Bienvenida a Acts 29', nameEn: 'Welcome to Acts 29', to: 'persona', ccConyuge: true, bcc: ['website@acts29.com'], etapas: ['c1', 'c2'],
		nota: 'Va con copia oculta a website@acts29.com. Adjunta el archivo con los referentes de su región.',
		es: {
			subj: () => '¡Bienvenidos a Acts 29!',
			body: (c) => `Hola, {nombre}${c.conyuge ? ` y ${c.conyuge}` : ''}:

Con mucha alegría les damos la bienvenida a la familia de Acts 29${c.iglesia ? ` a ustedes y a ${c.iglesia}` : ''}. Cumplieron todos los requisitos y sus evaluadores los aprobaron oficialmente.

Vemos al Señor obrando${c.ciudad ? ` en ${c.ciudad}` : ''} y nos alegra asociarnos con ustedes para ver más y mejores iglesias plantadas. Pronto su iglesia va a aparecer en el buscador de iglesias de Acts 29 (${LINKS.encontrar}), y vamos a anunciar su llegada en las redes de Acts 29 América Latina con su foto y la de su iglesia.

Pasos finales:
1. Completar el formulario de pacto y membresía: ${LINKS.pacto}
2. Completar el formulario para el anuncio en redes: ${LINKS.redes}
3. Conocer a los otros miembros de su subregión. Los vamos a sumar al grupo de WhatsApp para que puedan conversar y conocerse.
4. Leer el archivo adjunto con los referentes de su región.
5. Contarle a su iglesia este domingo que ahora son parte de Acts 29. Aquí tienen videos y materiales para hacerlo: ${LINKS.recursosIglesia}

Confiamos en que la comunión, las convicciones que compartimos y la pasión por ver más iglesias plantadas nos van a llevar a colaborar juntos por mucho tiempo para la expansión del Reino de Dios. Oramos para que el Señor siga usando a su iglesia para hacer discípulos que hagan discípulos.`
		},
		en: {
			subj: () => 'Welcome to Acts 29!',
			body: (c) => `Hi {nombre}${c.conyuge ? ` and ${c.conyuge}` : ''},

It's a great joy to welcome you${c.iglesia ? ` and ${c.iglesia}` : ''} into the Acts 29 family. You have completed all the requirements and your assessors have officially approved you.

We see the Lord at work${c.ciudad ? ` in ${c.ciudad}` : ''}, and we're glad to partner with you to see more and better churches planted. Your church will soon appear on the Acts 29 church finder (${LINKS.encontrar}), and we'll announce your arrival on Acts 29 Latin America's social media with your photo and your church's.

Final steps:
1. Complete the covenant and membership form: ${LINKS.pacto}
2. Complete the form for the social media announcement: ${LINKS.redes}
3. Get to know the other members in your subregion. We'll add you to the WhatsApp group so you can connect.
4. Read the attached file about your regional leaders.
5. Tell your church this Sunday that you're now part of Acts 29. Here are videos and materials to help: ${LINKS.recursosIglesia}

We trust that fellowship, our shared convictions and a passion to see more churches planted will keep us working together for a long time for the expansion of God's Kingdom. We pray the Lord keeps using your church to make disciples who make disciples.`
		}
	}
];

/** Firma en el idioma del email. @param {{ name?: string | null, title?: string | null }} yo @param {'es'|'en'} lang */
export function firmaLang(yo, lang) {
	const nombre = yo.name || 'Facundo Luzardo';
	if (lang === 'en') return `\n\nBlessings,\n${nombre}\n${yo.title && !/coordinador/i.test(yo.title) ? yo.title : 'Assessment Coordinator'} · Acts 29 Latin America`;
	return `\n\nUn abrazo,\n${nombre}\n${yo.title || 'Coordinador de Evaluaciones'} · Acts 29 América Latina`;
}

/**
 * Las plantillas ordenadas para una persona: primero las que corresponden a su etapa.
 * @param {string | null} etapa
 */
export function ordenadas(etapa) {
	return [...PLANTILLAS_FICHA].sort((a, b) => Number(!(a.etapas ?? []).includes(etapa ?? '')) - Number(!(b.etapas ?? []).includes(etapa ?? '')));
}
