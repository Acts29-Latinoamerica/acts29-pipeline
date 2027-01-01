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

| Rol | Quiénes | Secciones que ve | Qué hace |
|---|---|---|---|
| **Administrador** | Facundo Luzardo (creó la app y es el coordinador de evaluaciones) | **Todas** | Todo: fichas, etapas, evaluaciones presenciales, presupuesto de toda la red (incluye fijar el monto anual), reporte anual, medios y programador de publicaciones. Además, solo él: da accesos al equipo, maneja Sincronización, Recordatorios y Bots, y tiene el **seguimiento del coordinador** (ver abajo). Recibe los mensajes de los plantadores. |
| **Dirección de la red** | Francisco Bendfelt (director de Latinoamérica), Mariana Calvo (su asistente y coordinadora de eventos), Alex Urrea | Todas menos Sincronización, Recordatorios y Bots | Lo mismo que el administrador con los datos: ve y edita fichas, etapas, evaluaciones (con «Solo equipo»), presupuesto de toda la red, reporte, actividades y medios. Puede invitar evaluadores al armar una evaluación. **No ve el seguimiento del coordinador** ni da accesos al equipo. |
| **Líder de región** | El líder de cada una de las 6 regiones | Mapa y Personas (el **pipeline de toda la red**), Evaluaciones presenciales, Actividades, Presupuesto y Medios | Ve el presupuesto **asignado a su región** y registra lo que gastan en sus eventos y actividades, con detalle y recibo. No cambia el monto anual. En Medios ve la marca, el banco de fotos y el formulario de publicaciones. |
| **Evaluador** | Pastores evaluadores, miembros activos de la red | Mapa, Personas y Evaluaciones presenciales | Lee fichas y paquetes, y carga su evaluación |
| **Miembro de la red** | Pastores de iglesias miembro de pacto (plantaciones y establecidas) | **Mi perfil**, Mapa (solo «Miembros activos»), Actividades y Medios | Entra con su cuenta de Google y **edita su perfil y el de su iglesia** (sección 6.2). Envía historias por el formulario de publicaciones. No ve el pipeline ni nada interno. |
| **Plantador** | Cada aplicante | Solo su vista | Ve su etapa y su próximo paso, sube documentos, agenda reuniones y le escribe al coordinador |

- La sección «Solo equipo» de las fichas (red flags, notas internas, resúmenes y documentos) la ven **solo el administrador, Dirección y los evaluadores**.
- **Seguimiento del coordinador** (decidido el 3 dic 2026): es el trabajo de Facundo como coordinador de evaluaciones, y **solo lo ve él**. Incluye la lista y el total «Te toca a ti», la próxima acción de cada persona con su responsable y fecha límite, los avisos de pasos vencidos, trabados en su etapa y sin contacto, el «último contacto» de la ficha y el botón «Marcar hecho / Cargar próxima acción». Dirección, líderes y evaluadores ven la etapa y el historial de cada persona, pero no esto. En la app se oculta en pantalla y en los datos de las listas; no es un candado de la base, porque Dirección puede editar todo.
- **Notas de los bots** (22 dic 2026): lo que escribe un bot en una ficha («agregar_nota» y el aviso de «guardar_resumen») lo lee **solo el administrador**. Es un candado de la base (`person_events.solo_coordinador` con RLS), no solo de pantalla. Dirección, líderes y evaluadores siguen viendo el resto del historial. Prueba: `app/scripts/probar-notas-privadas.mjs`.
- **Confidencial** (22 dic 2026): lo que sale del cuestionario confidencial y del financiero va en `person_confidential` y lo lee **solo el administrador**. «Solo equipo» queda para el resumen biográfico, las fortalezas, las áreas de crecimiento y las preguntas, sin esos detalles. Las llaves y el registro de los bots también son solo del administrador en la base.
  - En la ficha se ve y se edita en la caja «Confidencial», que aparece solo para el administrador. No sale en el PDF. Los bots con nivel «Gestión» pueden agregar notas ahí (`guardar_confidencial`), pero ninguno puede leerlas.
- **Roles combinados:** una persona puede tener más de un rol. Por ejemplo, Facundo es administrador y líder de Cono Sur. Ve la suma de lo que le permiten sus roles.
- **«Mi perfil»** se suma a cualquier rol cuando la cuenta está vinculada a una ficha de pastor o iglesia (sección 6.2).
- El líder de región ve el pipeline de toda la red, pero no la sección «Solo equipo» de las fichas.
- **Decisiones** (22 dic 2026): la pantalla `/decisiones` reemplaza a «Te toca a ti» en el inicio. La ve **solo el administrador** (candado de la base: `decisiones` y `equipo_hecho` con `is_owner`).
  - **Decisiones:** lo que proponen los agentes con `proponer_decision`: qué pasó, qué recomiendan, el email escrito y la próxima acción. Se aprueba, se edita, se pide otra versión o se descarta, de a una o en lote. El email sale desde el Gmail de quien aprueba, con confirmación. Lo que se corrige queda guardado y los agentes lo leen con `listar_decisiones`.
  - **Tus tareas:** las próximas acciones a cargo del coordinador, por prioridad (`app/src/lib/prioridad.js`): primero quien escribió y espera respuesta, después quien tiene su evaluación en 45 días o menos, lo vencido y lo que vence hoy o mañana. Con la misma urgencia va antes quien está más avanzado. Siguen «Esta semana», «Más adelante» y, al final, «En seguimiento» (sin fecha). La misma tarea para varias personas se junta en una sola línea. El número de la pestaña cuenta solo «Primero» y «Esta semana». Prueba: `app/scripts/probar-prioridad.mjs`.
  - **Hecho por el equipo:** lo que hicieron los agentes y la app, con botón para deshacer. Si la ficha ya cambió después, avisa y no pisa nada.
  - Prueba: `app/scripts/probar-decisiones.mjs`.
- **Vacaciones** (22 dic 2026, *Gestión › Recordatorios*): entre las dos fechas no sale el reporte de los lunes y los días no cuentan para «sin contacto». Los recordatorios a los plantadores siguen. El primer día de vuelta llega un resumen (decisiones, mensajes, tareas y lo que se hizo) en lugar del reporte.
- **Regla de silencio** (22 dic 2026, *Gestión › Recordatorios*): desde la fecha elegida, los recordatorios van a los 7 y 14 días de vencido el paso, y a los 21 la persona queda **en pausa**. Solo en Reclutamiento, Entrenamiento y Assessment, si le tocaba al plantador, se le avisó dos veces y no hubo contacto ni mensajes suyos. Hasta 5 por día. Como toda pausa, sale del mapa, del pipeline y del Sheet; se deshace desde Decisiones.
- El líder de región ve **solo el presupuesto de su región**: el monto asignado y los gastos. No ve el de las demás. **Solo registra gastos** de su región: no puede editar el presupuesto (no ve el botón «Editar presupuesto»). El monto anual lo definen los administradores.

- **Ingreso:** el equipo entra con su cuenta de Google. Los evaluadores y plantadores, con Google o con un link por email (sin contraseña).
- El plantador **nunca** ve notas internas, red flags, evaluaciones ni informes.
- **Evaluadores:** son pastores miembros activos de la red y necesitan **acceso a la app**. El coordinador los invita (Google o link por email), y al organizar una evaluación presencial la app avisa quién todavía no tiene acceso. La política de confidencialidad se gestiona **fuera de la app**.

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
   - La **evaluación presencial** a la que asistió y la **recomendación** (recomendado o no recomendado, con sus condiciones) **no son pasos**. Se registran como datos de la ficha.
4. **Condiciones / Cohort 1** y 5. **Cohort 2:** sin pasos fijos. Se registra:
   - **Mentor**
   - Si forma parte de un **grupo o cohort**
   - **Quiénes integran** ese grupo

   El cohort es una entidad propia, con nombre, mentor e integrantes, y desde la ficha de cada persona se ve su grupo. Las iglesias de Cohort 2 son las **plantaciones** de Miembros activos (sección 5). **Las 3 autos (3 dic 2026):** cada plantación en Cohort 2 tiene tres marcadores: autosustentable, autogobernada y autorreplicante. Como la evaluación es relativa, se marcan a mano desde la ficha, con fecha y una nota opcional de por qué se consideran cumplidas. Las marca el administrador o Dirección.
   - Cuando se marca la tercera, la iglesia **pasa sola a establecida** y sus pastores salen del pipeline, con registro en el historial.
   - Si después se desmarca una, la iglesia vuelve a Cohort 2.
   - Las tarjetas de las plantaciones muestran «N de 3 autos», y el reporte anual lista las que llegaron a las tres en el año.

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
- **Cada región tiene su propio color**, para distinguirlas de un vistazo antes de pasar el mouse. Los colores de las etapas son otros y se usan en tarjetas, gráficos y tablero.
- **Al pasar el mouse:** cuántas personas hay en cada etapa de esa región.
- **Al hacer clic:** las personas de la región, con foto, nombre, país y ciudad, agrupadas por etapa y paso.
- **Dos modos:**
  - **Pipeline completo:** Reclutamiento → Cohort 2.
  - **Miembros activos:** todas las iglesias miembro de pacto (*partner churches*). Se distinguen con un tono de dorado distinto:
    - **Plantaciones = Cohort 2.** Son **las mismas iglesias** de las personas que están en la etapa Cohort 2 del pipeline, vistas desde el lado de la red. No es una lista aparte: si alguien pasa a Cohort 2, su iglesia aparece como plantación, y cuando sale del pipeline pasa a Establecidas. Cada plantación tiene un botón para abrir la ficha de su plantador, y la ficha dice «Plantación · miembro de pacto».
    - Las plantaciones son iglesias que siguen trabajando para ser autosustentables, autogobernadas y autorreplicantes. Esto se aclara con una nota bajo el grupo; **no se mide un avance** en cada «auto», porque sería difícil de medir y de mantener al día.
    - **Establecidas:** ya llegaron a esa etapa.
    - Ya no se usa el nombre «iglesias de pacto» para un solo grupo, porque las dos son miembros de pacto.
    - **Iglesias en el mapa:** si la iglesia tiene la dirección **ubicada**, al tocarla en el panel de la región el mapa se acerca y la marca con su nombre. Si no tiene dirección, o si la dirección no está ubicada, la tarjeta lo indica.
    - **Direcciones con buscador (decidido el 26 nov 2026):** en todos los lugares donde se carga la dirección de una iglesia, se escribe en un **buscador que va sugiriendo direcciones reales** mientras escribes, como en Google Maps. Hay que **elegir una sugerencia**; así no queda una dirección inventada o mal escrita, y la iglesia queda con su ubicación exacta (coordenadas) para el mapa.
      - **Dónde:** «Mi perfil» (pastores de plantaciones y de establecidas), la vista del plantador («Dónde se reúnen», si ya tienen lugar) y el lado del equipo (botón «Cargar dirección» o «Ubicar dirección» en la tarjeta de la iglesia).
      - Si alguien escribe y no elige de la lista, la app no guarda y le pide elegir una opción.
      - Las direcciones que vienen de Notion como texto suelto quedan marcadas **«sin ubicar en el mapa»**. El equipo ve cuántas hay por región y las corrige con el mismo buscador.
      - Si una iglesia tiene varios pastores, la dirección es compartida: la ubica uno y la ven todos.
      - Se puede usar con el teclado (flechas, Enter, Esc) y con lector de pantalla.
      - **Proveedor (decidido el 26 nov 2026): OpenStreetMap, con el buscador de Geoapify** (*Address Autocomplete*), en su **plan gratuito**.
        - **Costo:** US$0. El plan gratuito da 3.000 créditos por día, sin tarjeta, y se puede usar en producción. La app espera a que la persona deje de escribir un momento antes de buscar, para no gastar créditos de más.
        - **Atribución obligatoria:** la lista de sugerencias muestra «Geoapify · © colaboradores de OpenStreetMap».
        - **Qué se guarda:** el texto elegido y sus coordenadas, para ubicar la iglesia en nuestro mapa. Según Geoapify, el plan gratuito permite guardar los resultados con atribución. **[confirmar en sus términos al construir]**
        - **Límite conocido:** OpenStreetMap encuentra menos direcciones exactas que Google en algunas ciudades de Latinoamérica. Si no aparece la dirección, la app sugiere buscar solo la calle, o una esquina o calle cercana.
        - **Más adelante:** si hiciera falta más precisión, se evalúa Google Places Autocomplete. Gratis con nuestro volumen, pero pide cuenta de facturación con tarjeta, y sus términos limitan guardar coordenadas y usar sus datos sobre un mapa que no es de Google.
- **Iglesias y pastores se cuentan por separado (decidido el 26 nov 2026).** Una iglesia puede tener **varios pastores miembro** (por ejemplo, pastor y copastor, cada uno con su cuenta). Por eso:
  - **Personas** y **iglesias** son dos registros distintos: cada iglesia tiene una lista de pastores, y cada pastor apunta a su iglesia.
  - **Pipeline:** cuenta **personas**. Si dos personas plantan la misma iglesia, son 2 en el pipeline.
  - **Miembros activos:** cuenta **iglesias**. Esa misma plantación es 1 iglesia. Al lado se muestra cuántos **pastores miembro** hay, como número aparte (en los indicadores, el globo del mapa y el panel de cada región).
  - La tarjeta de la iglesia muestra todos sus pastores y la etiqueta «2 pastores». Si es una plantación, hay un botón para la ficha de cada plantador, y la ficha de cada uno dice con quién planta.
  - **Ficha de la iglesia (17 dic 2026):** toda iglesia de la red, plantación o establecida (aunque sus pastores no estén en el pipeline), tiene su ficha. Se abre con «Ficha de la iglesia» en su tarjeta del mapa, desde la ficha de cualquiera de sus pastores (al lado del nombre de la iglesia) o desde el buscador de Personas. La ve el equipo. Muestra tipo, miembro de A29 desde, lanzamiento, las 3 autos (plantaciones), pastores (cada uno abre su ficha y dice si está en el pipeline), dirección, teléfono, web, reuniones, asistencia, ancianos y redes. Administración y Dirección la editan: nombre, ciudad, teléfono, web, reuniones, asistencia, ancianos, lanzamiento, fecha de membresía, redes y dirección (con el buscador). País y región no se cambian ahí. El nombre nuevo vale para todos sus pastores y llega solo al Sheet y a Notion (`FichaIglesia.svelte`).
  - **Buscador de Personas (17 dic 2026):** además de nombre, ciudad y país, busca por iglesia, email, mentor, iglesia que lo envía, región, etapa y paso (y la próxima acción, para el administrador). Cada palabra escrita tiene que aparecer en algún dato, así que se puede combinar, por ejemplo «gracia montevideo». Hay un filtro por país, y la lista muestra la iglesia de cada persona. Si la búsqueda coincide con iglesias de la red (por nombre, ciudad, país o pastor), aparecen arriba como botones que abren su ficha, también las establecidas, que no están en el pipeline.
  - El **reporte anual** dice «Nuevas iglesias miembro: N (M pastores)».
  - Al importar de Notion, las fichas de pastores de la misma iglesia se unen en **una sola iglesia** con varios pastores.
