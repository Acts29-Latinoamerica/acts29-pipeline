import { error } from '@sveltejs/kit';

/**
 * Corta el acceso a una sección si los roles de la cuenta no la incluyen.
 * (La base igual filtra los datos con RLS; esto evita mostrar pantallas que no corresponden.)
 * @template {{ views: string[] }} T
 * @param {() => Promise<T>} parent
 * @param {string} view
 */
export async function requireView(parent, view) {
	const data = await parent();
	if (!data.views.includes(view)) error(403, 'Tu cuenta no tiene acceso a esta sección.');
	return data;
}
