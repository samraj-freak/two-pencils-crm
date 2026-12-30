import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  const allowed = [
    "reference_number", "template_type", "title", "recipient_name", "recipient_designation",
    "recipient_company", "recipient_address", "issue_date", "subject", "body_html",
    "include_signature", "include_stamp", "signatory_name", "signatory_title",
  ];
  for (const k of allowed) {
    if (k in body) patch[k] = body[k];
  }

  const { data, error } = await supabase
    .from("letterheads")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "letterhead.updated", "letterhead", id);
  return NextResponse.json({ letterhead: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  const { error } = await supabase
    .from("letterheads")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "letterhead.deleted", "letterhead", id);
  return NextResponse.json({ ok: true });
}