- **Menú (decidido el 26 nov 2026):** 5 grupos en vez de 9 secciones sueltas.
  - **Red:** el mapa.
  - **Pipeline:** Personas · Evaluaciones presenciales · Vista del plantador (como sub-pestañas).
  - **Actividades.**
  - **Medios:** Medios y marca.
  - **Gestión:** Presupuesto · Reporte anual (como sub-pestañas).
  - **«Mi perfil»** pasa al círculo con las iniciales, arriba a la derecha, como en la mayoría de las apps.
  - Cada rol ve solo los grupos que le tocan; si a un grupo le queda una sola sección, no se muestran sub-pestañas. El plantador, que ve una sola sección, no ve menú.
  - Al volver a un grupo, se abre la última sub-pestaña que usaste.
  - **En el celular** el menú es una **barra fija abajo**, con ícono y nombre corto, al alcance del pulgar; las sub-pestañas quedan arriba.
- **Personas (lista y tablero):** las mismas personas en formato lista (ordenable por nombre, región, etapa o vencimiento) o en columnas por etapa, con búsqueda y filtros por región y etapa. En el celular, la lista se ve como tarjetas.
- **Próxima evaluación presencial:** la columna lateral muestra la siguiente, con ciudad y fechas. Al tocarla se abre su planificación.

## 6. Ficha del plantador

- **Persona y contacto:** nombre, foto, fecha de nacimiento y edad, país, ciudad, subregión, email, WhatsApp, dirección personal y **links a sus redes personales** (Instagram, Facebook, LinkedIn y otras).
- **Familia:** nombre, email y teléfono de la esposa (y su participación en el proceso), y nombres y edades de los hijos.
- **Iglesia y plantación:**
  - Iglesia que lo envía y pastor o mentor
  - Nombre, dirección y teléfono de la plantación, web y **links a las redes de la iglesia** (Instagram, Facebook, YouTube y otras)
  - **Fecha de lanzamiento** (prevista o real) y **aniversario** de la iglesia, con aviso cuando se acerca
  - Fecha en que pasó a ser miembro de A29
  - Tipo de evaluación
  - Equipo de plantación (personas clave y asistentes aproximados)
- **Proceso y evaluación:**
  - Etapa, paso, responsable y vencimiento
  - Pasantía o Residencia en Equip
  - Evaluadores asignados y evaluación presencial a la que asistió
  - Recomendación, condiciones y su avance
  - Coach y cohort
  - Paquete de recursos entregado
  - Fecha posible de reevaluación
- **Solo para el equipo:** el plantador nunca ve esta sección.
  - Red flags (según la lista del manual), notas internas y evaluaciones.
  - **Resumen biográfico** breve.
  - **Lo más relevante de los formularios** ya completados.
  - **Fortalezas** y **áreas de crecimiento**.
  - **Preguntas sugeridas** en tres grupos: para la próxima llamada, para formularios de aclaración y para la evaluación presencial.
  - **Resumen descargable en PDF** con todo lo anterior, con la marca Acts 29 y marcado como confidencial.
  - **Documentos:** el coordinador y los administradores suben PDF a la ficha y eligen el tipo:
    - **Formularios del portal:** el PDF con todos los formularios y respuestas que exporta el portal de Acts 29.
    - **Informe de evaluación:** el informe que sale de la evaluación presencial, con la recomendación y las condiciones.
    - **Otro.**
  - Cada documento guarda quién lo subió y cuándo, y se puede ver o descargar. El plantador no ve ninguno.
  - La IA (fuera de la app) lee esos PDF para preparar el resumen de formularios, las fortalezas, las áreas de crecimiento y las preguntas sugeridas.
  - Los resúmenes, fortalezas, áreas y preguntas los prepara la IA fuera de la app (OpenBot o Claude Code, sección 12). Quedan guardados en la ficha con la marca «Preparado con IA · revisar antes de usar» y el equipo los puede editar.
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
  | Miembro | Cohort 2 (= plantación) si todavía está en su segundo cohort; si no, Miembros activos › Establecidas. Se confirma persona por persona al importar. |
  | Ancianos | Miembros activos (equipo de ancianos de una iglesia miembro) |
  | Transición | **Fuera del pipeline: ex miembro.** Fueron miembros y salieron de la red. |
  | Archivado | **Fuera del pipeline: archivado.** Nunca llegaron a ser miembros. |

  Los dos estados «fuera del pipeline» no aparecen en el mapa ni en los reportes de avance. Se pueden consultar en un archivo histórico.
- **Region y País:** incluyen Canadá, pero **Canadá queda afuera de la app**, igual que Brasil. Esas fichas no se sincronizan.
- **Estructura duplicada:** hay dos páginas «Miembros» con subpáginas por región (una vieja en «Alex Stuff»). La sincronización usa solo la base de arriba.

### 6.2 Mi perfil: los miembros actualizan sus datos

Es para los **pastores de iglesias que ya son miembros de pacto**, tanto plantaciones (Cohort 2) como establecidas. No es la vista del plantador, que es para quienes están en el pipeline.

- **Alta y acceso:**
  - Al cargar los datos de los miembros, cada iglesia queda con su pastor o sus pastores (puede tener varios; sección 5).
  - Si una iglesia tiene varios pastores, **cada uno tiene su cuenta y su perfil**. Sus datos personales y de familia son de cada uno; los **datos de la iglesia son compartidos**: si uno los cambia, el otro los ve cambiados. El perfil lo avisa: «Compartes esta iglesia con…».
  - Desde Miembros activos, el equipo ve el estado de cada cuenta («Con cuenta», «Invitación enviada») y puede **invitar** a cada pastor.
  - El pastor entra **con su cuenta de Google** (o con un link por email) y su cuenta queda **vinculada a su ficha y a la de su iglesia**.
- **Qué puede ver y editar:**
  - **Sus datos:** nombre, WhatsApp, fecha de nacimiento y dirección. El email de su cuenta de Google no se edita desde acá.
  - **Familia:** esposa (nombre, email y teléfono) e hijos (agregar, editar, quitar).
  - **Su iglesia:** nombre, dirección (con el buscador de direcciones, sección 5), ciudad, teléfono, sitio web, horario de reuniones, asistencia promedio y cantidad de ancianos. El país y la región los define el equipo.
  - **Redes:** las personales y las de la iglesia.
- **Qué no ve:** nada interno. No ve notas, evaluaciones, red flags, informes, presupuesto ni datos de otras personas.
- **Al guardar:**
  - El cambio queda en el **historial**, con la fecha y los campos que cambiaron.
  - El equipo recibe un **aviso**.
  - Se sincroniza:
    - **Notion:** al momento.
    - **Pipeline Dashboard (Sheet):** al momento, solo en los campos que el Sheet tiene.
    - **Portal Acts 29:** queda en la lista de pendientes para pasar (plan B, sección 11).
    - **Salesforce:** queda en la lista de pendientes hasta tener acceso; después se sincroniza solo.
- **Confianza:** los cambios que guarda el miembro **se aplican directo**, sin aprobación previa. El equipo recibe el aviso y queda el historial.
- **No es solo para miembros:** «Mi perfil» aparece para **toda cuenta vinculada a una ficha de pastor o iglesia de la red**, sea cual sea su rol. Los roles se pueden combinar.
  - **Facundo:** administrador, líder de la región Cono Sur y pastor de la red. Tiene «Mi perfil».
  - **Francisco Bendfelt:** administrador, líder de Latinoamérica y pastor de una iglesia de la red. Tiene «Mi perfil».
  - **Líderes de región:** también son pastores de la red. Tienen «Mi perfil».
  - **Mariana Calvo:** administradora, pero no es pastora. **No tiene «Mi perfil»**, para no crear una ficha de pastor o iglesia que confunda a Notion, Salesforce y las otras bases.
  - **Alex Urrea:** se decide igual, según si está vinculado a una iglesia de la red. **[a validar]**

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
- **Email libre** (16 dic 2026): en el botón «Email» de la ficha, la primera opción de la lista es «Escribir desde cero». Trae solo el saludo y la firma; cambiar el idioma no borra lo escrito. Pide asunto, y queda en el historial con ese asunto. Sale igual que las plantillas: borrador en Gmail, envío directo con confirmación, abrir en Gmail o marcar como enviado.
- **Recordatorios automáticos:** salen solos cuando un paso del plantador está por vencer o ya venció.
  - Salen en el idioma que el plantador eligió en *Mi cuenta* (español o inglés); si nunca entró a la app, en español. La próxima acción va tal como la cargó el equipo.
  - El reporte semanal «Trabados y vencidos» sale en el idioma que se elige en *Gestión › Recordatorios › Idioma del reporte* (español por defecto).
- **WhatsApp:** la app no envía mensajes por WhatsApp (eso pide WhatsApp Business API, que tiene costo y necesita aprobación de Meta). Lo que sí hay (16 dic 2026): si la ficha tiene número, un botón «WhatsApp» en Comunicación y el número tocable en Contacto abren el chat con esa persona en WhatsApp (`wa.me`), y el mensaje se escribe ahí. Si el número no tiene código de país, se completa con el del país de la ficha (`app/src/lib/whatsapp.js`). No queda en el historial: si importa, se anota con «Marcar hecho».

## 9. Evaluaciones presenciales (*in-person assessments*)

**Nombre:** en la app se dice siempre **«evaluación presencial»** (en inglés, *in-person assessment*). No se usa «conferencia», porque podría confundirse con un evento de entrenamiento.

**Pantalla «Evaluaciones presenciales»:**
- **Lista:** las próximas (planificadas o en borrador) y las realizadas.
- **Detalle de una próxima:**
  - Ciudad, fechas, lugar y cuenta regresiva.
  - **Cronograma hacia atrás** con el próximo paso marcado: selección 6 meses antes, formularios y entrevista 2 meses antes, emails tipo a 2 meses, 1 mes y 2 semanas, paquete para evaluadores 1 mes antes, informe 2 semanas después y reporte al mes.
  - **Checklist**.
  - **Aplicantes**, con el estado de sus formularios.
  - **Evaluadores**, con su confirmación y si ya tienen acceso a la app.
  - **Programa de 2 días** y **logística**.
  - **Descargar paquete para evaluadores (PDF):**
    - Portada con los datos generales, los evaluadores, el programa y la lista de aplicantes.
    - Después, una página por aplicante: resumen, lo más relevante de sus formularios, fortalezas, áreas de crecimiento y preguntas para la evaluación presencial.
    - Lleva la marca Acts 29, numeración de páginas y la leyenda «confidencial».
    - Se genera en el navegador, sin servicios externos.
    - **En español o en inglés:** se elige con ES/EN junto al botón (arranca en el idioma de la app). En inglés se traducen los títulos, el programa, el tipo de lugar, los países y las fechas; los resúmenes, fortalezas y preguntas quedan como los cargó el equipo. Cuando va adjunto al email de evaluadores, sale en el idioma del email.
  - **Enviar email tipo:**
    - Se elige la plantilla: invitación a 2 meses, aplicantes a 1 mes, evaluadores a 1 mes, recordatorio semanas antes o reporte a un mes. La app sugiere la que corresponde según el cronograma.
    - Se eligen los destinatarios (aplicantes o evaluadores) y se pueden editar el asunto y el texto. `{nombre}` se reemplaza por el nombre de cada persona.
    - El texto ya trae la ciudad, las fechas y el lugar.
    - **Nunca se envía solo:** la app crea un borrador por persona en el Gmail de la cuenta de Acts 29, y el coordinador lo revisa y lo envía.
    - Al crear los borradores, ese paso del cronograma queda marcado («borradores creados») y se tilda el ítem del checklist que corresponde.
  - **Editar logística:**
    - Tipo de lugar, nombre y dirección.
    - Cada necesidad con su **estado** (pendiente, en proceso o resuelto) y un detalle (proveedor, costo, contacto).
    - Se pueden agregar o quitar necesidades.
    - Lo que pasa a «Resuelto» se tilda en el checklist.
- **Detalle de una realizada:** cuántos aplicantes, cuántos recomendados y cuántos no, y el seguimiento (informes en Drive, recomendaciones comunicadas, reporte a un mes).

