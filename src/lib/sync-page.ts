import { NextRequest, NextResponse } from "next/server";
import { classify } from "./studio";
import type { SupabaseClient } from "@supabase/supabase-js";
import { refreshNextFollowUp } from "@/lib/follow-up-state";
import { decryptSecret } from "@/lib/security";
import {
  refreshGoogleAccessToken,
  syncGmailMessages,
  singleMailbox,
} from "@/lib/google";
import { normaliseEmail } from "@/lib/domain";
import { classifyEmailMessage, normaliseWarmupRules } from "@/lib/email-classifier";
import { loadGoogleSheetOutreachMap } from "@/lib/email-reconcile";

const PROTECTED_STAGES = new Set([
  "interested",
  "won",
  "lost",
  "negotiation",
  "proposal_sent",
  "meeting_scheduled",
]);

export async function syncPage(
  req: NextRequest,
  supabase: SupabaseClient,
  organisationId: string,
  userId: string | null,
) {
  const { data: integration } = await supabase
    .from("integrations")
    .select("*")
    .eq("organisation_id", organisationId)
    .eq("provider", "gmail")
    .single();

  if (!integration?.encrypted_credentials) {
    return NextResponse.json(
      {
        error:
          "Gmail is not connected yet. Connect Google OAuth in Integration Settings first.",
      },
      { status: 400 },
    );
  }

  try {
    if (
      integration.account_email?.toLowerCase() !==
      (process.env.GMAIL_EXPECTED_SENDER || "contact@twopencils.design")
        .trim()
        .toLowerCase()
    )
      throw Error("Reconnect the official Gmail account before syncing");
    const refreshToken = decryptSecret(integration.encrypted_credentials);
    const accessToken = await refreshGoogleAccessToken(refreshToken);
    const expectedSender =
      process.env.GMAIL_EXPECTED_SENDER || "contact@twopencils.design";
    const body = await req.json().catch(() => null);
    const cursor = typeof body?.pageToken === "string" ? body.pageToken : "";
    const { messages, nextPageToken, scanned } = await syncGmailMessages(
      accessToken,
      expectedSender,
      40,
      cursor,
      true,
      userId===null ? async ids=>{
        const {data}=await supabase.from("email_messages").select("gmail_message_id")
          .eq("organisation_id",organisationId).in("gmail_message_id",ids).throwOnError();
        return new Set(data.map(row=>String(row.gmail_message_id)));
      } : undefined,
    );
    const mailbox = (msg: (typeof messages)[number]) =>
      msg.isBounce
        ? msg.failedRecipient
        : singleMailbox(msg.direction === "outbound" ? msg.to : msg.from);
    const addresses = [
      ...new Set(
        messages
          .map((m) => normaliseEmail(mailbox(m)))
          .filter((v): v is string => !!v),
      ),
    ];
    const [
      { data: candidates, error: candidateError },
      { data: tracked, error: lookupError },
      { data: rulesRow },
      { data: clientsRows },
      { data: profileRows },
      sheetMap,
    ] = await Promise.all([
      supabase
        .from("leads")
        .select(
          "id,normalised_email,status,is_white_label,first_contacted_at,last_contacted_at",
        )
        .eq("organisation_id", organisationId)
        .is("deleted_at", null)
        .in("normalised_email", addresses.length ? addresses : [""]),
      supabase
        .from("email_messages")
        .select("gmail_message_id,lead_id")
        .eq("organisation_id", organisationId)
        .in(
          "gmail_message_id",
          messages.length ? messages.map((m) => m.id) : [""],
        ),
      supabase
        .from("settings")
        .select("value")
        .eq("organisation_id", organisationId)
        .eq("key", "warmup_exclusion_rules")
        .maybeSingle(),
      supabase
        .from("clients")
        .select("email")
        .eq("organisation_id", organisationId)
        .is("deleted_at", null),
      supabase
        .from("profiles")
        .select("email")
        .eq("organisation_id", organisationId),
      loadGoogleSheetOutreachMap(supabase, organisationId),
    ]);
    if (candidateError) throw new Error(candidateError.message);
    if (lookupError) throw new Error(lookupError.message);
    const byId = new Map(tracked?.map((m) => [m.gmail_message_id, m]));
    const warmupRules = normaliseWarmupRules(rulesRow?.value);
    const clientEmails = new Set(
      (clientsRows ?? [])
        .map((c) => normaliseEmail(c.email))
        .filter((v): v is string => Boolean(v)),
    );
    const internalEmails = new Set(
      (profileRows ?? [])
        .map((p) => normaliseEmail(p.email))
        .filter((v): v is string => Boolean(v)),
    );

    let synced = 0;
    let skipped = scanned - messages.length;
    let failed = 0;
    let excluded = 0;
    let unclassified = 0;

    for (const msg of messages) {
      const previous = byId.get(msg.id);
      if (previous?.lead_id) {
        skipped++;
        continue;
      }
      const rawEmail = mailbox(msg);
      const norm = normaliseEmail(rawEmail);
      const matches = candidates?.filter(
        (c) => norm && c.normalised_email === norm,
      );
      const lead = matches?.length === 1 ? matches[0] : null;
      const sheetSegment = norm ? (sheetMap.get(norm) ?? null) : null;
      const classification = classifyEmailMessage(
        {
          direction: msg.direction,
          fromEmail: msg.from,
          toEmail: msg.to,
          subject: msg.subject,
          bodyText: msg.snippet,
          gmailLabels: msg.labelIds ?? [],
          isBounce: msg.isBounce,
          sentAt: msg.date,
        },
        warmupRules,
        {
          lead,
          isClientEmail: norm ? clientEmails.has(norm) : false,
          internalEmails,
          sheetSegment,
          hasPriorOutboundToLead: Boolean(lead?.first_contacted_at),
        },
      );
      if (classification.isExcluded) excluded += 1;
      if (classification.campaignType === "unclassified") unclassified += 1;
      const label = msg.isBounce
        ? "bounced"
        : msg.direction === "outbound"
          ? "sent"
          : classify(msg.subject, msg.snippet, msg.autoSubmitted);
      const automatic = label === "automatic";
      if ((msg.isBounce || label === "unsubscribed") && norm && rawEmail) {
        await supabase
          .from("suppression_list")
          .upsert(
            {
              organisation_id: organisationId,
              email: rawEmail,
              normalised_email: norm,
              domain: norm.split("@")[1] || null,
              reason: msg.isBounce ? "bounced" : "unsubscribed",
              source: "gmail_sync",
            },
            {
              onConflict: "organisation_id,normalised_email",
              ignoreDuplicates: true,
            },
          )
          .throwOnError();
      }
      if (previous && lead) {
        const { error } = await supabase
          .from("email_messages")
          .update({
            lead_id: lead.id,
            campaign_type: classification.campaignType,
            is_excluded_from_metrics: classification.isExcluded,
            classification_reason: classification.reason,
            sheet_matched: Boolean(sheetSegment),
          })
          .eq("organisation_id", organisationId)
          .eq("gmail_message_id", msg.id)
          .is("lead_id", null);
        if (error) failed++;
        else synced++;
        continue;
      }
      if (previous) {
        skipped++;
        continue;
      }

      const status = automatic ? "replied" : label;
      const sentAtIso = new Date(msg.date || Date.now()).toISOString();

      const { data: insertedRows, error } = await supabase
        .from("email_messages")
        .upsert(
          {
            organisation_id: organisationId,
            lead_id: lead?.id ?? null,
            direction: msg.direction,
            campaign_type: classification.campaignType,
            is_excluded_from_metrics: classification.isExcluded,
            classification_reason: classification.reason,
            gmail_labels: msg.labelIds ?? [],
            sheet_matched: Boolean(sheetSegment),
            status,
            reply_sentiment: automatic
              ? "auto_reply"
              : label === "unsubscribed"
                ? "unsubscribe"
                : label === "negative_reply"
                  ? "negative"
                  : label === "positive_reply"
                    ? "positive"
                    : null,
            verification_source: "gmail_confirmed",
            gmail_message_id: msg.id,
            gmail_thread_id: msg.threadId,
            from_email: msg.from,
            to_email: msg.to,
            subject: msg.subject || "(No subject)",
            body_text: msg.snippet,
            sent_at: sentAtIso,
            replied_at:
              msg.direction === "inbound" && !msg.isBounce && !automatic
                ? sentAtIso
                : null,
          },
          {
            onConflict: "organisation_id,gmail_message_id",
            ignoreDuplicates: true,
          },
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

      if (automatic) continue;
      if (lead?.id) {
        if (msg.isBounce || msg.direction === "inbound") {
          await supabase
            .from("follow_ups")
            .update({
              status: "stopped",
              stopped_reason: msg.isBounce
                ? "Email bounced (Gmail confirmed)"
                : "Prospect replied (Gmail confirmed)",
            })
            .eq("lead_id", lead.id)
            .eq("organisation_id", organisationId)
            .in("status", ["pending", "snoozed"])
            .lte("created_at", sentAtIso)
            .throwOnError();
          await refreshNextFollowUp(supabase, organisationId, lead.id);
        }

        const leadPatch: Record<string, unknown> = {};
        if (msg.direction === "outbound") {
          if (
            !lead.first_contacted_at ||
            Date.parse(sentAtIso) < Date.parse(lead.first_contacted_at)
          )
            leadPatch.first_contacted_at = sentAtIso;
          if (
            !lead.last_contacted_at ||
            Date.parse(sentAtIso) > Date.parse(lead.last_contacted_at)
          )
            leadPatch.last_contacted_at = sentAtIso;
          if (lead.status === "new_lead" || lead.status === "qualified")
            leadPatch.status = "contacted";
        } else if (label === "unsubscribed" || label === "negative_reply") {
          leadPatch.do_not_contact = true;
        } else if (msg.isBounce) {
          leadPatch.do_not_contact = true;
          leadPatch.email_verification_status = "invalid";
        } else if (
          !PROTECTED_STAGES.has(lead.status) &&
          (!lead.last_contacted_at ||
            Date.parse(sentAtIso) >= Date.parse(lead.last_contacted_at))
        ) {
          leadPatch.status =
            label === "positive_reply" ? "interested" : "replied";
        }

        if (Object.keys(leadPatch).length > 0) {
          await supabase
            .from("leads")
            .update(leadPatch)
            .eq("organisation_id", organisationId)
            .eq("id", lead.id)
            .throwOnError();
          Object.assign(lead, leadPatch);
        }

        await supabase.from("lead_activities").insert({
          organisation_id: organisationId,
          lead_id: lead.id,
          activity_type: msg.isBounce
            ? "email_bounced"
            : msg.direction === "outbound"
              ? "email_sent"
              : "email_replied",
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
    }

    if (!nextPageToken && !failed) {
      const { error: statusError } = await supabase
        .from("integrations")
        .update({
          status: "tracking_only",
          last_synced_at: new Date().toISOString(),
          last_error: null,
          config: {
            ...(typeof integration.config === "object" && integration.config ? integration.config : {}),
            last_excluded_count: excluded,
            last_unclassified_count: unclassified,
          },
        })
        .eq("id", integration.id);
      if (statusError) throw new Error(statusError.message);
    }

    await supabase.from("automation_runs").insert({
      organisation_id: organisationId,
      automation_name: "Gmail Reconciliation Sync",
      connected_system: "Gmail API",
      verification_level: "gmail_confirmed",
      status: failed > 0 ? "partial" : "success",
      records_processed: scanned,
      records_succeeded: synced,
      records_failed: failed,
      metadata: { skipped, excluded, unclassified, more_pages: !!nextPageToken },
      completed_at: new Date().toISOString(),
    });

    if (failed)
      throw new Error(
        "Gmail sync incomplete. Review failed matches and retry.",
      );
    return NextResponse.json({
      ok: true,
      fetched: scanned,
      synced,
      skipped,
      excluded,
      unclassified,
      failed,
      nextPageToken,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gmail sync failed";
    await supabase
      .from("integrations")
      .update({ status: "error", last_error: msg })
      .eq("id", integration.id);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
