# PRODUCT.md · App de pipeline y assessments · Acts 29 Latinoamérica

> Borrador 1 · 26 nov 2026 · Armado con Facundo a partir de preguntas, de sus notas de visión y de tres PDF: «Church Planting Pipeline (ES)», «Intro A29» y «Assessment Manual v2» (2019).
> Lo marcado **[a validar]** es propuesta mía; lo marcado **[pendiente]** falta decidirlo.

## 1. Resumen

Una app para seguir a cada plantador desde que se lo identifica hasta que su iglesia está establecida. Muestra en qué etapa y en qué paso está cada uno, quién tiene que actuar y para cuándo. Junta en un solo lugar lo que hoy está repartido entre el Pipeline Dashboard (Google Sheets), Notion, el portal de Acts 29 y Salesforce.

La vista principal es un mapa de Latinoamérica por subregiones. La app tiene dos caras: una interna para el equipo y los evaluadores, y otra para el plantador.

## 2. Problema

- Hay cuatro fuentes desconectadas:
  - **Pipeline Dashboard** (Google Sheets compartido): es el oficial de la red, pero tiene poca información.
  - **Notion:** fichas, assessments, evaluaciones, notas y pipeline.
  - **Portal de Acts 29** (`portal-admin.acts29.com`).
  - **Salesforce:** no tiene conexión directa.
- Con muchas personas en proceso, se pierde de vista quién está frenado, qué sigue y de quién depende el próximo paso.

## 3. Usuarios y permisos

| Rol | Quiénes | Qué ve | Qué hace |
|---|---|---|---|
| Coordinador de Evaluaciones | Facundo Luzardo | Todo | Todo, incluida la configuración, y recibe los mensajes de los plantadores |
| Equipo | Mariana Calvo, Francisco Bendfelt, Alex Urrea; se pueden sumar más | Todo | Edita fichas, mueve etapas y arma conferencias |
| Evaluador | Pastores evaluadores | Todo el pipeline | Lee fichas y paquetes, y carga su evaluación |
| Plantador | Cada aplicante | Solo lo suyo | Ve su etapa y su próximo paso, sube documentos, agenda reuniones y le escribe al coordinador |

- **Ingreso:** el equipo entra con su cuenta de Google. Los evaluadores y plantadores, con Google o con un link por email (sin contraseña).
- El plantador **nunca** ve notas internas, red flags, evaluaciones ni informes.
- **Política de confidencialidad:** todo evaluador y miembro del equipo la firma una vez al año, como pide el manual. La app registra la fecha de firma y no da acceso si está vencida. **[a validar]**

## 4. Pipeline

### 4.1 Etapas y pasos (validado con Facundo el 26 nov 2026)

**El recorrido es flexible.** Se puede entrar en Reclutamiento, en Entrenamiento o directo en Assessment, y Reclutamiento y Entrenamiento se pueden saltear.

Todas las personas tienen siempre una **próxima acción** (texto corto), un **responsable** (coordinador, plantador, evaluador, mentor u otro miembro del equipo) y una **fecha límite**. Así se ve de quién depende el siguiente movimiento, aunque la etapa no tenga pasos fijos.

1. **Reclutamiento:** sin pasos. Es una categoría ambigua y nadie debería quedarse mucho tiempo ahí. Se registra el origen (conferencia, iglesia A29, web, redes u otro) y salta una alerta si la persona se queda más de lo esperado.
2. **Entrenamiento:** sin pasos fijos. Se marcan uno o más programas:
   - Pasantía
   - Residencia
   - Escuela de plantadores
   - Entrenamiento en su iglesia local
   - Seminario
   - Otro (texto libre)
3. **Assessment:** tiene 3 pasos.
   1. Aplicación inicial
   2. Formularios completos (de plantador o de iglesia existente)
   3. Pronto para evaluación presencial
   - La **conferencia** y la **recomendación** (recomendado o no recomendado, con sus condiciones) **no son pasos**. Se registran como datos de la ficha.
