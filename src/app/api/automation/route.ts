import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [intRes, runsRes, whRes, msgCountRes] = await Promise.all([
    supabase.from("integrations").select("id, provider, display_name, status, account_email, config, last_synced_at, last_error, updated_at").eq("organisation_id", organisationId),
    supabase.from("automation_runs").select("*").eq("organisation_id", organisationId).order("started_at", { ascending: false }).limit(50),
    supabase.from("webhook_events").select("id, endpoint, status, signature_valid, error_message, retry_count, created_at, processed_at").eq("organisation_id", organisationId).order("created_at", { ascending: false }).limit(50),
    supabase.from("email_messages").select("verification_source").eq("organisation_id", organisationId),
  ]);

  const bySource = { gmail_confirmed: 0, imported: 0, webhook_reported: 0, manual: 0, unverified: 0 };
  for (const m of msgCountRes.data ?? []) {
    const k = m.verification_source as keyof typeof bySource;
    if (k in bySource) bySource[k] += 1;
  }

  return NextResponse.json({
    integrations: intRes.data ?? [],
    runs: runsRes.data ?? [],
    webhookEvents: whRes.data ?? [],
    reconciliationCounts: bySource,
  });
}
