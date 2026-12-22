// Gmail desde el navegador (§9): crea borradores o envía con la API de Gmail, con la cuenta de
// Google de quien está usando la app. No hay servidor intermedio ni se guarda ninguna llave:
// Google da un permiso temporal (1 hora) después de que la persona lo acepta en su ventana.
// Requiere en Google Cloud (proyecto pipeline-a29-latinoamerica): la API de Gmail habilitada,
// el permiso gmail.compose en la pantalla de consentimiento y la dirección de la app en los
// «orígenes autorizados de JavaScript» del cliente web.

// ID del cliente web de Google (público: va en la página de cualquier app que usa «Entrar con Google»)
export const GOOGLE_CLIENT_ID = '777051136888-b1hmkinpskvlh31api2el43b6pdae2un.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/gmail.compose';
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';

/** @type {Promise<void> | null} */
let cargando = null;
/** Carga la librería oficial de Google (una vez). Conviene llamarla antes del clic. */
export function prepararGoogle() {
	if (typeof window === 'undefined') return Promise.resolve();
	if (/** @type {any} */ (window).google?.accounts?.oauth2) return Promise.resolve();
	cargando ??= new Promise((ok, mal) => {
		const s = document.createElement('script');
		s.src = 'https://accounts.google.com/gsi/client';
		s.async = true;
		s.onload = () => ok();
		s.onerror = () => { cargando = null; mal(new Error('No se pudo cargar el acceso de Google. Revisa la conexión.')); };
		document.head.appendChild(s);
	});
	return cargando;
}

let token = '', vence = 0;
/**
 * Pide (o reutiliza) el permiso para usar Gmail. Abre la ventana de Google la primera vez.
 * @param {string} [cuenta] email sugerido
 * @returns {Promise<string>}
 */
export async function permisoGmail(cuenta) {
	if (token && Date.now() < vence - 60_000) return token;
	await prepararGoogle();
	const g = /** @type {any} */ (window).google;
	return new Promise((ok, mal) => {
		const cliente = g.accounts.oauth2.initTokenClient({
			client_id: GOOGLE_CLIENT_ID, scope: SCOPE, login_hint: cuenta || undefined,
			callback: (/** @type {any} */ r) => {
				if (r.error || !r.access_token) { mal(new Error(r.error === 'access_denied' ? 'No diste permiso para usar Gmail.' : 'Google no dio el permiso: ' + (r.error_description || r.error))); return; }
				if (!g.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) { mal(new Error('Hace falta marcar el permiso de Gmail en la ventana de Google.')); return; }
				token = r.access_token; vence = Date.now() + Number(r.expires_in ?? 3600) * 1000;
				ok(token);
			},
			error_callback: (/** @type {any} */ e) => mal(new Error(e?.type === 'popup_closed' ? 'Se cerró la ventana de Google antes de dar el permiso.' : e?.type === 'popup_failed_to_open' ? 'El navegador bloqueó la ventana de Google: permite ventanas emergentes para esta página.' : 'No se pudo pedir el permiso a Google.'))
		});
		cliente.requestAccessToken({ prompt: '' });
	});
}

// ---------- Armado del email (MIME) ----------
/** Base64 de bytes, por partes (sirve para PDFs grandes). @param {Uint8Array} b */
function b64Bytes(b) {
	let s = '';
	for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
	return btoa(s);
}
/** @param {string} s */
const b64 = (s) => b64Bytes(new TextEncoder().encode(s));
/** Líneas de 76 caracteres, como pide el formato de email. @param {string} s */
const cortar = (s) => s.replace(/.{1,76}/g, '$&\r\n');
/** Asunto o nombre de archivo con acentos. @param {string} s */
const enc = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
/** @param {string[] | undefined} a */
const lista = (a) => [...new Set((a ?? []).map((x) => String(x ?? '').trim()).filter((x) => /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(x)))].join(', ');

/**
 * Arma el email listo para la API de Gmail (base64url del mensaje completo).
 * @param {{ to: string[], cc?: string[], bcc?: string[], asunto: string, cuerpo: string, adjuntos?: { nombre: string, tipo: string, bytes: Uint8Array }[] }} m
 */
export function armarEmail({ to, cc = [], bcc = [], asunto, cuerpo, adjuntos = [] }) {
	const cab = [`To: ${lista(to)}`, ...(lista(cc) ? [`Cc: ${lista(cc)}`] : []), ...(lista(bcc) ? [`Bcc: ${lista(bcc)}`] : []), `Subject: ${enc(asunto)}`, 'MIME-Version: 1.0'];
	const texto = ['Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', cortar(b64(cuerpo.replace(/\r?\n/g, '\r\n')))];
	let msg;
	if (!adjuntos.length) msg = [...cab, ...texto].join('\r\n');
	else {
		const limite = 'a29-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
		msg = [...cab, `Content-Type: multipart/mixed; boundary="${limite}"`, '', `--${limite}`, ...texto,
			...adjuntos.flatMap((a) => [`--${limite}`, `Content-Type: ${a.tipo}; name="${enc(a.nombre)}"`, `Content-Disposition: attachment; filename="${enc(a.nombre)}"`, 'Content-Transfer-Encoding: base64', '', cortar(b64Bytes(a.bytes))]),
			`--${limite}--`, ''].join('\r\n');
	}
	return btoa(msg).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** @param {Response} r */
async function revisar(r) {
	if (r.ok) return r.json();
	const j = await r.json().catch(() => ({}));
	const m = String(j?.error?.message ?? '');
	if (r.status === 401) { token = ''; throw new Error('El permiso de Google venció. Vuelve a intentarlo.'); }
	if (r.status === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(m + JSON.stringify(j))) throw new Error('Falta habilitar la API de Gmail en Google Cloud (proyecto pipeline-a29-latinoamerica).');
	if (r.status === 403) { token = ''; throw new Error('Google no permitió el acceso a Gmail: ' + m); }
	throw new Error('Gmail respondió con un error: ' + (m || r.status));
}

/** Crea un borrador en el Gmail de la cuenta. @param {string} tk @param {string} raw */
export async function crearBorrador(tk, raw) {
	return revisar(await fetch(`${API}/drafts`, { method: 'POST', headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: { raw } }) }));
}
/** Envía el email desde la cuenta. Con «hilo» queda en esa conversación; si esa cuenta no la tiene, sale como email nuevo.
 * @param {string} tk @param {string} raw @param {string | null} [hilo] */
export async function enviarEmail(tk, raw, hilo = null) {
	const pedir = (/** @type {any} */ cuerpo) => fetch(`${API}/messages/send`, { method: 'POST', headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
	if (hilo) {
		const r = await pedir({ raw, threadId: hilo });
		if (r.status !== 404) return revisar(r);
	}
	return revisar(await pedir({ raw }));
}

/** Link a la carpeta de borradores de esa cuenta. @param {string} [cuenta] */
export const linkBorradores = (cuenta) => `https://mail.google.com/mail/${cuenta ? `?authuser=${encodeURIComponent(cuenta)}` : ''}#drafts`;
