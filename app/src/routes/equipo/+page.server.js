// Gestión › Equipo y accesos (4 dic 2026): quién entra a la app y con qué rol. Solo el administrador
// (Facundo). La base ya lo protege: user_roles y role_invites solo los escribe quien es «admin».
//
// Cómo se da un acceso:
//   · si la persona ya tiene cuenta (entró alguna vez), el rol se le da enseguida (user_roles);
//   · si no, queda una invitación (role_invites) que se aplica sola la primera vez que entra
//     con ese email (función private.handle_new_user).
import { fail, error } from '@sveltejs/kit';
import { requireView } from '#lib/server/guard.js';
import { tr } from '#lib/i18n/core.js';
import { RG } from '#lib/catalog.js';
import { RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO } from '$app/env/private';
import { enviarResend } from '#lib/server/recordatorios.js';

/** Roles que se dan desde acá. Los plantadores se invitan desde «Vista del plantador». */
const ROLES = ['admin', 'direction', 'region_leader', 'evaluator', 'member'];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals, parent }) {
	const db = locals.supabase;
	const datos = Promise.all([
		db.from('user_roles').select('user_id, role, region_id, created_at'),
		db.from('profiles').select('id, email, full_name, avatar_url, title'),
		db.from('role_invites').select('id, email, role, region_id, created_at, accepted_at, person_id').order('created_at', { ascending: false }),
		db.rpc('equipo_ingresos')
	]);
	const { caps, user } = await requireView(parent, 'team');
	if (!caps.owner) error(403, tr(locals.lang, 'Solo el administrador maneja los accesos.'));
	const [{ data: roles }, { data: perfiles }, { data: invitaciones }, { data: ingresos }] = await datos;

	const ultimo = new Map((ingresos ?? []).map((/** @type {any} */ x) => [x.user_id, x.ultimo_ingreso]));
	const porUsuario = new Map();
	for (const r of roles ?? []) {
		const l = porUsuario.get(r.user_id); if (l) l.push(r); else porUsuario.set(r.user_id, [r]);
	}
	const perfil = new Map((perfiles ?? []).map((p) => [p.id, p]));
	const conCuenta = new Set((perfiles ?? []).map((p) => String(p.email ?? '').toLowerCase()));
	const equipo = [...porUsuario].map(([id, rs]) => {
		const p = perfil.get(id);
		return { id, email: p?.email ?? '', nombre: p?.full_name ?? '', foto: p?.avatar_url ?? null, cargo: p?.title ?? null, roles: rs, ultimo: ultimo.get(id) ?? null, yo: id === user?.id };
	}).sort((a, b) => (a.nombre || a.email).localeCompare(b.nombre || b.email));
	// invitaciones que todavía no se usaron: la persona nunca entró con ese email (los plantadores se ven en su sección)
	const pendientes = (invitaciones ?? []).filter((i) => !i.accepted_at && !conCuenta.has(i.email.toLowerCase()) && i.role !== 'planter');
	return { equipo, pendientes, roles: ROLES, avisar: !!RESEND_API_KEY };
}

