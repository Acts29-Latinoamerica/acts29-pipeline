// Estado compartido de la interfaz: aviso (toast) y ficha abierta.

export const ui = $state({
	toast: '',
	/** @type {number | null} id de la persona con la ficha abierta */
	ficha: null
});

/** @type {ReturnType<typeof setTimeout> | undefined} */
let t;
/** @param {string} msg texto plano */
export function toast(msg) {
	ui.toast = msg;
	clearTimeout(t);
	t = setTimeout(() => (ui.toast = ''), 4500);
}

/** @param {number} id */
export function openFicha(id) {
	ui.ficha = id;
}
export function closeFicha() {
	ui.ficha = null;
}
