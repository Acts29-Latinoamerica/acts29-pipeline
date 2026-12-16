// Abrir WhatsApp con una persona desde la ficha (wa.me). Casi todos los números están
// guardados con «+» y código de país; si no lo tienen, se completa con el del país de la ficha.
import { COUNTRY_CODE } from '#lib/catalog.js';

/** Código telefónico por código ISO del país */
const DIAL = {
	mx: '52', cu: '53', do: '1', pr: '1', ht: '509', jm: '1', bs: '1', tt: '1',
	gt: '502', bz: '501', hn: '504', sv: '503', ni: '505', cr: '506', pa: '507',
	co: '57', ve: '58', gy: '592', sr: '597', gf: '594',
	ec: '593', pe: '51', bo: '591', uy: '598', cl: '56', ar: '54', py: '595'
};

/**
 * Link de WhatsApp para un número, o null si no parece un número válido.
 * @param {string | null | undefined} numero @param {string | null | undefined} pais @param {string} [texto] mensaje inicial
 */
export function linkWhatsApp(numero, pais, texto = '') {
	const crudo = String(numero ?? '').trim();
	let d = crudo.replace(/\D/g, '');
	if (!crudo.startsWith('+') && !crudo.startsWith('00')) {
		const cod = DIAL[/** @type {keyof typeof DIAL} */ (COUNTRY_CODE[/** @type {keyof typeof COUNTRY_CODE} */ (pais ?? '')])];
		if (cod && !d.startsWith(cod)) d = cod + d.replace(/^0+/, '');
	} else d = d.replace(/^00/, '');
	if (d.length < 8 || d.length > 15) return null;
	return `https://wa.me/${d}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}