**Asistente para organizar una nueva evaluación presencial** (botón «Organizar nueva evaluación presencial»):
- Es un asistente guiado tipo chat, con preguntas y opciones. **No usa IA paga.**
- **En cada paso ofrece sugerencias como atajos, pero siempre se puede escribir la respuesta real.** No hay listas cerradas.
- Pregunta, en orden:
  1. **Subregión.**
  2. **Ciudad:** sugiere ciudades de la región, pero se puede elegir cualquier país de la región y escribir cualquier ciudad.
  3. **Fechas:** sugiere fechas, pero se eligen las exactas en un calendario (desde y hasta). Recomienda planificar con unos 6 meses de anticipación y avisa si faltan menos de 4.
  4. **Lugar:** se elige el **tipo de lugar** (iglesia, hotel, local alquilado, centro de retiros o campamento, u otro) y se escriben el nombre y la dirección. También se puede responder «Todavía no».
  5. **Aplicantes a invitar:** propone los que están en «Pronto para evaluación presencial» y muestra aparte los que todavía completan formularios.
  6. **Evaluadores:** se eligen de la lista y se pueden **escribir otros nombres**. Recomienda al menos 3 y avisa quién todavía no tiene acceso a la app (se le envía la invitación).
  7. **Logística a resolver:** reserva del lugar, alojamiento, comidas, traslados, cuidado de niños y traducción, y se pueden **agregar otras necesidades** (por ejemplo, visas).
- Muestra un resumen con advertencias y crea la evaluación como **borrador**, con su cronograma, checklist y emails tipo programados.
- Los borradores de los emails los puede preparar OpenBot fuera de la app.

La base son las logísticas anteriores guardadas en Drive y Notion.

**Lo que ya existe en Notion («Evaluaciones Presenciales»):**
- **Base «Eventos de evaluación»:** evento, fechas, ciudad, país, estado (planificado, realizado o cancelado), evaluadores, candidatos (relación con las fichas), logística, carpeta de reportes en Drive y la casilla «reporte 1 mes enviado». La app usa esta estructura para las **evaluaciones presenciales**.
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

## 9b. Actividades y eventos

Es el registro de lo que hace la red en cada región, con fotos.

- **Tipos:**
  - Conferencia
  - Entrenamiento
  - Retiro
  - Encuentro de cohort
  - Acts en tu ciudad (talleres de un día)
  - Taller Simeon Trust (predicación)
  - Reunión del RLT (equipo de liderazgo regional)
  - Nombramiento
  - Pasantía
  - Residencia pastoral
  - Otra
- Las **evaluaciones presenciales** realizadas aparecen automáticamente en la línea de tiempo, con un enlace a su pantalla.
- **Datos de cada actividad:** nombre, tipo, región, país y ciudad, **lugar**, fechas, asistentes aproximados, descripción breve, y fotos y videos.
- **Lugar** (igual que en las evaluaciones presenciales): tipo de lugar (iglesia, hotel, local alquilado, centro de retiros o campamento, u otro), nombre y dirección. No se supone que siempre sea una iglesia.
- **Lugar:**
  - El país se elige entre todos los de la región, incluidos los del Caribe completo.
  - La **ciudad se escribe libremente**, con sugerencias de las ciudades ya usadas. No es una lista cerrada.
- **Dos vistas, con búsqueda y filtros por región y tipo:**
  - **Por región:** tarjetas con foto de portada, agrupadas por subregión, de la más reciente a la más vieja.
  - **Línea de tiempo:** se elige el año y se ven los 12 meses con las actividades de cada mes.
- **Resumen arriba:** actividades registradas, cuántas en el año, cantidad de fotos y países.
- **Detalle:** portada, datos, descripción y galería de **fotos y videos**, con una zona para subir archivos arrastrándolos o eligiéndolos.
- **Visor:** al tocar una foto o un video se abre en grande. Se puede pasar de uno a otro con flechas, con el teclado, deslizando en el celular o con la tira de miniaturas, y muestra «Foto 3 de 12». Los videos se reproducen ahí mismo.
- **Registrar actividad:** un formulario con los datos de arriba y las fotos.
- **Desde el mapa:** el panel de cada región tiene un acceso «Actividades de la región».
- **Fotos:** se guardan en una carpeta por actividad en el **Drive de Acts 29**, no en Supabase, porque el espacio gratuito no alcanzaría. La app muestra miniaturas y enlaza a la carpeta.
- **Importar desde Drive** (carpeta de eventos de la cuenta de Acts 29, revisada el 26 nov 2026):
  - **Estructura real:** una carpeta por año (`2024`, `2025`, `2026`) y adentro una carpeta por actividad.
    - **`Archivo 2018-2023` también se importa**, con la misma revisión.
    - `Documentos de viaje` y `Template` no se importan.
  - **Los nombres no siguen un único formato.** Ejemplos:
    - `Oct - Retiro Uruguay`, `Mayo - Honduras` (2024)
    - `03 Mar - Colombia Cali`, `04 Abr - Uruguay Simeon Trust` (2025)
    - `4 - Honduras Acts en tu Ciudad`, `3 - Guatemala Assessment` (2026)
    - Hay carpetas de un mes entero con subcarpetas, como `12 - Diciembre`.
  - **Qué saca la app del nombre:**
    - El **mes**, del número o del nombre del mes.
    - El **país**, aceptando variantes como «Rep Dom», «Peru» o «Mexico MX». Del país sale la región.
    - La **ciudad**, si aparece.
    - El **tipo**, por palabras clave: Retiro, Cohort, Conferencia, Assessment o Evaluación, Acts en tu Ciudad, Simeon Trust o CST, RLT y Nombramiento.
    - Si el nombre tiene **dos tipos** (por ejemplo `4 - Paraguay Conferencia y Nombramiento`), la carpeta queda en «Revisar» para elegir uno o separarla en dos actividades.
  - Las fotos y videos de adentro pasan a la galería, enlazados (no copiados).
  - Lo que no reconoce (por ejemplo `Abril - Cohort NLT`, sin país) queda marcado **«Revisar»** para completarlo antes de confirmar.
  - Las evaluaciones presenciales que ya existen en la app (por ejemplo `3 - Guatemala Assessment`) se vinculan, no se duplican.
  - **Al registrar una actividad nueva en la app,** se crea su carpeta en el Drive con el mismo formato (`Año / MM - País Ciudad Tipo`), así el Drive y la app quedan ordenados igual.
- **Quién ve y carga:** el equipo y los administradores. **[a validar: si los evaluadores o los plantadores también ven las actividades]**
- **Fotos con personas:** se usan solo dentro de la app. Publicarlas en redes es otra decisión, aparte.

## 9c. Presupuesto por región

Sale de la descripción del puesto: ejecutar el presupuesto, presentar reportes financieros e informes posteriores a cada evento.

- **Presupuesto anual por región:** el coordinador carga cada año el monto asignado a cada una de las 6 regiones, en USD.
- **Gastos:**
  - Cada gasto tiene región, evento o actividad (o «gasto general de la región»), fecha, **categoría general**, monto, detalle y recibo (foto o PDF).
  - Las categorías son: lugar, alojamiento, comidas, viajes y traslados, materiales e impresión, ofrendas y honorarios, y otros.
- **Vista:**
  - Arriba, el total de la red: presupuesto, gastado, disponible y porcentaje usado.
  - Una tarjeta por región, con lo disponible, una barra de uso (que cambia de color cerca del límite o si se pasa), lo gastado y la cantidad de eventos.
  - **En qué se gastó:** una barra por categoría, para toda la red o para una región.
  - **Gastos por evento:** cada evento muestra cuánto se gastó y **cuánto le quedó a la región después**, con el detalle por categoría y un aviso si falta algún recibo.
- **Años:** se cambia de año y se ve cada presupuesto por separado.
- La app **solo registra**: no hace pagos, transferencias ni reembolsos.
- Estos datos alimentan el reporte anual.
- **Líderes de región:** ven el presupuesto asignado a su región y **registran sus propios gastos**, con categoría, detalle y recibo. Cada gasto queda marcado con quién lo cargó. Los administradores ven y revisan todo.
- **Moneda:** todos los montos van **solo en dólares (USD)**.

## 9d. Reporte anual

- **Elegir el año:** todo se calcula solo con lo que hay en la app.
- **Lo que incluye:**
  - Nuevos contactos.
  - Personas en el pipeline, por etapa y por región.
  - Evaluaciones presenciales del año, con evaluados y recomendados.
  - **Nuevas iglesias miembro**: las plantaciones que entran y las establecidas.
  - **Actividades** por mes, por tipo y por región, con cantidad de fotos.
  - ~~Presupuesto asignado y gastado por región~~: sacado el 8 dic 2026. El presupuesto no va en ningún reporte, ni interno ni público; se ve solo en Gestión › Presupuesto.
- **Descarga en PDF en español o en inglés.** En inglés se traducen las etapas, los tipos de actividad, las regiones, las fechas y el formato de los montos, para la red global.
- Mientras no haya historial, el pipeline de años anteriores muestra el estado actual. Desde que la app esté en uso, se guarda el cierre de cada año.
- **Formato boletín (3 dic 2026):** el reporte es una página con diseño de la marca, pensada para sustentadores y partners (componente `Boletin.svelte`, datos de la función `reporte_datos`). Secciones:
  1. Carta de apertura.
  2. El año en números.
  3. El pipeline: texto, barras por etapa (con qué es cada una) y por región, y cuántos avanzaron a cada etapa en el año.
  4. Evaluaciones presenciales.
  5. Iglesias y plantaciones: las que llegaron a las 3 autos, las nuevas iglesias miembro y las plantaciones en Cohort 2 con su avance en las autos.
  6. Actividades, con foto de portada y descripción.
  7. Cierre. (La sección «Presupuesto», que veía solo el equipo, se sacó el 8 dic 2026.)
- Los textos se arman solos con los datos, en la voz de `marca/guia-de-voz.md`. La carta de apertura y el cierre de cada año se pueden reemplazar con «Escribir carta del año», en español y en inglés.
- Se descarga con «Imprimir o guardar PDF», que deja solo el boletín. Las fotos se ven en la app publicada, que es la que tiene acceso al Drive.

## 9d-bis. Link público para sustentadores (3 dic 2026)

- Desde Gestión › Reporte anual › «Link público», el administrador o Dirección crean un link (`/p/<token>`) para compartir sin que la otra persona cree una cuenta. Se puede **apagar** en cualquier momento, y desde ese momento deja de funcionar.
- **Lo que ve quien tiene el link:**
  - **Red:** el mapa, con las iglesias miembro y sus pastores (establecidas y plantaciones en Cohort 2) y su avance en las 3 autos. Del pipeline, **solo números** por etapa y región, nunca nombres de aplicantes ni de quienes están en proceso.
  - **Actividades:** todas, con todas sus fotos y videos (decisión de Facundo). Nunca los gastos.
  - **Reporte anual:** el boletín, sin el presupuesto.
- **Lo que nunca ve:** fichas, próximas acciones, evaluaciones individuales, notas, gastos ni presupuesto.
- La base revisa el token en cada consulta (funciones `publico_red`, `publico_actividades`, `publico_medio` y `reporte_datos`). Las tablas siguen cerradas para quien no tiene cuenta, y los buscadores no indexan el link.

## 9e. Medios y marca

- **Marca:**
  - Logos oficiales para descargar, con su uso recomendado.
  - Colores, con un clic para copiar el código.
  - Tipografías.
  - Resumen de la guía de voz.
  - Plantillas de Canva de la cuenta de Acts 29.
- **Banco de fotos:**
  - Todas las fotos de Actividades, filtradas por región y año.
  - Cada foto tiene la marca **«Apta para redes»**, para indicar que se puede publicar (por ejemplo, porque las personas que aparecen dieron su permiso), y el filtro «solo aptas».
  - Se abren en el visor.
- **Publicaciones en las redes** (reemplaza a «Pedidos de material»):
  - Es la pestaña donde los líderes de región y los pastores mandan material e información de lo que hicieron, para publicarlo y para guardarlo en el Drive y en Actividades.
  - Inserta el formulario de Google **«Historias de la red Acts 29 América Latina»** (`forms.gle/S4oUjgCyLK8SkyxVA`).
  - Tiene un botón para abrirlo en otra pestaña y otro para copiar el link y compartirlo.
  - **El formulario pide iniciar sesión con Google** (por ejemplo, para subir fotos). Dentro de la app se ve solo si la persona ya tiene su sesión de Google iniciada y el navegador lo permite; si no, se abre en otra pestaña.
  - **Lo que ven quienes lo completan:**
    1. Facundo recibe el aviso.
    2. Las fotos y videos quedan en el Drive.
    3. El material se usa para las redes y para registrar la actividad.
  - La revisión y la programación de las publicaciones las hace el administrador; no aparecen en esta pestaña.
  - **Por dentro:** el formulario ya tiene un **webhook** que avisa a OpenBot para preparar los diseños.
  - **A futuro:** la app lee las respuestas (desde la hoja de cálculo del formulario) y propone crear la actividad con esos datos y fotos, para que el coordinador la confirme. **[a validar]**
