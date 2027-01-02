import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { readJson } from "@/lib/security";
import { ALL_MODULE_KEYS } from "@/lib/access";

export const dynamic = "force-dynamic";

function sanitizeModuleAccess(raw: unknown): string[] | null {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return null;
  return raw.filter((k): k is string => typeof k === "string" && ALL_MODULE_KEYS.includes(k));
}

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, roleKey, userId } = auth.ctx;

  const [profilesRes, rolesRes, invitesRes] = await Promise.all([
    supabase.from("profiles").select("*, roles(id, key, name)").eq("organisation_id", organisationId).order("full_name"),
    supabase.from("roles").select("*").order("name"),
    supabase.from("team_invitations").select("id, email, full_name, status, expires_at, created_at").eq("organisation_id", organisationId).order("created_at", { ascending: false }),
  ]);

  return NextResponse.json({
    members: profilesRes.data ?? [],
    roles: rolesRes.data ?? [],
    invitations: invitesRes.data ?? [],
    currentUserRole: roleKey,
    currentUserId: userId,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { organisationId } = auth.ctx;

  const parsed = await readJson<{
    full_name?: string;
    email?: string;
    password?: string;
    designation?: string;
    role_id?: string;
    module_access?: string[] | null;
  }>(req);

  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  const email = String(body.email || "").trim().toLowerCase();
  const fullName = String(body.full_name || "").trim();

  if (!email || !fullName || !body.role_id) {
    return NextResponse.json({ error: "Full name, email, and role are required." }, { status: 400 });
  }

  const admin = createAdminSupabase();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required to add team members." },
      { status: 503 }
    );
  }

  let authUserId: string | null = null;
  const password = String(body.password || "").trim();

  if (password) {
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    }
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createErr || !created.user) {
      return NextResponse.json({ error: createErr?.message || "Failed to create auth user." }, { status: 400 });
    }
    authUserId = created.user.id;
  } else {
    const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
    const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo: `${appOrigin}/set-password`,
    });
    if (inviteErr || !invited.user) {
      return NextResponse.json({ error: inviteErr?.message || "Failed to invite user." }, { status: 400 });
    }
    authUserId = invited.user.id;
  }

  const moduleAccess = sanitizeModuleAccess(body.module_access);

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .upsert({
      id: authUserId,
      organisation_id: organisationId,
      role_id: body.role_id,
      full_name: fullName,
      email,
      designation: body.designation?.trim() || null,
      is_active: true,
      module_access: moduleAccess,
    })
    .select("*, roles(id, key, name)")
    .single();

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  await logAuditEvent(auth.ctx, "team.member_added", "profile", profile.id, {
    email,
    role_id: body.role_id,
    module_access: moduleAccess,
  });

  return NextResponse.json({ member: profile }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { organisationId, userId } = auth.ctx;

  const parsed = await readJson<{
    id?: string;
    full_name?: string;
    designation?: string | null;
    role_id?: string;
    is_active?: boolean;
    module_access?: string[] | null;
  }>(req);

  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.id) return NextResponse.json({ error: "Member ID is required." }, { status: 400 });

  if (body.id === userId && body.is_active === false) {
    return NextResponse.json({ error: "You cannot deactivate your own account." }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const db = admin ?? auth.ctx.supabase;

  const patch: Record<string, unknown> = {};
  if (typeof body.full_name === "string" && body.full_name.trim()) patch.full_name = body.full_name.trim();
  if (body.designation !== undefined) patch.designation = body.designation ? String(body.designation).trim() : null;
  if (typeof body.role_id === "string" && body.role_id) patch.role_id = body.role_id;
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (body.module_access !== undefined) patch.module_access = sanitizeModuleAccess(body.module_access);

  const { data: updated, error } = await db
    .from("profiles")
    .update(patch)
    .eq("id", body.id)
    .eq("organisation_id", organisationId)
    .select("*, roles(id, key, name)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logAuditEvent(auth.ctx, "team.member_updated", "profile", body.id, patch);
  return NextResponse.json({ member: updated });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { organisationId, userId } = auth.ctx;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Member ID is required." }, { status: 400 });
  if (id === userId) {
    return NextResponse.json({ error: "You cannot remove your own account." }, { status: 400 });
  }

  const admin = createAdminSupabase();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required to remove team members." },
      { status: 503 }
    );
  }

  const { error: delProfErr } = await admin
    .from("profiles")
    .delete()
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (delProfErr) {
    return NextResponse.json({ error: delProfErr.message }, { status: 500 });
  }

  await admin.auth.admin.deleteUser(id).catch(() => {});
  await logAuditEvent(auth.ctx, "team.member_removed", "profile", id);
  return NextResponse.json({ ok: true });
}
