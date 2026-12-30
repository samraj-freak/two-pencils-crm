import { NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const tables = [
    "organisations", "leads", "lead_contacts", "lead_activities", "campaigns",
    "email_templates", "email_messages", "suppression_list", "follow_ups",
    "meetings", "clients", "services", "projects", "tasks", "quotations",
    "quotation_items", "invoices", "invoice_items", "payments", "expenses",
    "letterheads", "website_audits", "market_research", "settings",
  ];

  const backup: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    organisation_id: organisationId,
    data: {},
  };
  const dataBag = backup.data as Record<string, unknown>;

  for (const t of tables) {
    const isChild = ["quotation_items", "invoice_items"].includes(t);
    const q = isChild
      ? supabase.from(t).select("*").limit(5000)
      : supabase.from(t).select("*").eq(t === "organisations" ? "id" : "organisation_id", organisationId).limit(5000);
    const { data } = await q;
    dataBag[t] = data ?? [];
  }

  await logAuditEvent(auth.ctx, "backup.exported", "organisation", organisationId);
  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="two-pencils-os-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