- **Programador de publicaciones** (reemplaza a Buffer; solo administradores):
  - **Publica de verdad, no es solo planificación.** A la hora programada, un proceso automático (Supabase con tareas programadas y funciones del servidor) publica usando las **API oficiales**, sin costo:
    - **Instagram** (API de publicación de contenido de Meta): post de una foto, **carrusel** (hasta 10 fotos o videos), **reel** e **historia**. Requiere que la cuenta sea profesional (empresa o creador) y esté vinculada a la página de Facebook. Instagram permite hasta unas 50 publicaciones por API cada 24 horas.
    - **Facebook** (página): posts, carruseles, reels e historias, con la programación propia de la página.
    - **YouTube**: videos con fecha de publicación programada.
    - Solo Instagram, Facebook y YouTube; Spotify queda afuera.
  - **Sin límite de 10 publicaciones** como Buffer gratis: el límite lo ponen las API.
  - **Costos:**
    - **Meta (Instagram y Facebook):** la API no cobra por uso. Hace falta una app de Meta para desarrolladores (gratis) y pasar la **revisión de la app** de Meta para el permiso de publicación. Esa revisión es gratuita, pero lleva tiempo y puede pedir verificar la organización.
    - **YouTube:** la API es gratuita, con una cuota diaria que alcanza para unos pocos videos por día. **Ojo:** según Google, los videos que suben proyectos de API sin verificar pueden quedar como **privados** hasta pasar una auditoría gratuita de Google. Hay que pedirla al configurar.
  - **Vista:** calendario mensual y **cola** con las próximas publicaciones; cada una con su tipo, sus redes, la fecha y la hora, y su estado (borrador, para revisar, programada, publicada, error).
  - **Conexión para bots (API y servidor MCP):**
    - OpenBot, BrokBot y Claude pueden manejar el calendario sin abrir el navegador.
    - La app ofrece una **API** y, sobre ella, un **servidor MCP**. El MCP es el formato de herramientas que usan Claude y otros asistentes.
    - **Herramientas:** listar publicaciones, ver el banco de fotos (solo las aptas para redes), crear publicación, subir archivo, actualizar, programar y cancelar.
    - **Cada bot tiene su propia clave y su permiso:**
      - «Solo lectura».
      - «Crea para revisar»: queda en estado «Para revisar» y te llega un aviso.
      - «Puede programar directamente».
    - Lo que crea un bot queda marcado con su nombre.
    - Por defecto, los bots crean para revisar. El permiso para programar directamente lo da el administrador a cada bot.
    - Las claves se pueden revocar en cualquier momento.
  - **Editor de publicaciones:**
    - Se elige el tipo (post, carrusel, reel, historia o video de YouTube) y la app limita las redes y los archivos según lo que permite cada tipo.
    - Se suben fotos o videos, o se eligen del **banco de fotos** (solo las «aptas para redes»).
    - Texto con contador de 2200 caracteres y hashtags de la red.
    - **Vista previa** al estilo Instagram, vertical para reels e historias.
  - **Nada se publica sin aprobación:** para programar hay que confirmar «Revisé el texto, los archivos y los permisos de las fotos». Si una publicación falla, queda en «Error» con el motivo y avisa al coordinador.
  - **Configuración inicial (una vez):** crear una app de Meta y conectar con permiso de publicación la cuenta de Instagram, la página de Facebook y el canal de YouTube. Las claves quedan guardadas del lado del servidor, nunca en el navegador. **[pendiente: hacerlo con Facundo cuando se construya]**
  - **Alternativa** si la configuración de Meta se complica: que **OpenBot** publique a la hora programada (ya tiene Instagram, Facebook y YouTube conectados por Composio), leyendo la cola de la app.
- **Respaldo:** todo lo generado se guarda en el Drive de Acts 29 (`Medios / Año / Pieza`) y se enlaza desde la app.
- El diseño de las piezas se sigue haciendo con Claude, Canva u OpenBot.

## 10. Reportes

- **Estado por región y etapa:** cuántos hay por subregión, país y etapa, con altas, bajas y avances del período. Se exporta en español o en inglés.
- **Trabados y vencidos:** un reporte semanal de quién está frenado, hace cuánto y quién tiene que actuar.
- **Paquete para evaluadores** (ver la sección 9).

## 11. Datos e integraciones

- **Pipeline Dashboard (Google Sheets, cuenta de Acts 29):** es la **fuente oficial** de la red. La app lee y escribe los campos que el Sheet tiene. Diseño acordado el 27 nov 2026 (detalle en `app/SINCRONIZACION-SHEET.md`):
  - Va en los **dos sentidos**, en cinco campos: etapa, país, ciudad, email e iglesia. El nombre sigue saliendo de Notion; la fecha de evaluación del Sheet pasa al historial.
  - **Automática** (acordado el 2 dic 2026): cada cambio relevante en la app (los campos que ya se sincronizan con el Sheet y Notion) llega solo, en segundos. Un trigger de Supabase anota el cambio en una cola y avisa a la app (`/api/sync`); un reloj cada minuto reintenta lo que quedó (esperando más tras cada error) y otro **cada hora** trae lo editado a mano en el Sheet o Notion. Reemplaza la corrida de los lunes. **Avisos al instante (4 dic 2026):** lo editado a mano en el Sheet o en Notion ya no espera la vuelta de cada hora: Google Drive avisa a `/api/sync/drive` cuando cambia el archivo del Sheet (suscripción `files.watch`, que Google vence a las 24 h y el reloj `sync-avisos-renovar` renueva cada 12 h) y Notion avisa a `/api/sync/notion` (webhook de la integración «Pipeline A29», firmado con HMAC; la clave de verificación queda en `private.sync_secretos` y se puede copiar desde *Gestión › Sincronización*). El aviso solo anota «externo» en la cola y pide una corrida; llega en uno o dos minutos. La vuelta de cada hora queda de respaldo. El botón **Sincronizar ahora** (*Gestión › Sincronización*, solo admin) queda de respaldo, junto con la última vez que cada destino salió bien y su último error. Una sola corrida a la vez.
  - **Destinos enchufables:** el Sheet y Notion son entradas de una lista (`app/src/lib/server/sync/motor.js`); Salesforce se suma ahí con la misma forma y toma solo la cola, los relojes y el estado en pantalla.
  - Lee y escribe con una **cuenta de servicio** (usuario robot de Google) del proyecto de Google Cloud de Acts 29. Su llave es un secreto de Cloudflare: nunca llega al navegador ni a GitHub.
  - Si cambió **solo un lado**, el otro se actualiza solo (en la app queda en el historial). Si cambiaron **los dos**, es un conflicto.
  - Las filas nuevas del Sheet no se crean solas en la app: la pantalla ofrece crearlas con un botón. En cambio, quien pasa a «Va al Dashboard» **se agrega solo** al final del Sheet (hasta 10 por corrida; si ya hay una fila con su nombre o email, se pregunta).
  - **Quién va al Dashboard** (campo de la ficha): «Va al Dashboard» (se prepara para plantar), «Todavía no» (prospecto con pocos datos; las fichas nuevas arrancan así) o «Anciano de su iglesia» (evaluado para seguir en su iglesia: nunca va al Sheet).
  - **Salidas:** abandonó, transición / ex pastor, en pausa o no recomendado → salen del mapa y del pipeline y quedan en **Pipeline › Archivo**, con motivo, fecha y nota. Si pasó a iglesia establecida, sigue en el mapa con su iglesia. Las fichas no se borran; Notion queda de respaldo.
  - Quien sale en la app (o pasa a anciano o a iglesia establecida) **se quita solo** del Sheet (decidido el 2 dic 2026). Freno: si son más de 5 de golpe no se borra ninguna y quedan en «Para sacar del Sheet» con su botón. Si otro administrador borra la fila a mano en el Sheet, se respeta: sale del pipeline y la app pide el motivo.
- **Notion:** guarda la información extra que el Sheet no tiene. Se sincroniza en los dos sentidos (diseño del 27 nov 2026, detalle en `app/SINCRONIZACION-SHEET.md`):
  - Notion manda en los datos extra (nombre, WhatsApp, nacimiento, dirección, esposa, redes, coach, próxima acción, formularios); la app, en etapa, región y Status, que se escriben en Notion como respaldo.
  - **Email, país, ciudad e iglesia van y vienen (17 dic 2026).** Antes la app siempre los pisaba en Notion, así que un cambio hecho ahí se revertía en la corrida siguiente (pasó al renombrar una iglesia de México). Ahora gana el lado que cambió: lo editado en Notion llega a la app y, en la corrida que sigue (uno o dos minutos), al Sheet. Si la iglesia es de la red, se renombra la iglesia: vale para todos sus pastores, en la app, en sus páginas de Notion y en el Sheet, y queda en el historial de cada uno. Un vacío en Notion no borra nada.
  - **Si cambiaron los dos lados, gana el más reciente** (la fecha de edición de la página de Notion contra la de la ficha o la iglesia en la app), en los datos extra y en estos cuatro campos, y queda anotado en el historial. Solo si falta una de las fechas queda como conflicto para elegir.
  - El nombre de una iglesia de la red también se cambia desde la ficha de cualquiera de sus pastores (*Editar datos › Nombre de la iglesia*, solo admin); antes ese campo no aparecía.
  - Las fichas nuevas de Notion se crean solas en la app como «todavía no»; si se parecen a alguien, se pregunta. Si alguien marca en Notion Transición, Archivado o Ancianos, la app pregunta antes de aplicarlo.
  - Corre junto con el Sheet, en la misma corrida automática (y con el mismo botón de respaldo).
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
  - Entre el Sheet y la app, gana el lado que cambió; si cambiaron los dos, conflicto. En los campos extra, gana Notion.
  - Entre Notion y la app (17 dic 2026), gana el lado que cambió y, si cambiaron los dos, el editado más tarde. Etapa, región y Status siguen yendo solo de la app a Notion.
  - Si un dato no coincide entre fuentes, la app **no pisa nada sola**: muestra el conflicto (qué dice cada fuente) y el coordinador elige.
  - **[pendiente]** Definir el lugar del portal en este orden cuando esté la API, con Alex.
- **«Fecha miembro A29» (4 dic 2026):** la propiedad de Notion se sincroniza con la iglesia de cada pastor, no con la persona.
  - En la app se guarda la fecha completa y el año. El año es el que usan «Miembro desde» en el mapa y «Nuevas iglesias miembro» en el reporte anual.
  - Gana el lado que cambió: si cambió en Notion, se trae a la app; si se cambió desde la ficha (fila «Miembro de A29 desde», con «Cambiar fecha»), se escribe en Notion en la próxima sincronización. Se escribe también en las páginas de los demás pastores de la misma iglesia.
  - Si alguien tiene la fecha en Notion pero en la app no tiene iglesia vinculada, el resumen de Sincronización lo nombra.
- **Evaluaciones presenciales ↔ actividades (4 dic 2026):** una evaluación y su actividad con fotos se vinculan solas cuando coinciden el país y las fechas (±3 días), sea cual sea la que se cree primero, también al importar del Drive. Así en Actividades no aparece una tarjeta duplicada sin fotos. Monterrey 2026 (actividad 8043 y evaluación 7007) se unió a mano.
- **Aplicantes y evaluadores con buscador (4 dic 2026):**
  - Para agregar aplicantes hay un buscador (por nombre, ciudad o país) en lugar del menú largo, con dos grupos: «En el pipeline» y «Salieron del pipeline (Archivo o en pausa)». Los segundos se registran en la evaluación con su recomendación, sin volver a entrar al pipeline. Así se cargaron los no recomendados de Guatemala 2026.
  - Los evaluadores se buscan entre los **pastores de la red** (iglesias miembro y plantaciones en Cohort 2) o entre quienes **evaluaron antes**. Al elegir uno se completan nombre y email, y el evaluador queda unido a su ficha (`assessment_event_evaluators.person_id`; su nombre lleva a la ficha). Si no está en ninguna lista, se escribe el nombre a mano como antes.
  - El buscador es un componente propio (`Buscador.svelte`), con teclado (↑ ↓ Enter Esc), para reutilizar en otras listas largas.

## 12. IA (fuera de la app, US$0)

La app **no** llama a ninguna IA. Toda la IA corre en OpenBot o Claude Code, con la suscripción de Facundo, y deja los resultados guardados en la app:

- Responder dudas sobre el manual, el pipeline y los pasos, con los PDF como referencia.
- Sugerir próximos pasos y redactar borradores de email.
- Resumir fichas para el coordinador o los evaluadores, señalando posibles red flags.
- Proponer quién está listo para una evaluación presencial, armar grupos y aprender de logísticas anteriores.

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
- **Reglas para el celular (revisión del 26 nov 2026, ya aplicadas en la maqueta):**
  - Nada se sale de la pantalla hacia los costados.
  - **Toques cómodos:** botones de al menos 40–44 px de alto; los chips que se tocan tienen al menos 34 px.
  - **Textos legibles:** nada por debajo de 11,5 px, salvo los rótulos de los gráficos.
  - **Campos de 16 px:** así el iPhone no hace zoom al escribir.
  - **Menú abajo**, al alcance del pulgar, respetando la zona del gesto de inicio (*safe area*). Las sub-pestañas y las pestañas de Medios van en una sola fila que se desliza.
  - **Tarjetas:** los estados («Te toca a ti», vencimientos, etc.) van debajo del nombre, para que el texto no quede apretado en una columna angosta.
  - **Inicio:** el mapa deja ver el saludo debajo, para invitar a bajar. «Te toca a ti» muestra 5 tareas y el resto con «Ver las N tareas».
  - **Ventanas** (ficha, editor de publicaciones, asistente) se abren como hoja desde abajo. En el recorrido de la ficha solo se nombra la etapa actual.
  - **Evaluaciones:** la lista va arriba y el detalle abajo. Al tocar una evaluación baja al detalle, y hay un atajo «Ver todas las evaluaciones» para volver.
  - **Formularios largos** (Mi perfil): la barra «Descartar / Guardar cambios» queda siempre visible, arriba del menú.
  - Botones con nombres cortos cuando no entran (p. ej. «Editar presupuesto», «Fotos», «Programador»).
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

La app está completa en **español e inglés**, y cada usuario elige su idioma. El paquete para evaluadores, los recordatorios automáticos, el reporte semanal, los emails tipo y el reporte anual también salen en los dos idiomas (cada uno elige su idioma aparte).

## 15. Costos e infraestructura

- **Meta:** US$0 por mes, con planes gratuitos de hosting y base de datos.
- **Stack aprobado (26 nov 2026):**
  - **Supabase:** base de datos, login con Google y por link de email, archivos y permisos por rol dentro de la base.
  - **SvelteKit:** la app web. Es liviana y buena para animaciones.
  - **Hosting gratuito:** Vercel, Netlify o Cloudflare Pages; se elige al arrancar.