4. **Condiciones / Cohort 1** y 5. **Cohort 2:** sin pasos fijos. Se registra:
   - **Mentor**
   - Si forma parte de un **grupo o cohort**
   - **Quiénes integran** ese grupo

   El cohort es una entidad propia, con nombre, mentor e integrantes, y desde la ficha de cada persona se ve su grupo. Para Cohort 2 se guardan también los indicadores de financiamiento, ancianos y replicación (sección 6).

Además:
- **Tipos de evaluación:** plantador, iglesia existente (que tiene visita a la iglesia), plantador transcultural e iglesia establecida (solo por invitación).
- **No recomendado:** sale del pipeline activo con una fecha posible de reevaluación.
- **Cambio de etapa:** siempre a mano. La app solo lo propone cuando se marca «Pronto para evaluación presencial» o cuando se registra la recomendación.

### 4.2 Plazos y alertas

- **Plazos esperados del manual:** aplicante → miembro en 18 meses como máximo, y revisión de tareas en 4 días.
- **Alertas:** paso vencido, días sin contacto, y tiempo en la etapa por encima de lo esperado.
- **Responsable de cada paso:** se ve siempre si se espera acción del coordinador o del plantador.

## 5. Vistas

- **Mapa de Latinoamérica** (vista principal), con 6 subregiones. Brasil no se incluye porque no lo administra Acts 29 Latinoamérica.
  - **México**
  - **Caribe (todo):** Cuba, República Dominicana, Puerto Rico, Haití, Jamaica, Bahamas, Trinidad y Tobago y las Antillas Menores
  - **Centroamérica:** Guatemala, Belice, Honduras, El Salvador, Nicaragua, Costa Rica y Panamá
  - **Atlántico:** Colombia, Venezuela, Guyana, Surinam y Guayana Francesa
  - **Andina:** Ecuador, Perú y Bolivia
  - **Cono Sur:** Uruguay, Chile, Argentina y Paraguay
- **Al pasar el mouse:** cuántas personas hay en cada etapa de esa región.
- **Al hacer clic:** las personas de la región, con foto, nombre, país y ciudad, agrupadas por etapa y paso.
- **Dos modos:**
  - **Pipeline completo:** Reclutamiento → Cohort 2.
  - **Miembros activos:** iglesias de pacto (incluye Cohort 2) e iglesias establecidas que ya salieron del pipeline.
- **Lista y tablero:** las mismas personas en formato lista o columnas por etapa, con filtros (región, etapa, responsable, vencidos). Sirve en el celular, donde el mapa es menos práctico. **[a validar]**

## 6. Ficha del plantador

- **Persona y contacto:** nombre, foto, edad, país, ciudad, subregión, email, teléfono, esposa (nombre y participación en el proceso) y redes personales.
- **Iglesia y plantación:**
  - Iglesia que lo envía y pastor o mentor
  - Nombre de la plantación y redes de la iglesia
  - Fecha prevista o real del primer servicio
  - Tipo de evaluación
  - Equipo de plantación (personas clave y asistentes aproximados)
- **Proceso y evaluación:**
  - Etapa, paso, responsable y vencimiento
  - Pasantía o Residencia en Equip
  - Evaluadores asignados y conferencia a la que asistió
  - Recomendación, condiciones y su avance
  - Coach y cohort
  - Indicadores de Cohort 2: financiamiento, ancianos y replicación
  - Paquete de recursos entregado
  - Fecha posible de reevaluación
- **Solo para el equipo:** red flags (según la lista del manual), notas internas y evaluaciones.
- **Historial:** cambios de etapa con fecha, notas de reuniones, mensajes, emails enviados y documentos subidos.
- **Origen:** cómo llegó (para medir el reclutamiento).
- **Privacidad:** consentimiento del plantador para el uso de sus datos, con fecha.

