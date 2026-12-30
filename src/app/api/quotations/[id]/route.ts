import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { amountToIndianWords, calculateDocumentTotals } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const { id } = await params;

  const body = await req.json();
  const { data: current } = await supabase
    .from("quotations")
    .select("*")
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .single();

  if (!current) return NextResponse.json({ error: "Quotation not found." }, { status: 404 });

  // Action: convert quotation -> invoice (matches invoices RLS: super_admin, founder, accountant)
  if (body.action === "convert_to_invoice") {
    if (!["super_admin", "founder", "accountant"].includes(auth.ctx.roleKey)) {
      return NextResponse.json(
        { error: "Only Super Admin, Founder, or Accountant can convert a quotation into an invoice." },
        { status: 403 }
      );
    }
    const { data: items } = await supabase
      .from("quotation_items")
      .select("*")
      .eq("quotation_id", id)
      .order("sort_order", { ascending: true });

    const { data: invNum } = await supabase.rpc("next_document_number", {
      p_org_id: organisationId,
      p_doc_type: "invoice",
      p_prefix: "TP-INV",
    });

    const pct = body.invoice_type === "advance" ? 0.5 : body.invoice_type === "final" ? 0.5 : 1;
    const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    const subtotal = round2(Number(current.subtotal) * pct);
    const discountAmount = round2(Number(current.discount_amount) * pct);
    const gstAmount = round2(Number(current.gst_amount) * pct);
    const grandTotal = round2(subtotal - discountAmount + gstAmount);
    const suffix = body.invoice_type === "advance" ? " (50% Advance)" : body.invoice_type === "final" ? " (50% Final Balance)" : "";

    const { data: inv, error: invErr } = await supabase
      .from("invoices")
      .insert({
        organisation_id: organisationId,
        invoice_number: invNum || `TP-INV-${Date.now()}`,
        quotation_id: id,
        client_id: current.client_id,
        invoice_type: body.invoice_type || "standard",
        status: "draft",
        recipient_name: current.recipient_name,
        recipient_company: current.recipient_company,
        recipient_email: current.recipient_email,
        recipient_phone: current.recipient_phone,
        recipient_address: current.recipient_address,
        recipient_gstin: current.recipient_gstin,
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        subtotal,
        discount_amount: discountAmount,
        gst_enabled: current.gst_enabled,
        gst_rate: current.gst_rate,
        gst_amount: gstAmount,
        grand_total: grandTotal,
        paid_amount: 0,
        balance_due: grandTotal,
        amount_in_words: amountToIndianWords(grandTotal),
        terms_and_conditions: current.terms_and_conditions,
        created_by: userId,
      })
      .select("*")
      .single();

    if (invErr) return NextResponse.json({ error: invErr.message }, { status: 500 });

    if (items?.length) {
      await supabase.from("invoice_items").insert(
        items.map((it, idx) => ({
          invoice_id: inv.id,
          service_id: it.service_id,
          title: `${it.title}${suffix}`,
          description: it.description,
          quantity: it.quantity,
          unit_price: round2(Number(it.unit_price) * pct),
          line_total: round2(Number(it.line_total) * pct),
          sort_order: idx,
        }))
      );
    }

    await logAuditEvent(auth.ctx, "quotation.converted_to_invoice", "invoice", inv.id, { quotationId: id });
    return NextResponse.json({ invoice: inv });
  }

  // Action: convert accepted quotation -> project
  if (body.action === "convert_to_project") {
    const { data: proj, error: pErr } = await supabase
      .from("projects")
      .insert({
        organisation_id: organisationId,
        client_id: current.client_id,
        quotation_id: id,
        name: current.title,
        budget: current.grand_total,
        description: current.description,
        assigned_to: userId,
        created_by: userId,
      })
      .select("*")
      .single();
    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
    return NextResponse.json({ project: proj });
  }

  // Standard status / content update
  if (body.lead_id) {
    const {data: target,error} = await supabase.from("leads").select("id")
      .eq("organisation_id", organisationId).eq("id", body.lead_id).is("deleted_at", null).maybeSingle();
    if (error || !target) return NextResponse.json({error:"Choose an active lead from this organisation."},{status:400});
  }
  const patch: Record<string, unknown> = { ...body };
  delete patch.action;
  delete patch.items;

  if (body.status === "sent" && !current.sent_at) patch.sent_at = new Date().toISOString();
  if (body.status === "accepted" && !current.accepted_at) patch.accepted_at = new Date().toISOString();
  if (body.status === "rejected" && !current.rejected_at) patch.rejected_at = new Date().toISOString();

  if (Array.isArray(body.items)) {
    const totals = calculateDocumentTotals({
      items: body.items,
      discountType: body.discount_type ?? current.discount_type,
      discountValue: body.discount_value ?? current.discount_value,
      gstEnabled: body.gst_enabled ?? current.gst_enabled,
      gstRate: body.gst_rate ?? current.gst_rate,
    });
    patch.subtotal = totals.subtotal;
    patch.discount_amount = totals.discountAmount;
    patch.taxable_amount = totals.taxableAmount;
    patch.gst_amount = totals.gstAmount;
    patch.grand_total = totals.grandTotal;
    patch.amount_in_words = totals.amountInWords;
    patch.version_number = (current.version_number || 1) + 1;

    await supabase.from("quotation_items").delete().eq("quotation_id", id);
    const updatedItems = body.items.map(
      (
        it: { service_id?: string | null; title: string; description?: string; quantity: number; unit_label?: string; unit_price: number },
        idx: number
      ) => ({
        quotation_id: id,
        service_id: it.service_id || null,
        title: it.title,
        description: it.description || null,
        quantity: Number(it.quantity || 1),
        unit_label: it.unit_label || "unit",
        unit_price: Number(it.unit_price || 0),
        line_total: Number(it.quantity || 1) * Number(it.unit_price || 0),
        sort_order: idx,
      })
    );
    await supabase.from("quotation_items").insert(updatedItems);
  }

  const { data: updated, error } = await supabase
    .from("quotations")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*, quotation_items(*)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (Array.isArray(body.items)) {
    await supabase.from("quotation_versions").insert({
      quotation_id: id,
      version_number: updated.version_number,
      snapshot: updated,
      change_summary: "Edited quotation",
      created_by: userId,
    });
  }

  return NextResponse.json({ quotation: { ...updated, items: updated.quotation_items ?? [] } });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  const { error } = await supabase
    .from("quotations")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "quotation.deleted", "quotation", id);
  return NextResponse.json({ ok: true });
}
