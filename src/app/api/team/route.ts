import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [profilesRes, rolesRes, invitesRes] = await Promise.all([
    supabase.from("profiles").select("*, roles(key, name)").eq("organisation_id", organisationId).order("full_name"),
    supabase.from("roles").select("*").order("name"),
    supabase.from("team_invitations").select("id, email, full_name, status, expires_at, created_at").eq("organisation_id", organisationId).order("created_at", { ascending: false }),
  ]);

  return NextResponse.json({
    members: profilesRes.data ?? [],
    roles: rolesRes.data ?? [],
    invitations: invitesRes.data ?? [],
  });
}