### 6.1 Lo que ya existe en Notion (revisado el 26 nov 2026)

La base **«Partners, Candidates & Aplicants»** (página Miembros) es la ficha actual y la app la toma como punto de partida.

- **Campos que ya tiene:**
  - Nombre, Status, Region, País, Ciudad
  - Nombre, dirección y teléfono de la iglesia
  - Dirección personal, email y WhatsApp
  - Esposa y teléfono de la esposa
  - Website y redes
  - Coach (texto y relación)
  - Relación con «Evaluación presencial» y con «Reuniones»
  - Fecha de lanzamiento de la iglesia, de miembro A29 y de nacimiento
  - **Próxima acción** y **fecha de la próxima acción**, que confirman la decisión de la sección 4.1
  - Última actualización
- **Formularios aprobados / en seguimiento:** hay cinco formularios: A29 Values, Usted y Acts 29, Antecedentes, Plantación e Iglesia Existente. La app los usa para el paso 2 de Assessment («Formularios completos»): cada formulario tiene su estado (pendiente, en seguimiento o aprobado).
- **Status actual:** usa el vocabulario viejo. Se traduce así, para la importación y la sincronización:

  | Status en Notion | En la app |
  |---|---|
  | Prospecto, contactar | Reclutamiento |
  | Aplicante | Assessment › Aplicación inicial o Formularios completos (según los formularios aprobados) |
  | Por evaluar | Assessment › Pronto para evaluación presencial |
  | Candidato | Condiciones / Cohort 1 |
  | Miembro | Miembros activos (y Cohort 2 si plantó hace menos de 2 años) |
  | Ancianos | Miembros activos (equipo de ancianos de una iglesia miembro) |
  | Transición | **Fuera del pipeline: ex miembro.** Fueron miembros y salieron de la red. |
  | Archivado | **Fuera del pipeline: archivado.** Nunca llegaron a ser miembros. |

  Los dos estados «fuera del pipeline» no aparecen en el mapa ni en los reportes de avance. Se pueden consultar en un archivo histórico.
- **Region y País:** incluyen Canadá, pero **Canadá queda afuera de la app**, igual que Brasil. Esas fichas no se sincronizan.
- **Estructura duplicada:** hay dos páginas «Miembros» con subpáginas por región (una vieja en «Alex Stuff»). La sincronización usa solo la base de arriba.

## 7. Cara del plantador

- Ve su etapa, el paso actual, qué se espera de él y para cuándo.
- Sube los documentos que se le piden.
- Agenda reuniones con un **link externo**. Hoy es la agenda de Notion Calendar de Facundo (`calendar.notion.so/meet/facundoluzardo/reuniones`). El link se cambia desde la configuración de la app si en el futuro se usa otro servicio.
- Le escribe al coordinador y recibe sus respuestas dentro de la app.
- **No recomendado o en pausa:** sigue entrando a la app.
  - Ve un mensaje pastoral, no de «rechazo», escrito según la guía de voz.
  - Ve las áreas de crecimiento que el coordinador decida compartir y la fecha posible de reevaluación.
  - Puede seguir escribiéndole al coordinador.
  - Nunca ve el informe, las notas internas ni las red flags.
- Los formularios de aplicación **no** van en la app por ahora.

## 8. Comunicación

- **Mensajes dentro de la app:** el plantador recibe aviso por email cuando le escriben, y todo queda en el historial.
- **Emails tipo:** se mandan desde la cuenta de Acts 29, con revisión del coordinador antes de enviarlos. La base son las **21 plantillas** de Notion «Emails y Respuestas para Assessment», agrupadas por etiqueta:
  - **Antes:** interesados en A29.
  - **Progreso:** solicitud inicial, llamada de Zoom, paso de fase 2 a 3.
  - **Aplicantes:** seguir en la plataforma, condiciones terminadas, reporte de evaluación.
  - **Assessment:** invitación 2 meses antes, aplicantes 1 mes antes, evaluación semanas antes.
  - **Evaluadores:** evaluadores 1 mes antes, email con el reporte.
  - **Red Flag:** respuestas tipo para situaciones delicadas (teología, situación familiar, madurez, financiamiento, entre otras). **Solo las usa el equipo y nunca se muestran al plantador.**
  - **Recibimiento de miembro.**