- **Límites del plan gratuito de Supabase:**
  - 1 GB para documentos. Los PDF de formularios e informes pueden ocupar varios MB cada uno. Si el espacio no alcanza, los documentos pasan a una carpeta privada del Drive de Acts 29 y la ficha guarda solo el link. **[a validar cuando haya volumen real]**
  - No hay copias de seguridad automáticas. Se suplen con una exportación periódica al Drive de Acts 29.
    - **Copia diaria al Drive (11 dic 2026):** todos los días a las 3:30 (hora de Uruguay) un reloj de Supabase le pide a la app (`/api/respaldo`) una copia de toda la base: las tablas del esquema `public` (las nuevas entran solas), el mapa de la importación, los usuarios (solo id y email) y la lista de archivos guardados (sin los archivos). No lleva las claves de Instagram, Facebook, YouTube, bots ni avisos. Se sube comprimida (`pipeline-a29_AAAA-MM-DD_HHMM.json.gz`) a una carpeta **privada** de una unidad compartida del Drive (`DRIVE_RESPALDOS_ID`, compartida con la cuenta de servicio). Quedan las últimas 30 y, de antes, la primera de cada mes; el resto va a la papelera del Drive. En *Gestión › Sincronización* se ve la última copia, los errores y el botón **Hacer una copia ahora** (solo admin). Para volver a cargar una copia: `app/scripts/restaurar-respaldo.mjs` (pasos en `docs/copias-de-seguridad.md`). Por ahora la copia entera viaja en un solo pedido; si la base crece a decenas de MB, habrá que partirla.
  - El proyecto se pausa después de una semana sin uso.
- **Buscador de direcciones:** Geoapify (datos de OpenStreetMap), plan gratuito, US$0 y sin tarjeta (sección 5).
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
6. Evaluaciones presenciales: pantalla, asistente y paquete para evaluadores.
7. **Actividades:** registro, línea de tiempo, fotos e importación desde el Drive.
8. **Presupuesto** por región y **reporte anual** (PDF en español e inglés).
9. **Medios y marca:** biblioteca de marca, banco de fotos, formulario «Historias de la red» y **programador de publicaciones** (Instagram, Facebook y YouTube).
10. Sincronización con el **portal de Acts 29**, cuando Alex habilite la API.

## 17b. Plan de lanzamiento (acordado el 26 nov 2026)

Objetivo: la app **en vivo en una dirección web**, con los datos reales de Notion y del Pipeline Dashboard, usada por el equipo y por los bots. El portal de Acts 29 y Salesforce quedan para más adelante.

**Paso 0 · Cuentas** (Facundo, guiado). Todas gratis y sin tarjeta, a nombre de la red y no de una persona:

| Servicio | Para qué | Cómo se crea |
|---|---|---|
| **GitHub** | Guardar el código, con historial de versiones. Repositorio **privado**. Los datos de las personas nunca van ahí. | Una **organización** de GitHub de Acts 29 Latinoamérica, creada desde la cuenta `faculuz` (GitHub permite una sola cuenta personal gratuita por persona). Más adelante se puede sumar a otros. |
| **Supabase** | Base de datos, ingreso con Google y permisos por rol. | Con la cuenta de Google de Acts 29. Servidor en São Paulo, el más cercano. |
| **Cloudflare Pages** | Publicar la página web. Se actualiza sola con cada cambio que llega a GitHub. | Con la cuenta de Google de Acts 29. Se elige frente a Vercel porque el plan gratuito de Vercel es para uso personal no comercial, y el de Cloudflare no tiene esa limitación. |
| **Geoapify** | Buscador de direcciones (sección 5). | Con la cuenta de Google de Acts 29. |

- Las contraseñas y los códigos de verificación los pone siempre Facundo; se guardan en su gestor de contraseñas.
- Las llaves de acceso (claves que la app usa para conectarse a estos servicios) van en un archivo privado del proyecto que nunca se sube a GitHub.

**Paso 1 · Construir la base** (Claude). La maqueta pasa a ser la app real: SvelteKit, Supabase, ingreso con Google y roles. Se publica con **datos de ejemplo** y solo entra Facundo, para revisar.

**Paso 2 · Datos reales.**
- Primero, un **ensayo de importación** de Notion y del Pipeline Dashboard, con una lista de lo que no cierra:
  - personas duplicadas;
  - iglesias con varios pastores;
  - direcciones sin ubicar;
  - estados viejos que no encajan con las etapas nuevas.
- Facundo corrige o decide, y después se carga de verdad.
- Desde ahí el Sheet se sincroniza solo y gana en los conflictos (sección 11).

**Paso 3 · Equipo.** Entran Mariana, Francisco y Alex con su cuenta de Google. Se usa una o dos semanas y se ajusta.

**Paso 4 · Bots.**
- OpenBot, BrokBot y Claude se conectan por la API y el MCP, cada uno con su propia llave y sus permisos (sección 9e).
- Empiezan con permisos chicos (leer) y se amplían de a poco: actualizar datos, crear borradores, programar publicaciones.
- Todo lo que hacen queda registrado.
- Con su uso diario, la base gratuita no llega a pausarse por inactividad.

**Paso 5 · Redes.**
- La revisión de Meta para publicar en Instagram y Facebook puede tardar semanas. Por eso **se pide en paralelo con los pasos 1 y 2**.
- Requisitos:
  - Instagram de Acts 29 como cuenta profesional, vinculada a la página de Facebook;
  - una página de política de privacidad en la misma web.
  - una página de **instrucciones para borrar datos**: `https://app.acts29latinos.com/data-deletion/` (11 dic 2026). Es un HTML estático en `app/static/data-deletion/index.html`, en inglés y español, sin JavaScript ni ingreso, para que el robot de Meta la lea igual que una persona. `robots.txt` deja pasar al robot de Meta solo a las páginas públicas (privacidad, términos y borrado); al resto sigue cerrado. `/borrar-datos` queda como versión dentro de la app;
  - el ícono de la app de Meta: `app/static/marca/icono-app-1024.png` (1024 × 1024, PNG).
- YouTube se activa en el mismo paso.

**Paso 6 · Android.**
- Primero, **app instalable desde Chrome** («Agregar a la pantalla de inicio»): tiene ícono propio, se abre a pantalla completa y es gratis.
- Si hace falta, después se genera un **APK** a partir de la misma app. Instalarlo directo en los teléfonos del equipo es gratis; publicarlo en la Play Store cuesta US$25, una sola vez.

**Más adelante:** el portal de Acts 29 (cuando Alex habilite la API) y Salesforce (cuando haya acceso).

**Dirección web:** se arranca con una gratuita de Cloudflare (`algo.pages.dev`). Un dominio propio, del estilo `app.acts29latinoamerica.org`, es opcional: unos US$10–15 por año, salvo que la red ya tenga uno. **[a decidir]**

## 18. Pendientes

Al día del 11 dic 2026. Lo resuelto pasó a §19 (historial). Donde dice «Facundo» es algo que solo puede hacer él.

**Alta**
- [ ] **Copias de seguridad de la base al Drive** (§15): construidas en la rama `respaldo-drive` (copia diaria a las 3:30 de Uruguay, últimas 30 más una por mes, botón «Hacer una copia ahora» en *Gestión › Sincronización* y script para restaurar, en `docs/copias-de-seguridad.md`). Falta: unir el PR, aplicar sus 2 migraciones con el OK de Facundo, crear la carpeta privada en una unidad compartida, compartirla con la cuenta de servicio y cargar `DRIVE_RESPALDOS_ID` en Cloudflare.
- [ ] **Meta** (17b Paso 5): página propia de instrucciones para borrar datos (`/data-deletion/`) e ícono de la app (`app/static/marca/icono-app-1024.png`), en preparación en la rama `meta-pagina-borrado`. Después, Facundo carga el link y sube el ícono en la app de Meta.
- [ ] **Página de Facebook** (Facundo): que alguien que administre «Acts29 Latinoamérica» acepte el pedido de acceso del 28 nov 2026; después, «Conectar Facebook» en el programador (detalle en §19, Programador segunda parte).
- [ ] **Auditoría de la API de YouTube** (Facundo): enviar el pedido (borrador en `AUDITORIA-YOUTUBE.md`). Hasta entonces, los videos que sube la app quedan privados.

**Media**
- [x] **Inglés del paquete PDF y de los recordatorios** (§8, §9): publicado, con la migración `recordatorios_idioma` aplicada el 27 dic 2026. Cada recordatorio sale en el idioma de la cuenta del plantador; sin cuenta vinculada, sale en español.
- [ ] Revisar las 4 fichas viejas de Notion que la importación dejó afuera («Notion: fichas para revisar»): crearlas en la app o dejarlas afuera.
- [ ] Ubicar las iglesias con dirección exacta: 3 con dirección escrita que el buscador no encuentra y 46 sin dirección. Las completan sus pastores desde «Mi perfil» o el equipo con el buscador.
- [ ] Actividades sin importar por falta de país: «Phillipe visit» (mar 2023), «2020 Agosto - zoom» y las subcarpetas TXE, NLT 2018, Éxodo y Retiro General. Decidir el país o dejarlas afuera.
- [ ] Bots: crear las llaves reales de OpenBot y BrokBot en *Gestión › Bots* y configurarlas en cada bot.

**Baja o a futuro**
- [ ] Portal de Acts 29: plan A con la API cuando Alex la habilite; mientras tanto, plan B (§11), con la lista «pendiente de actualizar en el portal» todavía sin construir.
- [ ] Salesforce, cuando haya acceso (§11).
- [ ] Ideas **[a validar]**: registro de quién ve o cambia las fichas sensibles (§16), si Alex tiene «Mi perfil» (§6.2), leer el formulario «Historias de la red» para proponer actividades (§9e) y qué hacer cuando se llene el 1 GB de documentos (§15).

**Hecho en diciembre 2026**
- **Mapa y celular (30 nov–2 dic):** etiquetas de ciudades que no se pisan, regiones y números más grandes, nombres en Montserrat con halo, el norte se desvanece en el celular y el menú vuelve abajo con las sub-pestañas.
- **Ficha (1 dic):** Acciones arriba, a todo el ancho y en tres bloques (Seguimiento, Comunicación, Ficha y acceso).
- **Medios y programador (1–4 dic):** Publicaciones primero; lista por día y calendario semanal; una publicación para varias redes; pestañas como el Pipeline y visor de fotos; diseños subidos por bots; «Pasar a la cola» con fecha; arrastrar una publicación a otro día. Arreglo: el banco de fotos aptas volvía vacío.
- **Sincronización automática con el Sheet y Notion (2 dic)** y **al instante (4 dic):** avisos de Google Drive para el Sheet y webhook de Notion, con el recuadro «Avisos al instante» en *Gestión › Sincronización*.
- **Rol «Dirección de la red» (3 dic):** el seguimiento queda solo para el coordinador.
- **Reporte anual tipo boletín y link público para sustentadores (3 dic, §9d y §9d-bis):** inglés por defecto en el link. Desde el 8 dic, sin la sección de presupuesto, ni en el interno ni en el público.
- **Evaluaciones (3–4 dic):** unidas a su actividad; «Fecha miembro A29» desde Notion; buscador para sumar aplicantes y evaluadores (los pastores de la red quedan unidos a su ficha); se pueden sumar quienes salieron del pipeline.
- **Equipo y accesos (4 dic):** en *Gestión*, ver quién tiene acceso, dar acceso (invitación o al instante), quitar roles y borrar invitaciones.
- **Actividades (4–10 dic):** la línea de tiempo es la vista por defecto, con tarjetas más grandes y legibles en el celular; al registrar una actividad se reutiliza la carpeta del Drive si ya existe.
- **Proyecto de Claude (11 dic):** CLAUDE.md al día e instrucciones para el coordinador y los hilos; cada cambio llega por PR.
- **Inglés del paquete para evaluadores y de los recordatorios (11 dic):** ver arriba, en Media.
- **«Events» en inglés (29 dic):** en la app, el link público y el reporte anual, «Actividades» se traduce «Events» y ya no «Activities». En español y en las direcciones (`/actividades`) no cambia nada.

## 19. Historial de lo resuelto (nov 2026)

Lo que estaba en la lista de pendientes y ya se resolvió, con el detalle de cómo quedó configurado.


- [x] Validar las etapas y los pasos internos (4.1).
- [x] Confirmar qué países entran en cada subregión.
- [x] Confirmar que todas las etapas lleven «próxima acción + responsable + fecha límite».
- [x] Definir qué ve el plantador si no es recomendado o si está en pausa.
- [x] Traducir el Status viejo de Notion a las etapas nuevas.
- [x] Decidir si Canadá entra en el mapa (no entra).
- [x] Definir el tono de las plantillas de email (de «tú», firmadas por Facundo). La reescritura se hace al cargarlas en la app.
- [x] Decidir qué fuente gana cuando hay conflicto (gana el Sheet y la app avisa).
- [x] Elegir el calendario para la agenda (link externo, hoy Notion Calendar).
- [x] Juntar los logos (Drive de Acts 29) y la referencia visual (guía de marca).
- [x] Revisar en Notion la estructura actual de las fichas y los emails tipo.
- [x] Aprobar el stack técnico (Supabase + SvelteKit).
- [x] Confirmar el nombre del tipo de actividad: «Acts en tu ciudad» (sale de las carpetas del Drive).
- [x] Revisar la carpeta de eventos del Drive de Acts 29 para diseñar la importación.
- [x] Tipos propios confirmados: Taller Simeon Trust, Reunión del RLT y Nombramiento.
- [x] Se importa también `Archivo 2018-2023`.
- [x] Carpetas «Para revisar» del Drive de eventos (28 nov 2026): se importaron 17 actividades con 1.124 fotos y videos. Los países salieron de los documentos de cada carpeta o los confirmó Facundo (Simeon Trust mar 2024 en Costa Rica, Retiro de matrimonios Cono Sur oct 2025 en Uruguay, RLT jul 2025 en Guatemala). Las carpetas que mezclaban eventos («2018 o antes», «2019 / Colombia», «Simeon Turist») se separaron en una actividad por subcarpeta.
  - **Quedan sin importar:** «Phillipe visit» (mar 2023, sin país), «2020 Agosto - zoom» (evaluación virtual, sin país), y las subcarpetas TXE, NLT 2018, Éxodo y Retiro General (sin país). España y EE. UU. («otros») quedan afuera porque no son de la red latina.
  - Las colecciones del banco general que eran copias de estas carpetas (Simeon Trust mar 2024, Cohort NLT abr 2024 y Paraguay 2026) se quitaron del banco (las 18 copias siguen en el Drive); las fotos aptas ahora son los originales de cada actividad. Total: 324 fotos aptas para redes.
