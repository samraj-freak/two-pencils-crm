import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { calculateDocumentTotals, calculateInvoiceStatus } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { data: current } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .is("deleted_at", null)
    .single();

  if (!current) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

  const patch: Record<string, unknown> = {};
  const allowedFields = [
    "recipient_name", "recipient_company", "recipient_email", "recipient_phone",
    "recipient_address", "recipient_gstin", "invoice_type", "issue_date", "due_date",
    "status", "gst_enabled", "gst_rate", "discount_amount", "terms_and_conditions",
    "notes", "include_upi_qr",
  ];
  for (const key of allowedFields) {
    if (key in body) patch[key] = body[key];
  }

  if (Array.isArray(body.items) && body.items.length > 0) {
    const items = body.items as Array<{ title: string; description?: string; quantity: number; unit_price: number }>;
    const gstEnabled = "gst_enabled" in body ? Boolean(body.gst_enabled) : Boolean(current.gst_enabled);
    const gstRate = "gst_rate" in body ? Number(body.gst_rate) : Number(current.gst_rate || 18);
    const discountAmount = "discount_amount" in body ? Number(body.discount_amount) : Number(current.discount_amount || 0);

    const totals = calculateDocumentTotals({
      items,
      discountType: "flat",
      discountValue: discountAmount,
      gstEnabled,
      gstRate,
    });

    const computed = calculateInvoiceStatus({
      grandTotal: totals.grandTotal,
      paidAmount: Number(current.paid_amount || 0),
      dueDate: String(patch.due_date || current.due_date),
      currentStatus: String(patch.status || current.status),
    });

    patch.subtotal = totals.subtotal;
    patch.discount_amount = totals.discountAmount;
    patch.gst_enabled = gstEnabled;
    patch.gst_rate = totals.gstRate;
    patch.gst_amount = totals.gstAmount;
    patch.grand_total = totals.grandTotal;
    patch.balance_due = computed.balanceDue;
    patch.status = computed.status;
    patch.amount_in_words = totals.amountInWords;

    await supabase.from("invoice_items").delete().eq("invoice_id", id);
    await supabase.from("invoice_items").insert(
      items.map((it, idx) => ({
        invoice_id: id,
        title: it.title,
        description: it.description || null,
        quantity: Number(it.quantity || 1),
        unit_price: Number(it.unit_price || 0),
        line_total: Number(it.quantity || 1) * Number(it.unit_price || 0),
        sort_order: idx,
      }))
    );
  }

  const { data: updated, error } = await supabase
    .from("invoices")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*, invoice_items(*)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "invoice.updated", "invoice", id);
  return NextResponse.json({ invoice: { ...updated, items: updated.invoice_items ?? [] } });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  const { error } = await supabase
    .from("invoices")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "invoice.deleted", "invoice", id);
  return NextResponse.json({ ok: true });
}
