<script>
	import { t } from '#lib/i18n.svelte.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
</script>

<svelte:head><title>{t('Cómo usar la app')} · Pipeline A29</title></svelte:head>

<section class="view scroll active">
	<div class="pv ay">
		<div class="eyebrow">{t('Equipo')}</div>
		<h1 class="bebas">{t('Cómo usar la app')}</h1>
		<p class="p-sub">{t('Una guía corta para el equipo de Acts 29 Latinoamérica. La app sigue a cada plantador desde que aplica hasta que es miembro de la red, y se mantiene al día con el Pipeline Dashboard (Google Sheet) y con Notion.')}</p>

		<article class="caja">
			<h2>1. {t('Entrar')}</h2>
			<ul>
				<li>{t('Entra en')} <b>app.acts29latinos.com</b> {t('con tu cuenta de Google de Acts 29. La app reconoce tu email y te da tu rol sola.')}</li>
				<li>{t('Desde el celular funciona igual. En Chrome puedes usar «Agregar a la pantalla de inicio» para tenerla como una app más.')}</li>
			</ul>
		</article>

		<article class="caja">
			<h2>2. {t('La portada: el Pipeline Dashboard Latam')}</h2>
			<ul>
				<li>{t('Muestra a quienes están en el')} <b>Pipeline Dashboard</b>{t(': los mismos números que el Sheet, por etapa y por región. Toca una región del mapa para ver quiénes son.')}</li>
				{#if data.seguimiento}<li><b>{t('Te toca a ti')}</b>{t(': personas cuya próxima acción depende del coordinador.')} <b>{t('Pasos vencidos')}</b>{t(': próximas acciones con la fecha pasada.')}</li>{/if}
				<li>{t('Los')} <b>{t('ancianos en el pipeline')}</b> {t('(evaluados para seguir en su iglesia, sin plantar) aparecen aparte: no van al Dashboard.')}</li>
				<li>{t('Con el botón')} <b>{t('Miembros activos')}</b>{t(', arriba del mapa, ves las iglesias miembro de pacto.')}</li>
			</ul>
		</article>

		<article class="caja">
			<h2>3. {t('Personas y la ficha')}</h2>
			<ul>
				<li><b>{t('Pipeline › Personas')}</b> {t('tiene a todos los que están en el pipeline. Puedes filtrar por región, etapa y por si van al Dashboard.')}</li>
				<li>{t('Toca a alguien para abrir su')} <b>{t('ficha')}</b>{t(': contacto, familia, iglesia, proceso, historial y, para administradores y evaluadores, la sección')} <b>{t('Solo equipo')}</b>.</li>
				{#if data.admin}
					{#if data.seguimiento}<li><b>{t('Marcar hecho')}</b>{t(': anota en el historial lo que se hizo y te pide la siguiente acción, con responsable y fecha. Toda persona tiene siempre una próxima acción.')}</li>{/if}
					<li><b>{t('Mover de etapa')}</b>{t(': Reclutamiento, Entrenamiento, Assessment (con su paso 1 a 3), Cohort 1 o Cohort 2.')}</li>
					<li><b>{t('Editar datos')}</b>{t(': nombre, contacto, país y ciudad, mentor, iglesia y familia.')}</li>
					<li><b>Pipeline Dashboard</b>{t(': cada ficha dice si la persona')} <i>{t('va al Dashboard')}</i>{t(', si')} <i>{t('todavía no')}</i> {t('(prospecto con pocos datos; las fichas nuevas arrancan así) o si es')} <i>{t('anciano de su iglesia')}</i>.</li>
					<li><b>{t('Registrar salida del pipeline')}</b>{t(': abandonó, transición o ex pastor, en pausa, no recomendado, o pasó a iglesia establecida. La ficha nunca se borra.')}</li>
				{/if}
			</ul>
		</article>

		<article class="caja">
			<h2>4. {t('Archivo')}</h2>
			<ul>
				<li><b>{t('Pipeline › Archivo')}</b> {t('guarda a quienes salieron del pipeline, con el motivo, la fecha y su historia. No aparecen en el mapa ni en el pipeline.')}</li>
				{#if data.admin}<li>{t('Si alguien vuelve, abre su ficha, elige la etapa y toca «Volver al pipeline».')}</li>{/if}
			</ul>
		</article>

		{#if data.owner}
			<article class="caja">
				<h2>5. {t('Sincronización con el Sheet y Notion')}</h2>
				<ul>
					<li><b>{t('Es automática:')}</b> {t('cada cambio que haces en la app llega solo, en segundos, al Sheet y a Notion. Además, cada hora la app trae lo que alguien editó a mano allá.')}</li>
					<li>{t('Si pasa alguien a «Va al Dashboard», se agrega solo al Sheet; si sale del pipeline o es anciano de su iglesia, su fila se quita sola.')}</li>
					<li>{t('En')} <b>{t('Gestión › Sincronización')}</b> {t('ves cuándo salió bien por última vez y si hubo errores. El botón «Sincronizar ahora» queda de respaldo.')}</li>
					<li><b>{t('El Sheet manda')}</b> {t('en etapa, país, ciudad, email e iglesia.')} <b>{t('Notion manda')}</b> {t('en los datos extra (WhatsApp, coach, próxima acción, formularios…). Lo que cambies en la app llega a los dos.')}</li>
					<li>{t('Si algo cambió en los dos lados a la vez, la app no pisa nada: aparece un')} <b>{t('conflicto')}</b> {t('y eliges qué valor queda.')}</li>
					<li>{t('Ahí también aparecen las listas para decidir: filas nuevas del Sheet, personas que esperan para el Sheet, quiénes hay que sacar del Sheet y fichas de Notion para revisar.')}</li>
				</ul>
			</article>
		{/if}

		<article class="caja">
			<h2>{data.owner ? '6' : '5'}. {t('Cuidado de los datos')}</h2>
			<ul>
				<li>{t('Los datos de aplicantes y de evaluaciones son')} <b>{t('confidenciales')}</b>{t(': no los copies a otros servicios ni a mensajes públicos.')}</li>
				<li>{t('La sección «Solo equipo» la ven solo administradores y evaluadores. Los plantadores nunca la ven.')}</li>
				<li>{t('¿Algo no cierra o falta una función? Escríbele a Facundo.')}</li>
			</ul>
		</article>
	</div>
</section>

<style>
	.ay { max-width: 760px; }
	.caja { border: 1px solid var(--line); border-radius: 14px; padding: 16px; margin-top: 14px; background: linear-gradient(160deg, rgba(240, 240, 232, .05), rgba(240, 240, 232, .015)); }
	.caja h2 { font-size: 15px; margin-bottom: 8px; }
	.caja ul { padding-left: 18px; display: grid; gap: 7px; font-size: 14px; line-height: 1.55; }
	.caja b { color: var(--gold-2); font-weight: 700; }
</style>
