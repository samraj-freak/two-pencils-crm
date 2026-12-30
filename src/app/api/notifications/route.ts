import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { readJson } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("organisation_id", organisationId)
    .or(`user_id.eq.${userId},user_id.is.null`)
    .order("created_at", { ascending: false })
    .limit(50);

  return NextResponse.json({ notifications: data ?? [] });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const parsed = await readJson<{ id?: string; markAll?: boolean }>(req);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { id, markAll } = parsed.data;

  if (markAll) {
    await supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("organisation_id", organisationId)
      .or(`user_id.eq.${userId},user_id.is.null`);
  } else if (id) {
    await supabase
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("organisation_id", organisationId)
      .or(`user_id.eq.${userId},user_id.is.null`);
  }
  return NextResponse.json({ ok: true });
}
