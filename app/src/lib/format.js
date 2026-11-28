// Fechas y textos cortos que se repiten en varias vistas. Siguen el idioma de la cuenta.
import { t, loc } from '#lib/i18n.svelte.js';

/** Formateador que usa el idioma actual cada vez @param {Intl.DateTimeFormatOptions} o */
const porIdioma = (o) => ({ format: (/** @type {Date | number} */ d) => new Intl.DateTimeFormat(loc(), o).format(d) });

export const fmt = porIdioma({ day: 'numeric', month: 'short', timeZone: 'UTC' });
export const fmtYear = porIdioma({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const fmtLong = porIdioma({ weekday: 'long', day: 'numeric', month: 'long' });

/** Fecha 'AAAA-MM-DD' como Date (mediodía UTC, sin saltos por zona horaria) */
/** @param {string | null | undefined} s */
export const D = (s) => (s ? new Date(s + 'T12:00:00Z') : null);

/** Hoy a mediodía UTC, para comparar con fechas sin hora */
export function today() {
	const n = new Date();
	return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), 12));
}

/** @param {string | null | undefined} s */
export function daysTo(s) {
	const d = D(s);
	return d ? Math.round((d.getTime() - today().getTime()) / 864e5) : null;
}

/** Chip de vencimiento: { cls, text } */
/** @param {string | null | undefined} s */
export function dueChip(s) {
	const n = daysTo(s);
	if (n === null) return { cls: 'ok', text: t('Sin fecha') };
	if (n < 0) return { cls: 'late', text: t('Vencido hace {n} d', { n: -n }) };
	if (n === 0) return { cls: 'soon', text: t('Vence hoy') };
	if (n <= 7) return { cls: 'soon', text: t('Vence en {n} d', { n }) };
	return { cls: 'ok', text: fmt.format(/** @type {Date} */ (D(s))) };
}

/** @param {{ first_name: string, last_name: string }} p */
export const initials = (p) => ((p.first_name[0] ?? '') + (p.last_name[0] ?? '')).toUpperCase();
/** Nombre corto: primer nombre y primer apellido */
/** @param {{ first_name: string, last_name: string }} p */
export const shortName = (p) => `${p.first_name} ${p.last_name.split(' ')[0]}`;

const monthShort = (/** @type {Date} */ d) => new Intl.DateTimeFormat(loc(), { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
/** Rango de fechas corto: «11–12 feb 2027» */
/** @param {string} a @param {string} b */
export function rangeTxt(a, b) {
	const x = /** @type {Date} */ (D(a)), y = /** @type {Date} */ (D(b));
	const yr = x.getUTCFullYear() !== today().getUTCFullYear() ? ' ' + x.getUTCFullYear() : '';
	if (a === b) return `${x.getUTCDate()} ${monthShort(x)}${yr}`;
	return x.getUTCMonth() === y.getUTCMonth()
		? `${x.getUTCDate()}–${y.getUTCDate()} ${monthShort(x)}${yr}`
		: `${x.getUTCDate()} ${monthShort(x)} – ${y.getUTCDate()} ${monthShort(y)}${yr}`;
}

/** Texto de pastores: «Pr. A, Pr. B y Pr. C» */
/** @param {{ name: string }[]} ps */
export function pastorsTxt(ps) {
	if (!ps.length) return t('Sin pastor cargado');
	const n = ps.map((p) => 'Pr. ' + p.name);
	return n.length > 1 ? n.slice(0, -1).join(', ') + t(' y ') + n.at(-1) : n[0];
}

/** Para buscar sin tildes ni mayúsculas */
/** @param {string} s */
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
