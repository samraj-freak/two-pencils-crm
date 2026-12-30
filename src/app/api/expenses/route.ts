import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { readJson } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder", "manager", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [expRes, payRes, invRes, leadsRes] = await Promise.all([
    supabase.from("expenses").select("*").eq("organisation_id", organisationId).is("deleted_at", null).order("expense_date", { ascending: false }),
    supabase.from("payments").select("*, invoices(invoice_number, recipient_name, recipient_company)").eq("organisation_id", organisationId).order("payment_date", { ascending: false }),
    supabase.from("invoices").select("id, invoice_number, recipient_name, recipient_company, grand_total, paid_amount, balance_due, status, due_date, invoice_type, recurrence_interval").eq("organisation_id", organisationId).is("deleted_at", null),
    supabase.from("leads").select("estimated_value, status").eq("organisation_id", organisationId).is("deleted_at", null),
  ]);

  const expenses = expRes.data ?? [];
  const payments = payRes.data ?? [];
  const invoices = invRes.data ?? [];
  const leads = leadsRes.data ?? [];

  const collectedRevenue = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const invoicedRevenue = invoices.filter((i) => !["cancelled", "draft"].includes(i.status)).reduce((s, i) => s + Number(i.grand_total || 0), 0);
  const outstandingPayments = invoices.filter((i) => !["cancelled", "draft", "paid"].includes(i.status)).reduce((s, i) => s + Number(i.balance_due || 0), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const projectCosts = expenses.filter((e) => e.category === "project_cost" || e.category === "freelancer").reduce((s, e) => s + Number(e.amount || 0), 0);
  const projectedPipeline = leads.filter((l) => !["won", "lost"].includes(l.status)).reduce((s, l) => s + Number(l.estimated_value || 0), 0);
  const recurringMonthlyRevenue = invoices
    .filter((i) => i.invoice_type === "recurring" && i.recurrence_interval === "monthly" && i.status !== "cancelled")
    .reduce((s, i) => s + Number(i.grand_total || 0), 0);

  return NextResponse.json({
    expenses,
    payments,
    invoices,
    summary: {
      collectedRevenue,
      invoicedRevenue,
      outstandingPayments,
      projectedPipeline,
      totalExpenses,
      projectCosts,
      grossProfit: collectedRevenue - projectCosts,
      netProfit: collectedRevenue - totalExpenses,
      recurringMonthlyRevenue,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "accountant"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.title || !body.amount) {
    return NextResponse.json({ error: "Title and amount are required." }, { status: 400 });
  }
  const { data, error } = await supabase
    .from("expenses")
    .insert({
      organisation_id: organisationId,
      project_id: body.project_id || null,
      title: body.title,
      category: body.category || "other",
      vendor: body.vendor || null,
      amount: Number(body.amount),
      expense_date: body.expense_date || new Date().toISOString().slice(0, 10),
      payment_method: body.payment_method || "bank_transfer",
      notes: body.notes || null,
      is_recurring: Boolean(body.is_recurring),
      created_by: userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ expense: data }, { status: 201 });
}
