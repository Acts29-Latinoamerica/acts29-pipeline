import { error } from '@sveltejs/kit';
import { tr } from '#lib/i18n/core.js';

/** Guía de uso para el equipo (administradores, líderes de región y evaluadores). */
/** @type {import('./$types').PageServerLoad} */
export async function load({ parent, locals }) {
	const { caps } = await parent();
	if (!caps.team) error(403, tr(locals.lang, 'Esta guía es para el equipo de la red.'));
	return { admin: caps.admin, owner: caps.owner, seguimiento: caps.seguimiento };
}
