import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { calculateInvoiceStatus } from "@/lib/domain";

export const dynamic = "force-dynamic";

async function syncInvoicePaidTotals(supabase: SupabaseClient, invoiceId: string) {
  const [{ data: inv }, { data: payments }] = await Promise.all([
    supabase.from("invoices").select("id, grand_total, due_date, status").eq("id", invoiceId).single(),
    supabase.from("payments").select("amount").eq("invoice_id", invoiceId),
  ]);
  if (!inv) return;
  const paidAmount = Math.round(
    (payments ?? []).reduce((s, p) => s + Number(p.amount || 0), 0) * 100
  ) / 100;
  const computed = calculateInvoiceStatus({
    grandTotal: Number(inv.grand_total),
    paidAmount,
    dueDate: inv.due_date,
    currentStatus: inv.status === "paid" && paidAmount < Number(inv.grand_total) ? "sent" : inv.status,
  });
  await supabase
    .from("invoices")
    .update({
      paid_amount: paidAmount,
      balance_due: computed.balanceDue,
      status: computed.status,
      paid_at: computed.status === "paid" ? new Date().toISOString() : null,
    })
    .eq("id", invoiceId);
}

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

  const patch: Record<string, unknown> = {};
  if ("amount" in body) {
    const amt = Number(body.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return NextResponse.json({ error: "Amount must be greater than zero." }, { status: 400 });
    }
    patch.amount = amt;
  }
  if ("payment_date" in body) patch.payment_date = body.payment_date;
  if ("payment_method" in body) patch.payment_method = body.payment_method;
  if ("reference_number" in body) patch.reference_number = body.reference_number || null;
  if ("notes" in body) patch.notes = body.notes || null;

  const { data: updated, error } = await supabase
    .from("payments")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message || "Payment receipt not found." }, { status: 404 });
  }

  await syncInvoicePaidTotals(supabase, updated.invoice_id);
  await logAuditEvent(auth.ctx, "payment.updated", "payment", id);
  return NextResponse.json({ payment: updated });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  const { data: existing } = await supabase
    .from("payments")
    .select("id, invoice_id")
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .single();

  if (!existing) return NextResponse.json({ error: "Payment receipt not found." }, { status: 404 });

  const { error } = await supabase
    .from("payments")
    .delete()
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await syncInvoicePaidTotals(supabase, existing.invoice_id);
  await logAuditEvent(auth.ctx, "payment.deleted", "payment", id);
  return NextResponse.json({ ok: true });
}
