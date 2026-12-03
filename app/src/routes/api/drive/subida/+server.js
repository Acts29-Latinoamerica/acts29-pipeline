// Abre la subida de una foto o video a la carpeta de la actividad en el Drive (§9b). El navegador
// manda el archivo directo a Google con la dirección que devuelve esto (sirve una sola vez).
import { error, json } from '@sveltejs/kit';
import { abrirSubida, driveConfigurado } from '#lib/server/drive.js';
import { tr } from '#lib/i18n/core.js';

const MAX = 1024 * 1024 * 1024; // 1 GB por archivo

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals, url }) {
	if (!locals.user) error(401, tr(locals.lang, 'Entra para subir archivos.'));
	if (!driveConfigurado()) error(503, tr(locals.lang, 'Todavía no está conectada la carpeta de eventos del Drive.'));
	const b = await request.json().catch(() => ({}));
	const tipo = String(b.tipo ?? '');
	const tamano = Number(b.tamano ?? 0);
	const nombre = String(b.nombre ?? '').replace(/[\\/]/g, '-').slice(0, 180) || 'archivo';
	if (!/^(image|video)\//.test(tipo)) error(400, tr(locals.lang, 'Solo fotos o videos.'));
	if (!(tamano > 0) || tamano > MAX) error(400, tr(locals.lang, 'El archivo pesa más de 1 GB.'));
	// ¿puede subir a esta actividad? (administrador, o líder de su región): lo decide la base
	const { data: a } = await locals.supabase.from('activities').select('id, region_id, drive_folder_id').eq('id', Number(b.actividad)).maybeSingle();
	if (!a) error(404, tr(locals.lang, 'No encontré la actividad.'));
	const [{ data: roles }] = await Promise.all([locals.supabase.from('user_roles').select('role, region_id').eq('user_id', locals.user.id)]);
	const puede = (roles ?? []).some((r) => r.role === 'admin' || r.role === 'direction' || (r.role === 'region_leader' && r.region_id === a.region_id));
	if (!puede) error(403, tr(locals.lang, 'No puedes subir archivos a esta actividad.'));
	if (!a.drive_folder_id) error(409, tr(locals.lang, 'La actividad todavía no tiene carpeta en el Drive.'));
	const subida = await abrirSubida({ carpeta: a.drive_folder_id, nombre, tipo, tamano, origen: url.origin });
	return json({ subida });
}