- **Hay que actualizar las plantillas:** hoy están firmadas por Alex Urrea como coordinador, hablan de «usted» y remiten a la caja de comentarios de la plataforma vieja. Al cargarlas en la app:
  - Pasan a ir **de «tú»**, en español neutro y según `marca/guia-de-voz.md`.
  - Las firma Facundo como coordinador de Evaluaciones.
  - Las dudas se canalizan por los mensajes de la app.
  - Llevan una versión en inglés.
- **Recordatorios automáticos:** salen solos cuando un paso del plantador está por vencer o ya venció.
- WhatsApp queda **fuera** (pide WhatsApp Business API, que tiene costo y necesita aprobación de Meta).

## 9. Logística de conferencias de evaluación

1. Elegir a los aplicantes listos, los que están en «Pronto para evaluación presencial».
2. Armar grupos por conferencia o cohort.
3. Asignar evaluadores.
4. Generar el **paquete para evaluadores**, por aplicante y por conferencia.
5. Llevar el calendario hacia atrás: selección 6 meses antes, tareas de 2 a 6 meses antes, entrevista 2 meses antes, paquete 1 mes antes.

La base son las logísticas anteriores guardadas en Drive y Notion.

**Lo que ya existe en Notion («Evaluaciones Presenciales»):**
- **Base «Eventos de evaluación»:** evento, fechas, ciudad, país, estado (planificado, realizado o cancelado), evaluadores, candidatos (relación con las fichas), logística, carpeta de reportes en Drive y la casilla «reporte 1 mes enviado». La app usa esta estructura para las **conferencias**.
- **Eventos anteriores:**
  - 2025: Ibagué, Heredia y Monterrey.
  - 2026: Paraguay, Guatemala, Monterrey y Bogotá.
- **Checklist por evento:**
  - Aplicantes con formularios terminados
  - Fecha
  - Lugar
  - Comunicación con evaluadores
  - Comunicación con aplicantes
  - Reporte y condiciones
- **Programa tipo (2 días):**
  1. Presentación estratégica (15′ + 10′)
  2. Predicación (20′ + 10′)
  3. Café con esposas
  4. Entrevista parte 1 (60′)
  5. Caso pastoral (40′)
  6. Entrevista parte 2 (60′)
- **Otros recursos:** carpeta de Drive «Archivos para Evaluadores», una planilla de eventos y un prompt de NotebookLM para resaltar puntos de los formularios. Este último sirve de base para la IA que resume fichas (sección 12).

## 10. Reportes

- **Estado por región y etapa:** cuántos hay por subregión, país y etapa, con altas, bajas y avances del período. Se exporta en español o en inglés.
- **Trabados y vencidos:** un reporte semanal de quién está frenado, hace cuánto y quién tiene que actuar.
- **Paquete para evaluadores** (ver la sección 9).

## 11. Datos e integraciones

- **Pipeline Dashboard (Google Sheets, cuenta de Acts 29):** es la **fuente oficial** de la red. La app lee y escribe los campos que el Sheet tiene.
- **Notion:** guarda la información extra que el Sheet no tiene. Se sincroniza en los dos sentidos.
- **Portal de Acts 29** (`portal-admin.acts29.com`, con login de Microsoft de Acts 29):
  - **Plan A, a futuro y opcional:** sincronizar con su API, con un acceso oficial para la app que coordina Alex Urrea. Usa una clave propia de la app, no el usuario de nadie.
  - **Plan B, el de partida:** Facundo pasa los datos entre el portal y la app, a mano o con ayuda de OpenBot o BrokBot entrando al portal con el navegador.
  - Para el plan B, la app tiene que facilitar la tarea:
    - Una lista de «pendiente de actualizar en el portal».
    - Un botón para marcar cada dato como pasado.
    - Campos fáciles de copiar.
  - La app nunca guarda las credenciales del portal.
