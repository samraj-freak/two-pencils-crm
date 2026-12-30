import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { calculateDocumentTotals } from "@/lib/domain";
import { DEFAULT_TERMS_AND_CONDITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data, error } = await supabase
    .from("quotations")
    .select("*, quotation_items(*)")
    .eq("organisation_id", organisationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const quotations = (data ?? []).map((q) => ({
    ...q,
    items: (q.quotation_items ?? []).sort(
      (a: { sort_order: number }, b: { sort_order: number }) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    ),
  }));
  return NextResponse.json({ quotations });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const body = await req.json();
  if (body.lead_id) {
    const {data: target,error} = await supabase.from("leads").select("id")
      .eq("organisation_id", organisationId).eq("id", body.lead_id).is("deleted_at", null).maybeSingle();
    if (error || !target) return NextResponse.json({error:"Choose an active lead from this organisation."},{status:400});
  }
  const items = Array.isArray(body.items) ? body.items : [];
  if (!body.title || !body.recipient_name || items.length === 0) {
    return NextResponse.json(
      { error: "Project title, recipient name, and at least one line item are required." },
      { status: 400 }
    );
  }

  const totals = calculateDocumentTotals({
    items: items.map((i: { quantity: number; unit_price: number }) => ({
      quantity: Number(i.quantity || 1),
      unit_price: Number(i.unit_price || 0),
    })),
    discountType: body.discount_type === "percent" ? "percent" : "flat",
    discountValue: Number(body.discount_value || 0),
    gstEnabled: Boolean(body.gst_enabled),
    gstRate: Number(body.gst_rate || 18),
  });

  const { data: qNumber } = await supabase.rpc("next_document_number", {
    p_org_id: organisationId,
    p_doc_type: "quotation",
    p_prefix: "TP-QTN",
  });

  const shareToken = crypto.randomBytes(18).toString("base64url");
  const issueDateStr = body.issue_date || new Date().toISOString().slice(0, 10);
  const validUntil =
    body.valid_until ||
    new Date(new Date(`${issueDateStr}T00:00:00Z`).getTime() + 15 * 86400000).toISOString().slice(0, 10);

  const { data: quote, error } = await supabase
    .from("quotations")
    .insert({
      organisation_id: organisationId,
      quotation_number: qNumber || `TP-QTN-${Date.now()}`,
      lead_id: body.lead_id || null,
      client_id: body.client_id || null,
      template_style: body.template_style || "modern_agency",
      status: body.status || "draft",
      title: body.title,
      description: body.description || null,
      scope_of_work: body.scope_of_work || null,
      deliverables: Array.isArray(body.deliverables) ? body.deliverables : [],
      recipient_name: body.recipient_name,
      recipient_company: body.recipient_company || null,
      recipient_email: body.recipient_email || null,
      recipient_phone: body.recipient_phone || null,
      recipient_address: body.recipient_address || null,
      recipient_gstin: body.recipient_gstin || null,
      issue_date: issueDateStr,
      valid_until: validUntil,
      subtotal: totals.subtotal,
      discount_type: body.discount_type === "percent" ? "percent" : "flat",
      discount_value: Number(body.discount_value || 0),
      discount_amount: totals.discountAmount,
      taxable_amount: totals.taxableAmount,
      gst_enabled: Boolean(body.gst_enabled),
      gst_rate: totals.gstRate,
      gst_amount: totals.gstAmount,
      grand_total: totals.grandTotal,
      amount_in_words: totals.amountInWords,
      payment_milestones: body.payment_milestones ?? [
        { label: "Advance Payment", percent: 50 },
        { label: "Before Final Delivery", percent: 50 },
      ],
      delivery_timeline: body.delivery_timeline || null,
      revision_policy:
        body.revision_policy ||
        "Includes up to 2 rounds of revisions per milestone. Additional revisions are billed separately.",
      terms_and_conditions: body.terms_and_conditions || DEFAULT_TERMS_AND_CONDITIONS,
      signatory_name: body.signatory_name || "Nithya Siluvairaj",
      signatory_title: body.signatory_title || "Founder, Two Pencils Design Studio",
      include_upi_qr: Boolean(body.include_upi_qr),
      include_bank_details: body.include_bank_details !== false,
      share_token: shareToken,
      share_expires_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const itemRows = items.map(
    (
      item: {
        service_id?: string | null;
        title: string;
        description?: string;
        quantity: number;
        unit_label?: string;
        unit_price: number;
      },
      idx: number
    ) => ({
      quotation_id: quote.id,
      service_id: item.service_id || null,
      title: item.title,
      description: item.description || null,
      quantity: Number(item.quantity || 1),
      unit_label: item.unit_label || "unit",
      unit_price: Number(item.unit_price || 0),
      line_total: Number(item.quantity || 1) * Number(item.unit_price || 0),
      sort_order: idx,
    })
  );

  await supabase.from("quotation_items").insert(itemRows);
  await supabase.from("quotation_versions").insert({
    quotation_id: quote.id,
    version_number: 1,
    snapshot: { ...quote, items: itemRows },
    change_summary: "Initial version",
    created_by: userId,
  });

  if (body.lead_id) {
    await supabase.from("lead_activities").insert({
      organisation_id: organisationId,
      lead_id: body.lead_id,
      activity_type: "quotation_created",
      title: `Quotation ${quote.quotation_number} created`,
      source_badge: "manual",
      performed_by: userId,
    });
  }

  await logAuditEvent(auth.ctx, "quotation.created", "quotation", quote.id, {
    number: quote.quotation_number,
    grand_total: quote.grand_total,
  });

  return NextResponse.json({ quotation: { ...quote, items: itemRows } }, { status: 201 });
}
