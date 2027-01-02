import { NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { reconcileHistoricalEmails } from "@/lib/email-reconcile";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const summary = await reconcileHistoricalEmails(supabase, organisationId, { apply: false });
  return NextResponse.json(summary);
}

export async function POST() {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const summary = await reconcileHistoricalEmails(supabase, organisationId, {
    apply: true,
    userId,
  });
  await logAuditEvent(auth.ctx, "emails.reconciled", "organisation", organisationId, {
    changesCount: summary.changesCount,
    excludedCount: summary.excludedCount,
    unclassifiedCount: summary.unclassifiedCount,
    backupSavedAt: summary.backupSavedAt,
  });
  return NextResponse.json(summary);
}