- **Salesforce:** se actualiza a mano o con ayuda de OpenBot o Claude Code. La app genera lo que hay que cargar, pero no guarda credenciales de Salesforce.
- **Drive (cuenta de Acts 29):** documentos subidos, paquetes para evaluadores y logos.
- **Conflictos:**
  - En los campos que existen en el Sheet, **gana el Sheet**. En los campos extra, gana Notion.
  - Si un dato no coincide entre fuentes, la app **no pisa nada sola**: muestra el conflicto (qué dice cada fuente) y el coordinador elige.
  - **[pendiente]** Definir el lugar del portal en este orden cuando esté la API, con Alex.

## 12. IA (fuera de la app, US$0)

La app **no** llama a ninguna IA. Toda la IA corre en OpenBot o Claude Code, con la suscripción de Facundo, y deja los resultados guardados en la app:

- Responder dudas sobre el manual, el pipeline y los pasos, con los PDF como referencia.
- Sugerir próximos pasos y redactar borradores de email.
- Resumir fichas para el coordinador o los evaluadores, señalando posibles red flags.
- Proponer quién está listo para una conferencia, armar grupos y aprender de logísticas anteriores.

**Cuidado:** el Assessment Manual es de 2019. Donde contradice al pipeline nuevo (por ejemplo, la calificación de 1 a 4 o los términos «candidato» y «miembro»), manda el pipeline nuevo.

## 13. Diseño

- **Base:** la identidad de Acts 29 América Latina, sacada del documento «Guía de marca – resumen» del Drive de Acts 29 y de acts29.com.
  - **Colores:** azul marino profundo `#00263B` (textos y títulos), dorado/ocre `#BD9555` (acentos), crema tipo papel `#F0F0E8` (fondo claro) y gris carbón `#333`. La paleta oficial de logos suma teal, rojo, gris y azul.
  - **Tipografías:** títulos en sans serif condensada extra bold y en mayúsculas (tipo Bebas Neue o League Gothic) y cuerpo en Montserrat. Las dos están en Google Fonts y no suman peso extra a la app.
  - **Logos:** en `acts29/marca/logos/`.
    - `AL-Gold_2a29` y `AL-Black_2a29`: para fondos claros.
    - `AL-Whitea29`: para fondos oscuros.
    - `AL-Gold_6a29`: logo blanco en caja dorada.
    - `Circle-Barley`: la «A» circular, que sirve como ícono de la app.
  - La dirección «azul marino + dorado» de las referencias coincide con la marca, así que **es la base de la propuesta visual**.
- **Sobre esa base, libertad creativa:** visualmente impactante y dinámico, con animaciones y movimiento que ayuden a entender. No necesariamente minimalista.
- Mobile primero y accesible, respetando a quien pide menos movimiento en su dispositivo.
- **Textos de la app:** «tú» neutro latinoamericano, según `marca/guia-de-voz.md`. La evaluación nunca se presenta como un «examen».
- Antes de construir se presenta una propuesta visual para aprobar.

### Referencias (carpeta «Acts29 Docs/Referencias», 21 imágenes)

- **Mapa:**
  - Las 6 subregiones en estilo plano, cada una con su color y con el nombre sobre el área (refs. Map6 y mapa terracota).
  - Al pasar el mouse, la región «se levanta» y muestra los números por etapa.
  - Al hacer clic, se acerca con animación y se abre un panel lateral de detalle (ref. Map 2).
