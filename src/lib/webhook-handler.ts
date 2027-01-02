import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { verifyWebhookRequest, checkRateLimit, getClientIp } from "./security";
import { createAdminSupabase } from "./supabase/admin";
import { BUSINESS_INFO } from "./constants";
import { normaliseDomain, normaliseEmail, normalisePhone } from "./domain";

export type WebhookKind =
  | "leads"
  | "email-sent"
  | "email-replied"
  | "email-bounced"
  | "meeting"
  | "follow-up"
  | "cold-dm"
  | "automation-status";

export async function handleWebhook(req: NextRequest, kind: WebhookKind) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`wh:${kind}:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const rawBody = await req.text();
  const authCheck = verifyWebhookRequest(req.headers, rawBody);
  if (!authCheck.ok) {
    return NextResponse.json({ error: authCheck.reason || "Unauthorized" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const supabase = createAdminSupabase();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "SUPABASE_SERVICE_ROLE_KEY is not configured. Webhooks cannot persist until configured.",
        code: "SUPABASE_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const orgId = BUSINESS_INFO.defaultOrgId;
  const idempotencyKey =
    req.headers.get("x-idempotency-key") ||
    String(payload.idempotency_key || payload.message_id || "") ||
    crypto.createHash("sha256").update(`${kind}:${rawBody}`).digest("hex").slice(0, 32);

  // Atomic deduplication via unique constraint (endpoint, idempotency_key)
  const { data: eventRow, error: dedupError } = await supabase
    .from("webhook_events")
    .upsert(
      {
        organisation_id: orgId,
        endpoint: kind,
        idempotency_key: idempotencyKey,
        payload,
        headers_summary: {
          user_agent: req.headers.get("user-agent") || "",
          content_type: req.headers.get("content-type") || "",
        },
        signature_valid: true,
        status: "received",
      },
      { onConflict: "endpoint,idempotency_key", ignoreDuplicates: true }
    )
    .select("id")
    .maybeSingle();

  if (dedupError) {
    return NextResponse.json({ error: dedupError.message }, { status: 500 });
  }

  if (!eventRow) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    let result: Record<string, unknown> = {};

    if (kind === "leads") {
      const bName = String(payload.business_name || "").trim();
      if (!bName) throw new Error("business_name is required.");
      const nEmail = normaliseEmail(payload.business_email as string | undefined);
      const nPhone = normalisePhone((payload.phone || payload.whatsapp) as string | undefined);
      const nDomain = normaliseDomain(payload.website as string | undefined);
      const { data: leadCode } = await supabase.rpc("next_document_number", {
        p_org_id: orgId,
        p_doc_type: "lead",
        p_prefix: "TP-LD",
      });
      const { data: lead, error } = await supabase
        .from("leads")
        .insert({
          organisation_id: orgId,
          lead_code: leadCode || `TP-LD-${Date.now()}`,
          business_name: bName,
          contact_person: payload.contact_person || null,
          business_email: payload.business_email || null,
          normalised_email: nEmail,
          phone: payload.phone || null,
          normalised_phone: nPhone,
          whatsapp: payload.whatsapp || null,
          website: payload.website || null,
          normalised_domain: nDomain,
          industry: payload.industry || null,
          city: payload.city || null,
          state: payload.state || "Tamil Nadu",
          country: payload.country || "India",
          lead_source: String(payload.lead_source || "n8n Automation"),
          source_url: payload.source_url || null,
          service_requirement: payload.service_requirement || null,
          notes: payload.notes || null,
          data_origin: "webhook",
        })
        .select("id, lead_code")
        .single();
      if (error) throw error;
      result = { lead };
    } else if (kind === "email-sent" || kind === "email-replied" || kind === "email-bounced") {
      const targetEmail = String(kind === "email-replied" ? payload.from_email || payload.to_email : payload.to_email || payload.email || "").trim();
      const normTarget = normaliseEmail(targetEmail);
      const { data: matchedLead } = normTarget
        ? await supabase
            .from("leads")
            .select("id")
            .eq("organisation_id", orgId)
            .eq("normalised_email", normTarget)
            .is("deleted_at", null)
            .maybeSingle()
        : { data: null };

      const status =
        kind === "email-sent"
          ? "sent"
          : kind === "email-bounced"
            ? "bounced"
            : payload.sentiment === "positive"
              ? "positive_reply"
              : payload.sentiment === "negative"
                ? "negative_reply"
                : payload.sentiment === "unsubscribe"
                  ? "unsubscribed"
                  : "replied";

      await supabase.from("email_messages").insert({
        organisation_id: orgId,
        lead_id: matchedLead?.id ?? null,
        direction: kind === "email-replied" ? "inbound" : "outbound",
        campaign_type: String(payload.campaign_type || "direct_cold"),
        status,
        verification_source: "webhook_reported",
        idempotency_key: idempotencyKey,
        gmail_message_id: (payload.gmail_message_id as string) || null,
        gmail_thread_id: (payload.gmail_thread_id as string) || null,
        from_email: String(payload.from_email || BUSINESS_INFO.email),
        to_email: String(payload.to_email || targetEmail || BUSINESS_INFO.email),
        subject: String(payload.subject || "(No subject)"),
        body_text: (payload.body_text as string) || null,
        reply_sentiment: kind === "email-replied" ? String(payload.sentiment || "neutral") : null,
        sent_at: (payload.sent_at as string) || new Date().toISOString(),
        replied_at: kind === "email-replied" ? new Date().toISOString() : null,
      });

      if (matchedLead?.id) {
        if (kind === "email-replied" || kind === "email-bounced") {
          await supabase
            .from("follow_ups")
            .update({ status: "stopped", stopped_reason: kind === "email-bounced" ? "Email bounced" : "Prospect replied" })
            .eq("lead_id", matchedLead.id)
            .eq("status", "pending");
        }
        if (kind === "email-sent") {
          await supabase
            .from("leads")
            .update({ last_contacted_at: new Date().toISOString(), status: "contacted" })
            .eq("id", matchedLead.id)
            .in("status", ["new_lead", "qualified"]);
        } else if (kind === "email-replied") {
          await supabase
            .from("leads")
            .update({ status: payload.sentiment === "positive" ? "interested" : "replied" })
            .eq("id", matchedLead.id);
        }
        await supabase.from("lead_activities").insert({
          organisation_id: orgId,
          lead_id: matchedLead.id,
          activity_type: kind === "email-sent" ? "email_sent" : kind === "email-bounced" ? "email_bounced" : "email_replied",
          title: `Webhook: ${kind.replace("-", " ")}`,
          description: String(payload.subject || ""),
          source_badge: "webhook_reported",
        });
      }

      if (normTarget && (kind === "email-bounced" || payload.sentiment === "unsubscribe")) {
        await supabase.from("suppression_list").upsert(
          {
            organisation_id: orgId,
            email: targetEmail,
            normalised_email: normTarget,
            domain: normTarget.split("@")[1] || null,
            reason: kind === "email-bounced" ? "bounced" : "unsubscribed",
            source: `webhook:${kind}`,
          },
          { onConflict: "organisation_id,normalised_email" }
        );
      }
      result = { status, matchedLeadId: matchedLead?.id ?? null };
    } else if (kind === "meeting") {
      const { data: meeting, error } = await supabase
        .from("meetings")
        .insert({
          organisation_id: orgId,
          title: String(payload.title || "Booked Meeting"),
          attendee_name: (payload.attendee_name as string) || null,
          attendee_email: (payload.attendee_email as string) || null,
          meeting_link: (payload.meeting_link as string) || null,
          start_at: String(payload.start_at || new Date().toISOString()),
          end_at: String(payload.end_at || new Date(Date.now() + 30 * 60000).toISOString()),
        })
        .select("id")
        .single();
      if (error) throw error;
      result = { meeting };
    } else if (kind === "follow-up") {
      if (!payload.lead_id) throw new Error("lead_id is required for follow-up webhook.");
      const { data: leadCheck } = await supabase
        .from("leads")
        .select("id")
        .eq("id", String(payload.lead_id))
        .eq("organisation_id", orgId)
        .is("deleted_at", null)
        .maybeSingle();
      if (!leadCheck) throw new Error("lead_id not found in organisation.");
      const { data: fu, error } = await supabase
        .from("follow_ups")
        .insert({
          organisation_id: orgId,
          lead_id: leadCheck.id,
          title: String(payload.title || "Automated Follow-up"),
          due_at: String(payload.due_at || new Date(Date.now() + 3 * 86400000).toISOString()),
          channel: String(payload.channel || "email"),
          urgency: String(payload.urgency || "normal"),
        })
        .select("id")
        .single();
      if (error) throw error;
      result = { followUp: fu };
    } else if (kind === "cold-dm") {
      const leadName = String(payload.lead_name || payload.business_name || "").trim();
      if (!leadName) throw new Error("lead_name is required for cold-dm webhook.");
      const channel = payload.channel === "instagram" ? "instagram" : "whatsapp";
      const nPhone = normalisePhone((payload.phone || payload.whatsapp) as string | undefined);
      let matchedLeadId: string | null = null;
      if (nPhone) {
        const { data: leadMatch } = await supabase
          .from("leads")
          .select("id")
          .eq("organisation_id", orgId)
          .eq("normalised_phone", nPhone)
          .is("deleted_at", null)
          .maybeSingle();
        if (leadMatch?.id) matchedLeadId = leadMatch.id;
      }
      const dmStatus = String(payload.status || "sent");
      const isReplied = ["replied", "positive_reply", "negative_reply", "interested", "meeting_booked", "converted"].includes(dmStatus);
      const { data: dm, error } = await supabase
        .from("cold_dms")
        .insert({
          organisation_id: orgId,
          lead_id: matchedLeadId,
          channel,
          lead_name: leadName,
          business_name: (payload.business_name as string) || null,
          phone: (payload.phone as string) || (payload.whatsapp as string) || null,
          instagram_handle: (payload.instagram_handle as string) || null,
          industry: (payload.industry as string) || null,
          city: (payload.city as string) || null,
          status: dmStatus,
          message_text: (payload.message_text as string) || null,
          notes: (payload.notes as string) || null,
          source: "webhook",
          sent_at: dmStatus === "draft" ? null : new Date().toISOString(),
          replied_at: isReplied ? new Date().toISOString() : null,
        })
        .select("id")
        .single();
      if (error) throw error;
      result = { dm, matchedLeadId };
    } else if (kind === "automation-status") {
      const { data: run, error } = await supabase
        .from("automation_runs")
        .insert({
          organisation_id: orgId,
          automation_name: String(payload.automation_name || "External Automation"),
          connected_system: String(payload.connected_system || "n8n / Webhook"),
          verification_level: "webhook_reported",
          status: String(payload.status || "success"),
          records_processed: Number(payload.records_processed || 0),
          records_succeeded: Number(payload.records_succeeded || 0),
          records_failed: Number(payload.records_failed || 0),
          records_pending: Number(payload.records_pending || 0),
          error_message: (payload.error_message as string) || null,
          completed_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error) throw error;
      result = { run };
    }

    if (eventRow?.id) {
      await supabase
        .from("webhook_events")
        .update({ status: "processed", processed_at: new Date().toISOString() })
        .eq("id", eventRow.id);
    }

    return NextResponse.json({ ok: true, eventId: eventRow?.id, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Processing failed";
    if (eventRow?.id) {
      await supabase
        .from("webhook_events")
        .update({ status: "failed", error_message: msg })
        .eq("id", eventRow.id);
    }
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}
