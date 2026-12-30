import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder", "manager", "accountant", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data, error } = await supabase
    .from("letterheads")
    .select("*")
    .eq("organisation_id", organisationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ letterheads: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const body = await req.json();

  if (!body.subject || !body.body_html) {
    return NextResponse.json({ error: "Subject and document body are required." }, { status: 400 });
  }

  const { data: refNo } = await supabase.rpc("next_document_number", {
    p_org_id: organisationId,
    p_doc_type: "letterhead",
    p_prefix: "TP-LTR",
  });

  const { data, error } = await supabase
    .from("letterheads")
    .insert({
      organisation_id: organisationId,
      reference_number: body.reference_number || refNo || `TP-LTR-${Date.now()}`,
      template_type: body.template_type || "general_business_letter",
      title: body.title || body.subject,
      recipient_name: body.recipient_name || null,
      recipient_designation: body.recipient_designation || null,
      recipient_company: body.recipient_company || null,
      recipient_address: body.recipient_address || null,
      issue_date: body.issue_date || new Date().toISOString().slice(0, 10),
      subject: body.subject,
      body_html: body.body_html,
      include_signature: body.include_signature !== false,
      include_stamp: Boolean(body.include_stamp),
      signatory_name: body.signatory_name || "Nithya Siluvairaj",
      signatory_title: body.signatory_title || "Founder, Two Pencils Design Studio",
      client_id: body.client_id || null,
      employee_id: body.employee_id || null,
      is_template: Boolean(body.is_template),
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ letterhead: data }, { status: 201 });
}
