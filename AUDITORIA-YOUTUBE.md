# Pedido de auditoría de la API de YouTube (borrador)

Formulario: https://support.google.com/youtube/contact/yt_api_form
Elegir: **«I would like to request an audit of my API client»**. Si el formulario ofrece «Quota extension / Audit», es esa misma opción.

Hay que entrar con **americalatina@acts29.com**, que es la dueña del proyecto de Google. El formulario está en inglés, así que las respuestas van en inglés.

## Datos de la organización
- **Organization name:** Acts 29 Latin America (Acts 29 América Latina)
- **Organization website:** https://app.acts29latinos.com
- **Contact email:** americalatina@acts29.com
- **Country:** Uruguay
- **Organization type:** Non-profit / religious organization (church planting network)

## Datos del cliente de la API
- **Google Cloud project ID:** pipeline-a29-latinoamerica
- **Project number:** 777051136888
- **OAuth client:** Pipeline A29 - YouTube (777051136888-ae1q5fld0hg04n5sv0vviq2s5bgjs4b5.apps.googleusercontent.com)
- **YouTube channel:** Acts 29 Latinoamerica — https://www.youtube.com/@acts29latinoamerica (UCFBdCmkrVuE4Rq0E42fC0jA)
- **APIs used:** YouTube Data API v3. Scopes: youtube.upload and youtube.readonly.
- **Privacy policy:** https://app.acts29latinos.com/privacidad
- **Data deletion instructions:** https://app.acts29latinos.com/borrar-datos

## Descripción del uso (para pegar en el formulario)

> Pipeline A29 is an internal web app used by the Acts 29 Latin America staff (a non-profit church planting network) to manage our work and publish our own content. The YouTube integration is used only to upload videos to our own channel, «Acts 29 Latinoamerica» (UCFBdCmkrVuE4Rq0E42fC0jA).
>
> How it works: an administrator of our team prepares a video post in the app's scheduler (video file, title and description) and approves it explicitly («I reviewed the text, the files and the photo permissions»). At the scheduled time, our server uploads the video to our channel with videos.insert (resumable upload), with privacyStatus public and selfDeclaredMadeForKids false. We use channels.list (mine=true) once, to identify the channel when connecting it.
>
> We do not access, store or display data from other YouTube users or channels. The only data we keep is the refresh token of our own channel (stored encrypted at rest in a private database table, never sent to the browser) and the ID and link of each video we uploaded. The app is used by fewer than 10 staff members, and the expected volume is a few videos per week, well within the default quota of 10,000 units per day; we are not requesting more quota.
>
> We request the audit so that videos uploaded through our API client are not locked as private, since all of them are our own public content.

## Estado del formulario (28 nov 2026)
Las secciones 1 a 5 ya están completas en el formulario abierto en el panel del navegador:
- proyecto `777051136888`;
- uso: «Video Uploading» e «Internal Company Tool»;
- ingreso con Google: sí;
- volumen: menos de 1000 pedidos por día;
- funciones: `videos.insert` y `channels.list`;
- cuota: la de siempre.

No se dio cuenta de prueba: la app tiene datos confidenciales. En su lugar, el formulario lo explica y ofrece el video o el código.

## Archivos para adjuntar (carpeta `auditoria-youtube/`)

| Campo del formulario | Archivo |
|---|---|
| Privacy Policy Screenshots | `1-privacy-policy-youtube-section.png` |
| Homepage Screenshot | `2-homepage-privacy-and-youtube-links.png` |
| Terms of Service Documentation | `3-terms-of-service.pdf` |
| Conditional evidence (OAuth / upload / dashboard) | un video de la pantalla (ver abajo) o, si no, `6-youtube-upload-script.pdf` |
| Architecture Diagram | `4-architecture-diagram.png` |
| User Flow Diagrams | `5-user-flow-diagram.png` |
| Other Supporting Materials | el link al video de la pantalla, o `6-youtube-upload-script.pdf` |

**Video de la pantalla (lo recomienda Google para herramientas internas):**
1. Grabá unos 2 minutos: Medios › Programador › Conectar YouTube, la pantalla de permisos de Google, una nueva publicación tipo «Reel» con YouTube marcado, «Revisé…», Programar, y el video ya subido en el canal.
2. Subilo como «no listado» a YouTube o a Drive con link, y pegá el link en «Other Supporting Materials».

## Antes de enviar
- Puede pedir una **grabación de pantalla** del flujo. Si la pide, se graba en *Medios › Programador*: nueva publicación tipo «Reel», marcar YouTube, programar y ver el video en el canal.
- Al enviar, aceptás los términos de los servicios de la API de YouTube en nombre de Acts 29. Por eso el envío lo hacés vos.
