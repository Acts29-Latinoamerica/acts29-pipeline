// Copiar al portapapeles en cualquier navegador. Primero el método moderno; si el navegador o la
// ventana lo bloquean (por ejemplo, dentro de otra app o sin permiso), el método clásico con un
// cuadro de texto temporal. Devuelve true si copió.
/** @param {string} texto */
export async function copiarTexto(texto) {
	try {
		if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(texto); return true; }
	} catch { /* se prueba el otro método */ }
	const t = document.createElement('textarea');
	t.value = texto;
	t.setAttribute('readonly', '');
	t.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
	document.body.appendChild(t);
	const foco = /** @type {HTMLElement | null} */ (document.activeElement);
	t.focus(); t.select(); t.setSelectionRange(0, texto.length);
	let ok = false;
	try { ok = document.execCommand('copy'); } catch { ok = false; }
	t.remove();
	foco?.focus?.({ preventScroll: true });
	return ok;
}