- [x] Ajustes del 30 nov 2026 (pedido de Facundo):
  - El reporte semanal «Trabados y vencidos» y el aviso «una publicación programada no salió» van solo a americalatina@acts29.com (no a todos los administradores). Se cambia en *Gestión › Recordatorios › Lo recibe*.
  - Al cambiar de sección, la pestaña tocada se marca al instante y, si tarda, aparece una barra dorada arriba.
  - Barras de desplazamiento, menús desplegables y calendario con el diseño de la app. El calendario es propio (`Calendario.svelte`, sin dependencias) y se usa en todos los campos de fecha en computadora; en el celular queda el selector del teléfono. Los menús usan `appearance: base-select` (Chrome y Edge); en otros navegadores la lista abierta es la del sistema.
  - Idioma también en el menú de la foto («View in English» / «Ver en español»): se guarda en Mi cuenta.
  - Velocidad entre secciones (medido en la app publicada, datos de una pantalla):
    - la sesión se verifica con la firma del token (ES256, `getClaims`) en vez de preguntarle a Supabase en cada pedido;
    - la carga general (roles, perfil, mensajes) sale en una sola tanda;
    - Medios pide a la base solo la página que se ve (vista `banco_fotos`);
    - Actividades muestra la pantalla enseguida y las fotos llegan después;
    - Presupuesto, Evaluaciones, Sincronización, Medios y Actividades piden sus datos junto con la revisión del permiso.
    - Resultado: Medios de 2,9 s a 0,5 s; Actividades de 1,4 s a 0,47 s; Mi cuenta, Presupuesto y Personas de 0,87 s a 0,46 s; Inicio de 0,95 s a 0,51 s.
  - «Te toca a ti»: la etiqueta de vencimiento va debajo del texto (se salía del recuadro).
- [x] Definir si los evaluadores o los plantadores ven la sección Actividades: no la ven; queda para administradores, líderes y miembros (decisión de Facundo, 28 nov 2026).
- [x] Paso 0: crear la organización de GitHub (`Acts29-Latinoamerica`), el proyecto de Supabase (`pipeline-acts29`, São Paulo) y las cuentas de Cloudflare y Geoapify (proyecto «Pipeline»), todas a nombre de Acts 29 (17b). La API key de Geoapify la guarda Facundo y va en el archivo privado `.env`.
- [x] Plugin de Supabase instalado solo en este proyecto: las guías en `.claude/skills/` y la conexión en `.mcp.json`, limitada al proyecto `pipeline-acts29`. Falta que Facundo lo autorice entrando a Supabase en una sesión nueva.
- [x] Al publicar la app: limitar la API key de Geoapify a la dirección web de la app, para que no la puedan usar desde otros sitios. (Hecho el 26 nov 2026: las dos claves solo aceptan pipeline-a29.pages.dev y localhost:5173.)
- [x] Paso 1 terminado (26 nov 2026): app publicada en https://pipeline-a29.pages.dev con datos de ejemplo; código en el repositorio privado Acts29-Latinoamerica/acts29-pipeline.
- [x] Dar acceso de lectura al Pipeline Dashboard (Sheet) con la cuenta de Google de Acts 29. (americalatina@acts29.com ya lo lee; pestaña Latam.)
- [x] Paso 2 terminado (27 nov 2026): datos reales cargados en la app (200 personas, 52 iglesias, 3 evaluaciones presenciales), con las decisiones de Facundo sobre el ensayo (`app/importar/`). Antes se corrigieron el Sheet y Notion. Se borraron los datos y las cuentas de prueba.
- [x] Pendientes de datos de la carga: el email y la ciudad que faltaban, corregidos en la app, el Sheet y Notion (27 nov 2026).
- [x] Sincronización con el Pipeline Dashboard construida (27 nov 2026): en los dos sentidos, los lunes y con un botón, con los conflictos en *Gestión › Sincronización* (§11, `app/SINCRONIZACION-SHEET.md`). Probada con datos inventados (19 pruebas).
- [x] Sincronización puesta en marcha (27 nov 2026): cuenta de servicio `pipeline-sheet`, secretos en Cloudflare, Sheet compartido como editor, migraciones aplicadas y app publicada.
- [x] Quién va al Dashboard, salidas y pestaña Archivo (27 nov 2026): publicado. Primera corrida: 138 personas unidas a su fila, 0 conflictos.
- [x] Clasificar a quienes quedan en «Esperando para el Sheet»: los 13 se agregaron al Sheet (decisión de Facundo, 28 nov 2026). Quedan 148 personas unidas a su fila.
- [x] Sincronización con Notion (§11) en marcha (27 nov 2026): conexión «Pipeline A29», `NOTION_TOKEN` en Cloudflare, migración aplicada y publicada. Primera sincronización: 200 fichas unidas, 97 páginas de Notion actualizadas (Status y datos del Sheet), 0 conflictos; la corrida siguiente ya no escribió nada.
- [x] Portada con solo el Pipeline Dashboard Latam (ancianos aparte, «todavía no» fuera) y filtro por Dashboard en Personas (27 nov 2026).
- [x] Fichas editables (27 nov 2026, solo admin): marcar hecho y cargar la próxima acción (texto, responsable, fecha), mover de etapa (y paso de Assessment) y editar datos; todo queda en el historial y llega al Sheet y a Notion en la próxima sincronización.
- [x] Paso 3 en marcha (27 nov 2026): invitación enviada a Mariana, Francisco y Alex desde americalatina@; guía «Cómo usar la app» (/ayuda), «Mi cuenta» (foto, nombre, cargo, WhatsApp, idioma) y textos de la app en tú.
- [x] Alertas §4.2 (27 nov 2026), plazos «más exigentes»: Reclutamiento 1 mes, Entrenamiento 6 meses, Assessment 3 meses, Cohort 1 6 meses, 18 meses sin llegar a Cohort 2, sin contacto 15 días y acción vencida. Se ajustan en `app/src/lib/alertas.js`. Arranque: 18 vencidas y 40 trabados de 138.
- [x] Evaluaciones presenciales, primera parte (27 nov 2026): publicada la lista, el detalle, el checklist, la logística y la recomendación (§9); en las realizadas se suman las personas que ya están en Cohort. Encabezado con más aire arriba y entre filas.
- [x] Paquete para evaluadores en PDF (27 nov 2026, §9): portada con datos, evaluadores (sin los que no pueden), programa y aplicantes; una página por aplicante con resumen, formularios, fortalezas, áreas de crecimiento y preguntas para la evaluación presencial. Marca Acts 29, numeración y «confidencial». Se arma en el navegador (`app/src/lib/paquete.js`), sin servicios externos; lo descargan administradores y evaluadores. Probado con datos inventados.
- [x] Emails tipo de las evaluaciones presenciales (27 nov 2026, §9): 5 plantillas basadas en las de Notion, reescritas de «tú» y firmadas con el nombre y cargo de «Mi cuenta» (invitación a 2 meses, aplicantes a 1 mes, evaluadores a 1 mes, recordatorio semanas antes y reporte de evaluación, este con copia a la esposa y a los evaluadores). La app sugiere la que toca según el cronograma. Textos en `app/src/lib/emails.js`.
  - **Cómo llegan a Gmail (cambio del 27 nov 2026, a pedido de Facundo):** «Crear borradores en Gmail» deja un borrador por persona en la cuenta de quien usa la app, y «Enviar ahora» los envía directo (con confirmación; no disponible para el reporte, que lleva un PDF por aplicante). El email a evaluadores adjunta solo el paquete en PDF. Usa la API de Gmail desde el navegador con un permiso temporal de Google (`gmail.compose`); no se guarda ninguna llave (`app/src/lib/gmail.js`). Queda registrado (borradores, enviado o marcado a mano) y se tilda el checklist. Sigue estando «Abrir en Gmail» por persona como alternativa.
  - **Configuración en Google Cloud** (proyecto `pipeline-a29-latinoamerica`): habilitar la API de Gmail, agregar el permiso `gmail.compose` en la pantalla de consentimiento y sumar `https://app.acts29latinos.com`, `https://pipeline-a29.pages.dev` y `http://localhost:5173` a los orígenes autorizados de JavaScript del cliente web. Mientras la app esté en modo prueba, Google muestra el aviso «app no verificada».
- [x] Emails tipo desde la ficha (28 nov 2026, §8, solo admin): botón «Email tipo» en Acciones. 14 plantillas nuevas de Notion, reescritas de «tú» y firmadas con «Mi cuenta», en español y en inglés (`app/src/lib/emails-ficha.js`):
  - **Antes:** interesados en Acts 29.
  - **Progreso:** recibimos tu solicitud inicial, invitación a una llamada (con el link de la agenda) y paso a Condiciones / Cohort 1.
  - **Aplicantes:** seguir con la aplicación (en Notion estaba vacía: texto nuevo) y condiciones terminadas (va a los evaluadores de su última evaluación presencial).
  - **Red flag, solo equipo:** liderazgo igualitario, predestinación y orden de la salvación, poca profundidad teológica, solicitud prematura, aplicantes solteros, pornografía y financiamiento.
  - **Bienvenida a Acts 29:** con copia a la esposa y copia oculta a website@acts29.com.
  - De las 21 de Notion, «Email - Reporte» repetía el reporte que ya estaba en Evaluaciones y «EMAILS» estaba vacía.
  - Igual que en Evaluaciones: borrador en Gmail, «Enviar ahora» con confirmación, «Abrir en Gmail» o «Marcar como enviado». Queda en el historial de la ficha y, si se envió, cuenta como contacto. Las plantillas sugeridas según la etapa aparecen primero.
  - Las 5 plantillas de Evaluaciones también tienen versión en inglés.
  - Mientras no existan los mensajes dentro de la app, las plantillas piden responder por email (no por la caja de comentarios de la plataforma vieja).
- [x] Asistente guiado para organizar una nueva evaluación presencial (28 nov 2026, §9, solo admin): botón «Organizar nueva evaluación presencial», con el diseño de la maqueta (`app/src/lib/components/AsistenteEvaluacion.svelte`). Sin IA.
  - Pregunta subregión, ciudad, fechas, lugar, aplicantes, evaluadores y logística:
    - **Ciudad:** sugiere las ciudades de evaluaciones anteriores de la región y las del catálogo.
    - **Fechas:** sugiere jueves y viernes a 5, 6 y 7 meses, o fechas exactas en el calendario.
    - **Aplicantes:** marca los que están en «Pronto para evaluación presencial» y pone primero los de la región.
    - **Evaluadores:** lista a quienes ya fueron evaluadores (y si tienen acceso a la app), y se pueden agregar otros con su email.
  - Muestra un resumen con el cronograma y los avisos (menos de 4 meses, menos de 3 evaluadores, quiénes no tienen acceso o lugar sin definir) y la crea como **borrador**, con aplicantes, evaluadores, logística y checklist.
  - Los evaluadores nuevos con email quedan **invitados con el rol de evaluador**: entran a la app con ese email. A los que no tienen email hay que invitarlos a mano.
  - El formulario anterior sigue como «O cargarla a mano» (sirve para cargar evaluaciones ya realizadas).
- [x] Vista del plantador (28 nov 2026, §7, entrega 4):
  - **El plantador** entra a `/plantador` y ve solo lo suyo:
    - su camino por las etapas y el paso de Assessment;
    - su próximo paso y su fecha, si le toca a él (si no, «Facundo está revisando tu proceso»);
    - sus condiciones, si está en Cohort 1, y el estado de sus formularios;
    - su iglesia, donde carga «dónde se reúnen» con el buscador de direcciones;
    - los documentos que le pedimos, para subirlos;
    - el botón para agendar una reunión y los mensajes con el coordinador.
  - **No recomendado o en pausa:** ve el mensaje pastoral (el de siempre o uno propio), las áreas de crecimiento que el coordinador decide compartir y la fecha posible de reevaluación. Nunca ve notas internas, informes ni red flags.
  - **El equipo** usa *Pipeline › Vista del plantador*:
    - la bandeja de mensajes, con los no leídos primero y un aviso en el menú;
    - la vista previa de cualquier persona, tal como la ve ella;
    - la invitación a la app: si ya tiene cuenta queda vinculada al momento, y si no, al entrar con su email;
    - los documentos que se le piden y lo que se comparte si no fue recomendado.
  - **En la ficha:**
    - «Escribirle» abre la conversación y puede avisarle por email desde el Gmail de quien escribe;
    - «Lo que ve en la app» lleva a su vista;
    - la plantilla nueva «Tu acceso a la app» le explica cómo entrar.
  - **Documentos (§6, solo equipo):**
    - los administradores suben PDF del portal, informes u otros, y se ven también los que entregó el plantador;
    - quedan en un almacenamiento privado de Supabase (tope de 15 MB por archivo) y se abren con un enlace temporal.
  - Mensajes, documentos e invitaciones quedan en el historial; un mensaje cuenta como contacto.
  - Probado en la base con un plantador inventado: solo ve su ficha, sus mensajes y lo que se le pidió; no ve «Solo equipo», historial, evaluaciones ni documentos del equipo; no puede escribir como equipo ni editar su ficha.
  - «Mi perfil» ya no aparece para quien está en proceso: es para pastores de iglesias miembro.
