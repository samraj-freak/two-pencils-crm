import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { readJson } from "@/lib/security";

export const dynamic = "force-dynamic";

const BACKUP_TABLES = [
  "organisations", "leads", "lead_contacts", "lead_activities", "campaigns",
  "email_templates", "email_messages", "suppression_list", "follow_ups",
  "meetings", "clients", "services", "projects", "tasks", "quotations",
  "quotation_items", "invoices", "invoice_items", "payments", "expenses",
  "letterheads", "website_audits", "market_research", "settings", "cold_dms",
];

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const backup: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    organisation_id: organisationId,
    data: {},
  };
  const dataBag = backup.data as Record<string, unknown>;

  for (const t of BACKUP_TABLES) {
    const isChild = ["quotation_items", "invoice_items"].includes(t);
    const q = isChild
      ? supabase.from(t).select("*").limit(10000)
      : supabase.from(t).select("*").eq(t === "organisations" ? "id" : "organisation_id", organisationId).limit(10000);
    if(t==="settings")q.not("key","like","studio.private.%")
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

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const parsed = await readJson<{
    exported_at?: string;
    organisation_id?: string;
    data?: Record<string, unknown>;
  }>(req);

  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const body = parsed.data;
  if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) {
    return NextResponse.json({ error: "Invalid backup structure: missing 'data' object." }, { status: 400 });
  }

  const tableCounts: Record<string, number> = {};
  const missingTables: string[] = [];
  let totalRecords = 0;

  for (const table of BACKUP_TABLES) {
    const rows = body.data[table];
    if (!Array.isArray(rows)) {
      missingTables.push(table);
    } else {
      tableCounts[table] = rows.length;
      totalRecords += rows.length;
    }
  }

  const checksum = crypto
    .createHash("sha256")
    .update(JSON.stringify(body.data))
    .digest("hex")
    .slice(0, 16);

  const verification = {
    verified_at: new Date().toISOString(),
    exported_at: body.exported_at || null,
    organisation_match: body.organisation_id === organisationId,
    total_records: totalRecords,
    missing_tables: missingTables,
    checksum,
    table_counts: tableCounts,
    valid: missingTables.length <= 2 && totalRecords >= 0,
  };

  await supabase.from("settings").upsert(
    {
      organisation_id: organisationId,
      key: "last_backup_verification",
      value: verification,
      updated_by: userId,
    },
    { onConflict: "organisation_id,key" }
  );

  await logAuditEvent(auth.ctx, "backup.verified", "organisation", organisationId, {
    totalRecords,
    checksum,
  });

  return NextResponse.json({ verification });
}