- **Ambiente:** hay dos direcciones posibles para mostrar en la propuesta.
  - Azul marino oscuro con un acento dorado: más impactante.
  - Terracota sobre crema: más cálido.
- **Etapas con color progresivo** (refs. de proceso en tarjetas escalonadas): el mismo color identifica la misma etapa en el mapa, las tarjetas, los gráficos y el tablero.
- **Personas:**
  - Tarjetas con foto que se abren al hacer clic (ref. map 3).
  - Tablero de columnas por etapa (ref. Roadmap).
- **Dashboard:**
  - Fila de 3 o 4 números grandes arriba, curvas suaves y gráficos de puntos para proporciones.
  - Evitar el estilo de Power BI con colores saturados.
- **Movimiento:** casi ninguna referencia lo usa, y ahí está la oportunidad. Números que cuentan al aparecer, curvas que se dibujan y transiciones del mapa a la región y de la región a la persona.

## 14. Idiomas

La app está completa en **español e inglés**, y cada usuario elige su idioma.

## 15. Costos e infraestructura

- **Meta:** US$0 por mes, con planes gratuitos de hosting y base de datos.
- **Stack aprobado (26 nov 2026):**
  - **Supabase:** base de datos, login con Google y por link de email, archivos y permisos por rol dentro de la base.
  - **SvelteKit:** la app web. Es liviana y buena para animaciones.
  - **Hosting gratuito:** Vercel, Netlify o Cloudflare Pages; se elige al arrancar.
- **Límites del plan gratuito de Supabase:**
  - 1 GB para documentos.
  - No hay copias de seguridad automáticas. Se suplen con una exportación periódica al Drive de Acts 29.
  - El proyecto se pausa después de una semana sin uso.
- **Dependencias:** cualquier dependencia pesada más allá de estas se consulta antes de agregarla.

## 16. Privacidad y seguridad

- Los datos de aplicantes y evaluaciones son confidenciales.
- Para pruebas y demos se usan solo datos inventados y marcados como ejemplo.
- Permisos por rol revisados en el servidor, no solo en la pantalla.
- Registro de quién vio o cambió cada ficha sensible. **[a validar]**
- Ninguna credencial personal guardada en la app.

## 17. Entregas de la versión 1 **[a validar]**

La v1 incluye todo lo de arriba. Se entrega en partes para ver avances pronto:

1. Diseño visual aprobado y **mapa + pipeline + fichas** con datos de ejemplo.
2. Ingreso con Google y por link de email, roles y permisos.
3. Sincronización con el **Sheet y Notion**.
4. **Cara del plantador:** etapa, documentos, mensajes y agenda.
5. Recordatorios, emails tipo y reportes.
6. Logística de conferencias y paquete para evaluadores.
7. Sincronización con el **portal de Acts 29**, cuando Alex habilite la API.

## 18. Pendientes

- [x] Validar las etapas y los pasos internos (4.1).
- [x] Confirmar qué países entran en cada subregión.
- [x] Confirmar que todas las etapas lleven «próxima acción + responsable + fecha límite».
- [x] Definir qué ve el plantador si no es recomendado o si está en pausa.
- [ ] (Opcional, a futuro) Ver con Alex el acceso a la API del portal. Mientras tanto rige el plan B (sección 11).
- [x] Traducir el Status viejo de Notion a las etapas nuevas.
- [x] Decidir si Canadá entra en el mapa (no entra).
- [x] Definir el tono de las plantillas de email (de «tú», firmadas por Facundo). La reescritura se hace al cargarlas en la app.
- [x] Decidir qué fuente gana cuando hay conflicto (gana el Sheet y la app avisa).
- [x] Elegir el calendario para la agenda (link externo, hoy Notion Calendar).
- [x] Juntar los logos (Drive de Acts 29) y la referencia visual (guía de marca).
- [x] Revisar en Notion la estructura actual de las fichas y los emails tipo.
- [x] Aprobar el stack técnico (Supabase + SvelteKit).