- [x] Recordatorios automáticos (§8) y reporte semanal «Trabados y vencidos» (§10), 28 nov 2026. Se envían con **Resend** (decisión de Facundo). Pantalla en *Gestión › Recordatorios*.
  - **Cuándo salen:** cada día a las 7:00 de Uruguay; el reloj de Supabase llama a `/api/recordatorios/diario` con el token del Sheet.
  - **Recordatorio al plantador**, solo si la próxima acción le toca a él, con fecha y email. Hay tres avisos y ninguno se repite para el mismo vencimiento:
    - faltan 3 días o menos;
    - ya venció (hasta 7 días después);
    - sigue vencido (de 8 a 30 días).

    Queda en su historial.
  - **Reporte semanal:** los lunes va a los administradores, con quién está frenado, hace cuánto, la alerta y a quién le toca. Hay un botón para mandarlo en el momento.
  - **Interruptor:** los recordatorios arrancan **apagados**. La pantalla muestra lo que saldría hoy y los últimos envíos, y tiene un botón «Mandarme una prueba».
  - Las fichas de ejemplo nunca reciben nada.
  - **Remitente:** `avisos@acts29latinos.com`. Las respuestas llegan a americalatina@acts29.com. Los dos se cambian en `RESEND_FROM` y `RESEND_REPLY_TO`.
  - Probado con datos inventados y un Resend falso. En la base, sin el token nadie lee la lista. Hoy, con los datos reales, solo 2 personas tienen una próxima acción a cargo del plantador.
  - Lógica en `app/src/lib/server/recordatorios.js`. Para ajustar los días, cambiar `planificar()`.
- [x] Resend en marcha (28 nov 2026): dominio verificado, `RESEND_API_KEY` en Cloudflare, la prueba llegó bien y los recordatorios están **prendidos**. Detalle de la configuración: la cuenta de Resend y el dominio `acts29latinos.com` (región São Paulo, solo envío). En Squarespace se cargaron 3 registros: TXT `resend._domainkey`, CNAME `send` y CNAME `rsend`. **No** se cargó el MX de recepción, porque el correo del dominio sigue en Google. Pasos que se siguieron:
  - crear la cuenta en resend.com con la cuenta de Google de Acts 29;
  - verificar el dominio `acts29latinos.com` con los registros DNS en Squarespace;
  - crear la API key y cargarla en Cloudflare como secreto `RESEND_API_KEY`;
  - mandarse una prueba y prender el interruptor.
- [x] Actividades (28 nov 2026, §9b, entrega 7), con el diseño de la maqueta.
  - **Vistas:** por región (tarjetas con portada) y línea de tiempo por año y mes, con búsqueda, filtros por región y tipo, y resumen arriba. Las evaluaciones presenciales realizadas aparecen solas.
  - **Detalle:** datos, lugar, galería y visor (flechas, teclado, deslizar en el celular, «Foto 3 de 12», videos que se reproducen ahí). El administrador marca cada foto como «Apta para redes» y elige la portada.
  - **Registrar actividad:** lo hacen los administradores y cada líder en su región. Al guardarla, la app crea su carpeta en el Drive («Año / MM - País Ciudad Tipo»).
  - **Subir fotos y videos:** el navegador los manda directo al Drive con un enlace de un solo uso que abre la app, sin pasar la llave. Hasta 1 GB por archivo.
  - **Importar desde Drive** (`/actividades/importar`, solo administradores):
    - recorre la carpeta de eventos: años, el Archivo, carpetas de mes con subcarpetas;
    - lee el nombre de cada carpeta (mes, país, región, ciudad y tipo) y la deja «Lista» o «Para revisar»;
    - se completa, corrige o ignora cada una, y se importa de a 12 (límite de Cloudflare).
    Las evaluaciones se vinculan con la que ya existe, no se duplican. Las fotos quedan enlazadas, no copiadas. Probado con 13 nombres reales de carpetas.
  - Las miniaturas, fotos y videos pasan por la app (`/api/drive/medio/…`): solo los ven quienes tienen acceso a Actividades.
  - **Quién ve Actividades:** administradores, líderes y miembros. Los evaluadores y los plantadores no (confirmado por Facundo el 28 nov 2026).
- [x] Drive de eventos conectado (28 nov 2026):
  - la carpeta es «05 Viajes y eventos», en la unidad compartida «Latam», así que la subida de fotos funciona;
  - ya está compartida con `pipeline-sheet@…`, y su ID va por defecto en `env.js`;
  - la primera recorrida encontró **82 carpetas**: 69 listas y 13 para revisar;
  - tipo nuevo **«Visita a la región»** (decisión de Facundo) para las carpetas que solo dicen mes y país;
  - las subcarpetas de recibos y gastos no entran a la galería.
  - **Importación hecha (28 nov 2026):** 69 actividades con 2.623 fotos y videos (93 videos) en 16 países; 57 visitas, 4 retiros, 3 Simeon Trust, 2 evaluaciones (vinculadas), 2 Acts en tu ciudad y 1 conferencia. Quedan 13 «Para revisar» (sin país, sin mes o con dos tipos) y 10 actividades sin fotos (sus carpetas tienen solo documentos).
  - **Privacidad:** las carpetas de viaje también guardan material de las evaluaciones («Formularios Confidenciales», «Reportes», «Archivos para Evaluadores»). Esas subcarpetas **nunca** pasan a la galería, que ven los miembros de la red. Se revisaron las 2.623 importadas y ninguna venía de ahí. Las fotos se buscan hasta 3 subcarpetas de profundidad; cada actividad tiene el botón «Actualizar fotos desde el Drive».

  Pasos que se siguieron para conectarlo:
  - habilitar la **Google Drive API** en Google Cloud (proyecto `pipeline-a29-latinoamerica`);
  - compartir la carpeta de eventos con la cuenta de servicio como **Editor**;
  - cargar su ID en Cloudflare como `DRIVE_EVENTOS_ID` y volver a publicar.

  **Ojo:** para subir fotos desde la app, la carpeta tiene que estar en una **unidad compartida**, porque Google no deja que una cuenta de servicio guarde archivos en «Mi unidad» de una persona. Leer e importar funciona igual.
- [x] Presupuesto por región (28 nov 2026, §9c, entrega 8), con el diseño de la maqueta:
  - total de la red y una tarjeta por región, con lo disponible y una barra que cambia de color cerca del límite o si se pasa;
  - «En qué se gastó» por categoría, para la red o para una región;
  - gastos por evento, con lo que le quedó a la región después y el aviso si falta algún recibo;
  - un año por vez.
  - **Registrar gasto:** región, evento o «gasto general», categoría, monto en USD, fecha, detalle y recibo (foto o PDF, en el almacenamiento privado «recibos», con una carpeta por región). Se ve quién lo cargó.
  - **Líderes:** ven y registran solo en su región; el monto anual lo fijan los administradores. Probado en la base con un líder inventado: no puede registrar en otra región ni cambiar su presupuesto.
  - Presupuesto 2026 cargado el 28 nov 2026 desde la planilla «Presupuesto A29 2026» (pestaña Regiones, columna «Asignado · Total»): Andina 10.000, Atlántico 12.500, Caribe 5.000, Centroamérica 12.500, Cono Sur 10.000 y México 7.500 US$; total 57.500 US$. Los años siguientes los carga un administrador con «Editar presupuesto anual».
- [x] Reporte anual (28 nov 2026, §9d):
  - nuevos contactos, pipeline por etapa y por región, evaluaciones presenciales con evaluados y recomendados, nuevas iglesias miembro con sus pastores, actividades (por mes, tipo y región, con fotos) y presupuesto asignado y gastado;
  - se elige el año y se descarga en **PDF en español o en inglés**, con etapas, regiones, tipos, fechas y montos traducidos;
  - mientras no se guarde el cierre de cada año, el pipeline muestra el estado actual.
- [x] Arreglo (28 nov 2026): las pantallas nuevas (Actividades, Importar, Vista del plantador, Recordatorios, Presupuesto y Reporte) no se desplazaban hacia abajo cuando eran más largas que la pantalla. Ahora todas usan `view scroll`.
- [x] Medios y marca (28 nov 2026, §9e, entrega 9, primera parte), con el diseño de la maqueta:
  - **Marca:** logos para descargar con su uso, colores que se copian con un toque, tipografías y resumen de la guía de voz. Las **plantillas de Canva** son una lista que edita un administrador (nombre y enlace de canva.com). Cargadas el 28 nov 2026 con las 6 plantillas que ya existían en el Canva de Facundo (kit de marca «Acts29»): historia de Instagram, portada de Reels, carrusel de valores, post de misión, póster de eventos y flyer. En la app van con su **enlace de plantilla** (`canva.link/…`, creado el 29 nov 2026): quien lo abre, con cualquier cuenta de Canva, recibe su propia copia y el original queda intacto. El enlace se puede borrar en Canva cuando se quiera (*Compartir › Ver todo › Enlace de plantilla › Borrar*). La app acepta enlaces de canva.com y de canva.link.
  - **Banco de fotos:** las 2.530 fotos de Actividades, de a 60, con filtros por región y año y «Solo aptas para redes». El administrador marca cada foto como «Apta para redes»; los demás ven la marca.
  - **Publicaciones en las redes:** el formulario «Historias de la red» insertado, con los botones para abrirlo y copiar el link.
  - **Programador de publicaciones:** por ahora una pantalla que explica lo que falta: cuenta profesional de Instagram vinculada, app de Meta con su revisión, política de privacidad y auditoría de YouTube.
- [x] Programador de publicaciones (§9e), primera parte: Instagram (28 nov 2026). En *Medios › Programador* (`/medios/programador`, solo administradores):
  - **Cola y calendario:** «Para revisar», «Con error», «Programadas», «Borradores» y las últimas publicadas, con enlace a Instagram.
  - **Editor:** post (1 foto), carrusel (de 2 a 10 fotos o videos), reel (1 video) e historia. Se sube desde el dispositivo o se elige del banco de fotos (solo las aptas). Las fotos se pasan a JPEG y, en posts y carruseles, se recortan al formato que acepta Instagram (de 4:5 a 1,91:1). Texto de hasta 2200 caracteres, hashtags de la red, fecha y hora local, y vista previa al estilo Instagram.
  - **Aprobación:** para programar hay que marcar «Revisé el texto, los archivos y los permisos de las fotos»; la base guarda quién lo aprobó y cuándo. Si se edita una programada, se vuelve a aprobar.
  - **Publicador automático (sin IA):** el reloj de Supabase revisa cada 5 minutos y solo llama a la app si hay algo con la hora cumplida. La app crea el contenedor en Instagram, espera a que esté listo (los videos tardan) y publica. Si falla, la publicación queda en «Error» con el motivo, se avisa por email a los administradores y se puede reintentar. Un reloj diario renueva la llave de Instagram cuando le quedan menos de 15 días.
  - **Llave de Instagram:** se conecta con «Conectar Instagram» (ingreso de Instagram). Queda en una tabla privada que solo usa el publicador; nunca llega al navegador. Se puede desconectar.
  - **Archivos:** bucket público «publicaciones», porque Instagram los baja desde una dirección pública. Los nombres son aleatorios y solo los administradores suben.
  - **Página de borrado de datos** pública en `/borrar-datos`, para Meta.
  - **Probado:** con un Instagram simulado, 14 pruebas (post, reel con espera, carrusel con video, historia sin texto, rechazo, video trabado, renovación de la llave y cuenta sin conectar).
  - **Primera publicación real (28 nov 2026):** una historia de marca (logo y «Más y mejores iglesias») programada para las 13:10 salió sola a las 13:15, de punta a punta: subida desde el editor, aprobación, reloj y publicación en Instagram.
  - **Conectado (28 nov 2026):** Instagram **@acts29.latinoamerica** quedó conectado.
    - **Método:** la app nueva de Meta usa el «inicio de sesión unificado» (Facebook Login para empresas con la configuración `1500517146471691`). Entrega una llave del portfolio que **no vence**, y la API va por graph.facebook.com.
    - **Meta:** se creó el portfolio comercial **«Acts 29 America Latina»** (sin verificar; no hace falta para publicar en cuentas propias) y se le asignó la app. Se agregó la cuenta de Instagram como «evaluador de Instagram», porque la app sigue en modo desarrollo.
    - **Cloudflare:** solo hace falta el secreto `META_APP_SECRET`. `META_APP_ID` y `META_CONFIG_ID` van por defecto en `env.js`.
    - **Pendiente:** Meta no acepta todavía el link de borrado de datos (`/borrar-datos`), aunque la página funciona; no hace falta en modo desarrollo. Falta subir el ícono de la app.
- [x] Programador, segunda parte: **página de Facebook** (28 nov 2026).
  - **Elegir redes:** en el editor se marca «Publicar en: Instagram / Facebook». Si se eligen las dos, se crean dos publicaciones unidas, y cada una sale o falla por su cuenta. En la cola y el calendario se ve la red de cada una.
  - **Cómo sale en Facebook:**
    - post: foto con texto;
    - carrusel: varias fotos en una publicación (en Facebook no admite videos);
    - reel: video de la página;
    - historia: solo con foto.
  - **Conexión:** botón «Conectar Facebook», con la configuración de Meta «Pagina de Facebook (publicar)» (`979594044899795`), que pide los permisos `pages_show_list`, `pages_read_engagement` y `pages_manage_posts`. Hay que entrar con una cuenta de Facebook que administre la página y tenga un rol en la app. La llave de la página no vence mientras esa cuenta siga administrándola.
  - **Probado:** con un Facebook simulado, 10 pruebas (elegir la página, post, carrusel, video, historia, historia con video rechazada y cada fila por su red). Las 14 de Instagram siguen pasando.
  - **Falta:** conectar la página. americalatina@acts29.com resultó ser el email del Instagram de la red (unido al Facebook de Facundo), no un Facebook aparte. La página «Acts29 Latinoamérica» (`facebook.com/acts29latinoamerica`, id `1374411766202277`) es «propiedad de personas individuales» que todavía no identificamos.
    - **Pedido de acceso:** el 28 nov 2026 se pidió acceso compartido desde el portfolio «Acts 29 America Latina», solo para contenido y estadísticas. Queda pendiente hasta que alguien que administre la página lo acepte.
    - **Cuando lo acepten:** en el portfolio, *Páginas › Acts29 Latinoamérica › Asignar personas*, dar a Facundo acceso a contenido. Después, «Conectar Facebook» en el programador.
  - **Después:** YouTube.