/** @type {import('./$types').Actions} */
export const actions = {
	invitar: async ({ locals, request, url }) => {
		const lang = locals.lang;
		const f = await request.formData();
		const email = String(f.get('email') ?? '').trim().toLowerCase();
		const role = String(f.get('role') ?? '');
		const region_id = role === 'region_leader' ? String(f.get('region') ?? '') || null : null;
		if (!EMAIL.test(email)) return fail(400, { error: tr(lang, 'Revisa el email.') });
		if (!ROLES.includes(role)) return fail(400, { error: tr(lang, 'Elige el rol.') });
		if (role === 'region_leader' && !(region_id && RG[region_id])) return fail(400, { error: tr(lang, 'Elige la región.') });
		const db = locals.supabase;

		// ¿ya tiene cuenta? entonces el rol se da ahora mismo
		const { data: p } = await db.from('profiles').select('id').eq('email', email).maybeSingle();
		const inv = await db.from('role_invites').upsert({ email, role, region_id, invited_by: locals.user?.id ?? null, accepted_at: p ? new Date().toISOString() : null },
			{ onConflict: 'email,role,region_id', ignoreDuplicates: false }).select('id');
		if (inv.error) return fail(400, { error: inv.error.message });
		if (p) {
			const r = await db.from('user_roles').upsert({ user_id: p.id, role, region_id }, { onConflict: 'user_id,role,region_id', ignoreDuplicates: true });
			if (r.error) return fail(400, { error: r.error.message });
		}

		let aviso = '';
		if (f.get('avisar') === 'on' && RESEND_API_KEY) {
			const nombreRol = tr(lang, { admin: 'Administrador', direction: 'Dirección de la red', region_leader: 'Líder de región', evaluator: 'Evaluador', member: 'Miembro de la red' }[/** @type {'admin'} */ (role)]);
			const texto = `Hola:\n\nTe dimos acceso a la app de Acts 29 América Latina (${nombreRol}${region_id ? ` · ${RG[region_id].name}` : ''}).\n\nEntra en ${url.origin} con tu cuenta de Google de ${email}, o pide un link a tu email desde esa misma página. No hace falta contraseña.\n\nSi tienes cualquier duda, responde este email.`;
			try {
				await enviarResend({ clave: RESEND_API_KEY, from: /** @type {string} */ (RESEND_FROM), replyTo: RESEND_REPLY_TO, to: [email], asunto: 'Tu acceso a la app de Acts 29 América Latina', texto, html: `<p>${texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>` });
				aviso = ' ' + tr(lang, 'Le avisamos por email.');
			} catch (e) { aviso = ' ' + tr(lang, 'No se pudo mandar el email: {e}', { e: /** @type {Error} */ (e).message }); }
		}
		return { ok: (p ? tr(lang, 'Listo: {email} ya tiene el acceso.', { email }) : tr(lang, 'Invitación guardada: {email} tiene el acceso la primera vez que entre con ese email.', { email })) + aviso };
	},

	quitarRol: async ({ locals, request }) => {
		const lang = locals.lang;
		const f = await request.formData();
		const user_id = String(f.get('user_id') ?? '');
		const role = String(f.get('role') ?? '');
		const region_id = String(f.get('region') ?? '') || null;
		// nunca dejarse a uno mismo sin acceso de administrador
		if (user_id === locals.user?.id && role === 'admin') return fail(400, { error: tr(lang, 'No puedes quitarte tu propio acceso de administrador.') });
		let q = locals.supabase.from('user_roles').delete().eq('user_id', user_id).eq('role', /** @type {any} */ (role));
		q = region_id ? q.eq('region_id', region_id) : q.is('region_id', null);
		const r = await q.select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(lang, 'No se pudo quitar ese rol.') });
		// la invitación de ese rol también se borra, para que quede claro que ya no lo tiene
		const { data: p } = await locals.supabase.from('profiles').select('email').eq('id', user_id).maybeSingle();
		if (p?.email) {
			let d = locals.supabase.from('role_invites').delete().eq('email', p.email.toLowerCase()).eq('role', /** @type {any} */ (role));
			d = region_id ? d.eq('region_id', region_id) : d.is('region_id', null);
			await d;
		}
		return { ok: tr(lang, 'Rol quitado.') };
	},

	borrarInvitacion: async ({ locals, request }) => {
		const id = Number((await request.formData()).get('id'));
		const r = await locals.supabase.from('role_invites').delete().eq('id', id).is('accepted_at', null).select('id');
		if (r.error || !r.data?.length) return fail(400, { error: r.error?.message ?? tr(locals.lang, 'No se pudo borrar la invitación.') });
		return { ok: tr(locals.lang, 'Invitación borrada.') };
	}
};
