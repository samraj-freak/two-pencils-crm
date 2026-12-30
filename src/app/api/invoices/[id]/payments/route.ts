import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { amountToIndianWords, calculateInvoiceStatus } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const { id } = await params;

  const body = await req.json();
  const amount = Number(body.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Payment amount must be greater than zero." }, { status: 400 });
  }

  const { data: inv } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .single();

  if (!inv) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

  const { data: receiptNum } = await supabase.rpc("next_document_number", {
    p_org_id: organisationId,
    p_doc_type: "receipt",
    p_prefix: "TP-RCP",
  });

  const { data: payment, error: pErr } = await supabase
    .from("payments")
    .insert({
      organisation_id: organisationId,
      receipt_number: receiptNum || `TP-RCP-${Date.now()}`,
      invoice_id: id,
      client_id: inv.client_id,
      amount,
      payment_date: body.payment_date || new Date().toISOString().slice(0, 10),
      payment_method: body.payment_method || "upi",
      reference_number: body.reference_number || null,
      notes: body.notes || null,
      recorded_by: userId,
    })
    .select("*")
    .single();

  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });

  const newPaid = Math.round((Number(inv.paid_amount || 0) + amount) * 100) / 100;
  const computed = calculateInvoiceStatus({
    grandTotal: Number(inv.grand_total),
    paidAmount: newPaid,
    dueDate: inv.due_date,
    currentStatus: inv.status,
  });

  await supabase
    .from("invoices")
    .update({
      paid_amount: newPaid,
      balance_due: computed.balanceDue,
      status: computed.status,
      paid_at: computed.status === "paid" ? new Date().toISOString() : null,
    })
    .eq("id", id);

  await logAuditEvent(auth.ctx, "payment.recorded", "payment", payment.id, {
    invoice_number: inv.invoice_number,
    amount,
  });

  return NextResponse.json({
    payment: { ...payment, amount_in_words: amountToIndianWords(amount) },
    invoiceStatus: computed.status,
    balanceDue: computed.balanceDue,
  }, { status: 201 });
}