- [x] Programador, tercera parte: **YouTube** (28 nov 2026).
  - **Qué hace:** una publicación tipo «Reel» (un video) se puede marcar también para YouTube. Título: la primera línea del texto (hasta 100 caracteres). Descripción: el resto. Categoría «Organizaciones sin fines de lucro», público y no dirigido a niños.
  - **Conexión:** canal **Acts 29 Latinoamerica** (`UCFBdCmkrVuE4Rq0E42fC0jA`, cuenta de marca de americalatina@acts29.com), conectado el 28 nov 2026. Se guarda la llave de renovación de Google, que no vence.
  - **Google Cloud (`pipeline-a29-latinoamerica`):**
    - API de YouTube activada;
    - cliente OAuth «Pipeline A29 - YouTube»: el identificador va por defecto en `env.js` y la clave está en Cloudflare como `YOUTUBE_CLIENT_SECRET`;
    - permisos `youtube.upload` y `youtube.readonly` declarados;
    - proyecto pasado **a producción** (la conexión ya no vence cada 7 días). Al conectar, Google muestra «app no verificada», con un tope de 100 usuarios.
  - **Probado:** con un Google simulado, 7 pruebas.
  - **Falta (Facundo):** enviar el pedido de **auditoría de la API de YouTube** (borrador en `AUDITORIA-YOUTUBE.md`). Hasta que la aprueben, YouTube deja los videos subidos por la app en **privado**, y hay que hacerlos públicos a mano en YouTube Studio.
- [x] Herramientas de los bots para el programador (28 nov 2026). Ahora son 10:
  - **`listar_publicaciones`** (lectura): la cola y lo publicado, con filtros por estado, red y fechas.
  - **`crear_publicacion`** (escritura):
    - carga un post, carrusel o historia en **«Para revisar»**, firmado con el bot, para Instagram, Facebook o las dos;
    - solo acepta fotos del banco marcadas «Apta para redes»;
    - nunca queda programada: un administrador la abre, la app copia las fotos del Drive a la carpeta pública, y el administrador la aprueba con «Revisé…» y elige la hora;
    - avisa por email a americalatina@acts29.com.
  - **Probado en la base** con una llave temporal, después revocada. Todo dentro de una transacción que se deshizo, así que no quedó ninguna publicación ni foto marcada. Se comprobó:
    - crea una fila por red, en «Para revisar» y sin aprobación;
    - rechaza fotos no aptas;
    - una llave de «Lectura» no puede crear.
- [x] Programador completo por MCP (29 dic 2026), para manejar una publicación de punta a punta sin abrir la web:
  - **Herramientas nuevas:** `ver_publicacion` (lectura), `editar_publicacion`, `programar_publicacion`, `publicar_ahora`, `volver_a_borrador` y `cancelar_publicacion`. Una publicación en varias redes se maneja junta.
  - **Permiso aparte, «Puede programar y publicar»:** lo da solo el administrador, llave por llave, en *Gestión › Bots*. Sin él, el bot solo edita o cancela lo suyo que todavía no está en la cola.
  - **Mismos controles que la web:** fecha futura con zona horaria, fotos «Apta para redes», límites de cada red y `confirmo: true`, que equivale a «Revisé el texto, los archivos y los permisos de las fotos». La descripción de las herramientas pide el OK explícito de Facundo para cada publicación.
  - Si se edita algo que estaba en la cola, vuelve a «Para revisar». Queda registrado qué bot la puso en la cola (`aprobada_bot`) y cada llamada.
  - **Fotos del Drive:** ahora las copia y recorta el servidor al programar, también desde la web. Antes «Pasar a la cola» fallaba sin aviso si nadie había abierto «Editar»; ahora funciona, y si algo falla la web muestra el motivo.
  - Prueba: `app/scripts/probar-bots-programador.mjs`.
- [x] Avisos del programador (29 dic 2026):
  - **Qué falta:** al crear, ver, listar, editar o programar por MCP o API, cada publicación dice si está «lista para programar» o qué le falta (archivos, límites de la red, fotos que ya no son «Apta para redes», red sin conectar o cortada).
  - **Duplicados:** alerta, sin bloquear, si otra publicación tiene las mismas imágenes (en cualquier orden) o va el mismo día y a la misma hora en la misma red. No cuenta la misma publicación en otra red ni las que comparten solo algunas fotos. Sale también en el email «Publicación para revisar».
  - **Fallas y atrasos:** además del email cuando una publicación da error, llega uno (una vez por fecha) si pasaron más de 30 minutos y no salió, con el motivo. Si la app o el reloj están caídos, el email sale cuando vuelven.
  - **Conexión de Instagram:** se revisa una vez por día. Avisa por email y en *Medios › Programador* si se cortó o si vence en menos de 7 días. Una caída de Meta no cuenta como corte.
  - **Herramienta nueva:** `avisos_programador` (lectura) junta errores, atrasos, estado de las conexiones y lo que está en la cola con problemas.
  - Prueba: `app/scripts/probar-avisos-programador.mjs`.
- [x] Mi perfil (28 nov 2026, §6.2), para los pastores de iglesias miembro (establecidas y Cohort 2) con cuenta vinculada:
  - **Qué editan:** sus datos (nombre, WhatsApp, nacimiento, dirección), su familia (esposa con email y teléfono, e hijos que se agregan y quitan), su iglesia (nombre, ciudad, teléfono, web, horario, asistencia, ancianos y dirección con el buscador) y las redes (las suyas y las de la iglesia). País y región los define el equipo.
  - Si comparte la iglesia con otros pastores, lo avisa: los datos de la iglesia son de todos.
  - **Al guardar:** se aplica directo, queda en el historial con los campos que cambiaron y el coordinador recibe un email (Resend). Llega a Notion en la próxima sincronización, porque cambió solo en la app.
  - La barra «Descartar / Guardar cambios» queda siempre visible, arriba del menú en el celular.
  - **Invitar:** «Invitar a la app» en la ficha (Acciones) da el rol que corresponde: miembro a los pastores de iglesias miembro y plantador a quien está en proceso.
  - Probado en la base con un pastor inventado: rol miembro; registra solo lo que cambió (guardar dos veces lo mismo no deja nada); no puede cambiar su etapa ni la región de su iglesia, ni ver otras fichas.
- [x] API y servidor MCP para los bots (28 nov 2026, 17b Paso 4), en *Gestión › Bots*.
  - **Llaves:** una por bot (OpenBot, BrokBot, Claude…). Se muestra una sola vez y en la base se guarda solo su huella (sha256). Se cambia de nivel o se revoca al momento.
  - **Tres niveles:**
    - «Lectura»: pipeline, evaluaciones, actividades y fotos aptas, sin «Solo equipo»;
    - «Lectura con Solo equipo»;
    - «Lectura y escritura»: además guarda resúmenes de IA en «Solo equipo», marcados «Preparado con IA · revisar antes de usar», y notas firmadas en el historial.
    - «Gestión» (22 dic 2026): además cierra y carga próximas acciones (`actualizar_accion`), anota contactos (`registrar_contacto`) y agrega notas a «Confidencial». Se le da a cada llave a mano. Todo queda en el historial, visible solo para el administrador, con lo que había antes. Si la acción le toca al plantador no puede llevar links, porque ese texto le llega por email. Prueba: `app/scripts/probar-bots-gestion.mjs`.
    - Con «Gestión» también proponen decisiones (`proponer_decision`, `listar_decisiones`): dejan el trabajo listo y el administrador aprueba.
    - Las llaves las crea solo el administrador, también en la base.
  - **Herramientas:** `buscar_personas`, `ver_ficha`, `trabados`, `evaluaciones`, `actividades`, `fotos_aptas`, `guardar_resumen` y `agregar_nota`.
  - **Puertas:** MCP en `/api/mcp` (Streamable HTTP, para Claude) y API en `POST /api/v1/{herramienta}` (OpenBot y BrokBot), las dos con `Authorization: Bearer a29_…`.
  - **Llave comprobada en la puerta** (2 ene 2027): el MCP y la API revisan la llave en cada pedido, también al conectar (`initialize`) y al listar herramientas. Si no sirve responden 401 y dicen el motivo: falta, está mal escrita, no existe o está revocada (`bot_llave_estado`). Antes, la prueba de conexión daba «lista» con cualquier llave. Prueba: `app/scripts/probar-llave-bots.mjs`.
  - **Control:** toda la seguridad está en la base (`bot_herramienta`): comprueba la llave y el nivel, limita a 120 llamadas por minuto y registra cada llamada (el registro se ve en la pantalla).
  - Las fichas de ejemplo quedan afuera.
  - **Probado:** en la base (lectura sin «Solo equipo», escritura bloqueada, llave falsa rechazada, el anónimo no ve las llaves) y de punta a punta contra la app local, con 10 pruebas de MCP y API usando una llave temporal de lectura, «Prueba técnica (se borra)». Quedó **revocada** (comprobado: la API la rechaza con 403).
  - **Falta:** crear las llaves reales y configurarlas en cada bot (§18). Las herramientas del programador ya se sumaron (ver arriba).
- [x] Arreglo (28 nov 2026): los botones de copiar (llave y configuración de bots, emails tipo, colores de marca) tienen un método de respaldo cuando el navegador bloquea el portapapeles. En Bots, la llave y la configuración quedan además en cuadros que se seleccionan al tocarlos.
- [x] App en español e inglés (28 nov 2026, §14):
  - **Cómo se elige:** cada persona elige su idioma en *Mi cuenta › Idioma de la app*. Antes de elegir, arranca en español si el navegador está en español o si la persona se conecta desde América Latina (o España); en inglés si el navegador está en inglés o se conecta desde fuera de la región; y si no se sabe, en español. La pantalla de ingreso tiene el botón «View in English / Ver en español».
  - **Qué se traduce:** todas las pantallas, la ficha, el asistente, los avisos y los mensajes de error; también las fechas, los montos, las etapas, las regiones y los países.
  - **Qué queda como se cargó:** los datos (nombres, notas, próximas acciones, títulos de actividades), las muestras de tipografía de Medios y los emails internos al coordinador. Los emails tipo y el reporte anual siguen eligiendo su idioma aparte, en cada envío o descarga.
  - El paquete para evaluadores y los recordatorios automáticos se sumaron en inglés el 11 dic 2026 (ver §18).
  - **Cómo funciona:** el texto en español es la llave y las traducciones están en `app/src/lib/i18n/en/` (un archivo por área, unas 1.550). Si falta una traducción, se ve el español.
- [x] App instalable (28 nov 2026, 17b Paso 6):
  - Se instala desde Chrome o Android con «Instalar la app» (menú de la cuenta) o «Agregar a la pantalla de inicio»; en iPhone, desde Safari › Compartir › «Agregar a inicio».
  - Tiene ícono propio (el logo dorado sobre azul) y se abre a pantalla completa.
  - En el teléfono solo se guardan los archivos de la app (código, estilos, logos), nunca páginas ni datos de personas. Sin conexión muestra un aviso «Sin conexión» en lugar del error del navegador.
- [x] Política de privacidad pública (28 nov 2026, 17b Paso 5) en `/privacidad`, en español e inglés, enlazada desde la pantalla de ingreso. Cubre: quién usa la app, qué datos guarda, para qué, redes sociales (solo cuentas oficiales de la red), servicios de Google (con la mención de uso limitado que pide Google), dónde se guarda, cuánto tiempo, derechos y cómo pedir el borrado (americalatina@acts29.com, respuesta en 30 días) y seguridad. Es la dirección que se carga en Meta y en Google.
- [x] Decidir la dirección web: un subdominio de `acts29latinos.com`, por ejemplo `app.acts29latinos.com` (27 nov 2026). El dominio se administra en Squarespace y la web actual también está ahí.
- [x] Subdominio configurado (27 nov 2026): la app está en https://app.acts29latinos.com, con certificado, ingreso con Google y buscador de direcciones probados. La dirección `pages.dev` sigue andando.
- [x] Pedir a Meta el permiso para publicar (Instagram y Facebook). Instagram quedó conectado el 28 nov 2026; lo que falta está en §18 (Meta y página de Facebook).
  - [x] App de Meta «Pipeline A29» creada (28 nov 2026) desde el Facebook de Facundo, en modo desarrollo. Contacto: americalatina@acts29.com. Dominio acts29latinos.com, política de privacidad cargada y categoría «Comunidad y gobierno». Uso: «Administrar mensajes y contenido en Instagram», con `instagram_business_basic` e `instagram_business_content_publish` (ingreso con Instagram, sin página de Facebook). No está conectada a ningún portfolio comercial.
  - El Instagram acts29.latinoamerica es cuenta de empresa. Como la app solo publica en cuentas propias, en modo desarrollo debería alcanzar sin la revisión de Meta; se confirma al conectar la cuenta.
  - **Falta:** subir el ícono (`app/static/marca/icono-app-1024.png`); una página propia de instrucciones de borrado (Meta no aceptó `/privacidad` en ese campo); conectar la cuenta de Instagram cuando exista el programador; acceso a la página de Facebook «Acts29 Latinoamérica» (hoy la administra otra persona; Facundo no tiene acceso).
- [x] Confirmar en los términos de Geoapify que se pueden guardar las coordenadas (sección 5). Se puede, sin límite y también en el plan gratis, con dos condiciones: mantener la atribución a OpenStreetMap (ya está en el buscador) y, en el plan gratis, poner un enlace «Powered by Geoapify» en la app (ya está, debajo del buscador de direcciones).
