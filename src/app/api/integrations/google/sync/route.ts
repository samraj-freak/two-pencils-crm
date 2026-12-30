import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { decryptSecret } from "@/lib/security";
import { refreshGoogleAccessToken, syncGmailMessages } from "@/lib/google";
import { normaliseEmail } from "@/lib/domain";

export const dynamic = "force-dynamic";

const PROTECTED_STAGES = new Set(["won", "lost", "negotiation", "proposal_sent", "meeting_scheduled"]);

export async function POST(_req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const { data: integration } = await supabase
    .from("integrations")
    .select("*")
    .eq("organisation_id", organisationId)
    .eq("provider", "gmail")
    .single();

  if (!integration?.encrypted_credentials) {
    return NextResponse.json(
      { error: "Gmail is not connected yet. Connect Google OAuth in Integration Settings first." },
      { status: 400 }
    );
  }

  try {
    const refreshToken = decryptSecret(integration.encrypted_credentials);
    const accessToken = await refreshGoogleAccessToken(refreshToken);
    const expectedSender = process.env.GMAIL_EXPECTED_SENDER || "contact@twopencils.design";
    const messages = await syncGmailMessages(accessToken, expectedSender, 40);

    let synced = 0;
    let skipped = 0;
    let failed = 0;

    for (const msg of messages) {
      const targetEmail = msg.direction === "outbound" ? msg.to : msg.from;
      const emailMatch = targetEmail.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      const rawEmail = emailMatch?.[0] ?? null;
      const norm = normaliseEmail(rawEmail);

      const { data: lead } = norm
        ? await supabase
            .from("leads")
            .select("id, status, is_white_label, first_contacted_at")
            .eq("organisation_id", organisationId)
            .eq("normalised_email", norm)
            .is("deleted_at", null)
            .maybeSingle()
        : { data: null };

      const status = msg.isBounce ? "bounced" : msg.direction === "outbound" ? "sent" : "replied";
      const sentAtIso = new Date(msg.date || Date.now()).toISOString();

      const { data: insertedRows, error } = await supabase
        .from("email_messages")
        .upsert(
          {
            organisation_id: organisationId,
            lead_id: lead?.id ?? null,
            direction: msg.direction,
            campaign_type: lead?.is_white_label ? "white_label" : "direct_cold",
            status,
            verification_source: "gmail_confirmed",
            gmail_message_id: msg.id,
            gmail_thread_id: msg.threadId,
            from_email: msg.from,
            to_email: msg.to,
            subject: msg.subject || "(No subject)",
            body_text: msg.snippet,
            sent_at: sentAtIso,
            replied_at: msg.direction === "inbound" && !msg.isBounce ? sentAtIso : null,
          },
          { onConflict: "organisation_id,gmail_message_id", ignoreDuplicates: true }
        )
        .select("id");

      if (error) {
        failed += 1;
        continue;
      }
      if (!insertedRows || insertedRows.length === 0) {
        skipped += 1;
        continue;
      }

      synced += 1;

      if (lead?.id) {
        if (msg.isBounce || msg.direction === "inbound") {
          await supabase
            .from("follow_ups")
            .update({
              status: "stopped",
              stopped_reason: msg.isBounce ? "Email bounced (Gmail confirmed)" : "Prospect replied (Gmail confirmed)",
            })
            .eq("lead_id", lead.id)
            .eq("status", "pending");
        }

        const leadPatch: Record<string, unknown> = {};
        if (msg.direction === "outbound") {
          if (!lead.first_contacted_at) leadPatch.first_contacted_at = sentAtIso;
          leadPatch.last_contacted_at = sentAtIso;
          if (lead.status === "new_lead" || lead.status === "qualified") leadPatch.status = "contacted";
        } else if (!msg.isBounce && !PROTECTED_STAGES.has(lead.status)) {
          leadPatch.status = "replied";
        }

        if (Object.keys(leadPatch).length > 0) {
          await supabase.from("leads").update(leadPatch).eq("id", lead.id);
        }

        await supabase.from("lead_activities").insert({
          organisation_id: organisationId,
          lead_id: lead.id,
          activity_type: msg.isBounce ? "email_bounced" : msg.direction === "outbound" ? "email_sent" : "email_replied",
          title: msg.isBounce
            ? "Gmail Bounce Detected"
            : msg.direction === "outbound"
              ? "Gmail Sent Confirmed"
              : "Gmail Reply Received",
          description: msg.subject || "(No subject)",
          source_badge: "gmail_confirmed",
          performed_by: userId,
          occurred_at: sentAtIso,
        });
      }

      if (msg.isBounce && norm && rawEmail) {
        await supabase.from("suppression_list").upsert(
          {
            organisation_id: organisationId,
            email: rawEmail,
            normalised_email: norm,
            domain: norm.split("@")[1] || null,
            reason: "bounced",
            source: "gmail_sync",
          },
          { onConflict: "organisation_id,normalised_email" }
        );
      }
    }

    const { error: statusError } = await supabase
      .from("integrations")
      .update({ status: "tracking_only", last_synced_at: new Date().toISOString(), last_error: null })
      .eq("id", integration.id);
    if (statusError) throw new Error(statusError.message);

    await supabase.from("automation_runs").insert({
      organisation_id: organisationId,
      automation_name: "Gmail Reconciliation Sync",
      connected_system: "Gmail API",
      verification_level: "gmail_confirmed",
      status: failed > 0 ? "partial" : "success",
      records_processed: messages.length,
      records_succeeded: synced,
      records_failed: failed,
      metadata: { skipped_duplicates: skipped },
      completed_at: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, fetched: messages.length, synced, skipped, failed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gmail sync failed";
    await supabase.from("integrations").update({ status: "error", last_error: msg }).eq("id", integration.id);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
