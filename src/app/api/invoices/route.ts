import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { calculateDocumentTotals } from "@/lib/domain";
import { DEFAULT_TERMS_AND_CONDITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder", "manager", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data, error } = await supabase
    .from("invoices")
    .select("*, invoice_items(*)")
    .eq("organisation_id", organisationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const invoices = (data ?? []).map((inv) => ({
    ...inv,
    items: (inv.invoice_items ?? []).sort(
      (a: { sort_order: number }, b: { sort_order: number }) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    ),
  }));
  return NextResponse.json({ invoices });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const body = await req.json();
  const items = Array.isArray(body.items) ? body.items : [];
  if (!body.recipient_name || items.length === 0) {
    return NextResponse.json({ error: "Recipient name and at least one item are required." }, { status: 400 });
  }

  const totals = calculateDocumentTotals({
    items,
    discountType: "flat",
    discountValue: Number(body.discount_amount || 0),
    gstEnabled: Boolean(body.gst_enabled),
    gstRate: Number(body.gst_rate || 18),
  });

  const { data: invNum } = await supabase.rpc("next_document_number", {
    p_org_id: organisationId,
    p_doc_type: "invoice",
    p_prefix: "TP-INV",
  });

  const { data: invoice, error } = await supabase
    .from("invoices")
    .insert({
      organisation_id: organisationId,
      invoice_number: invNum || `TP-INV-${Date.now()}`,
      client_id: body.client_id || null,
      project_id: body.project_id || null,
      invoice_type: body.invoice_type || "standard",
      recurrence_interval: body.recurrence_interval || null,
      status: body.status || "draft",
      recipient_name: body.recipient_name,
      recipient_company: body.recipient_company || null,
      recipient_email: body.recipient_email || null,
      recipient_phone: body.recipient_phone || null,
      recipient_address: body.recipient_address || null,
      recipient_gstin: body.recipient_gstin || null,
      issue_date: body.issue_date || new Date().toISOString().slice(0, 10),
      due_date: body.due_date || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      subtotal: totals.subtotal,
      discount_amount: totals.discountAmount,
      gst_enabled: Boolean(body.gst_enabled),
      gst_rate: totals.gstRate,
      gst_amount: totals.gstAmount,
      grand_total: totals.grandTotal,
      paid_amount: 0,
      balance_due: totals.grandTotal,
      amount_in_words: totals.amountInWords,
      terms_and_conditions: body.terms_and_conditions || DEFAULT_TERMS_AND_CONDITIONS,
      notes: body.notes || null,
      include_upi_qr: body.include_upi_qr !== false,
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const itemRows = items.map(
    (it: { title: string; description?: string; quantity: number; unit_price: number }, idx: number) => ({
      invoice_id: invoice.id,
      title: it.title,
      description: it.description || null,
      quantity: Number(it.quantity || 1),
      unit_price: Number(it.unit_price || 0),
      line_total: Number(it.quantity || 1) * Number(it.unit_price || 0),
      sort_order: idx,
    })
  );
  await supabase.from("invoice_items").insert(itemRows);
  await logAuditEvent(auth.ctx, "invoice.created", "invoice", invoice.id, {
    number: invoice.invoice_number,
    total: invoice.grand_total,
  });

  return NextResponse.json({ invoice: { ...invoice, items: itemRows } }, { status: 201 });
}
