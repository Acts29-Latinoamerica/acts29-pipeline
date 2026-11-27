import { error } from '@sveltejs/kit';

/** Guía de uso para el equipo (administradores, líderes de región y evaluadores). */
/** @type {import('./$types').PageServerLoad} */
export async function load({ parent }) {
	const { caps } = await parent();
	if (!caps.team) error(403, 'Esta guía es para el equipo de la red.');
	return { admin: caps.admin };
}
