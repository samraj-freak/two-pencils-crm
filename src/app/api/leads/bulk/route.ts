import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { action, ids, value } = await req.json();
  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "Select at least one lead." }, { status: 400 });
  }

  let errorMessage: string | null = null;
  if (action === "status") {
    const { error } = await supabase.from("leads").update({ status: value }).in("id", ids).eq("organisation_id", organisationId);
    errorMessage = error?.message ?? null;
  } else if (action === "priority") {
    const { error } = await supabase.from("leads").update({ priority: value }).in("id", ids).eq("organisation_id", organisationId);
    errorMessage = error?.message ?? null;
  } else if (action === "archive") {
    const { error } = await supabase.from("leads").update({ deleted_at: new Date().toISOString() }).in("id", ids).eq("organisation_id", organisationId);
    errorMessage = error?.message ?? null;
  } else if (action === "restore") {
    const { error } = await supabase.from("leads").update({ deleted_at: null }).in("id", ids).eq("organisation_id", organisationId);
    errorMessage = error?.message ?? null;
  } else if (action === "assign") {
    const { error } = await supabase.from("leads").update({ assigned_to: value }).in("id", ids).eq("organisation_id", organisationId);
    errorMessage = error?.message ?? null;
  } else {
    return NextResponse.json({ error: "Unsupported bulk action." }, { status: 400 });
  }

  if (errorMessage) {
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
  await logAuditEvent(auth.ctx, `leads.bulk_${action}`, "lead", null, { count: ids.length, value });
  return NextResponse.json({ ok: true, count: ids.length });
}
