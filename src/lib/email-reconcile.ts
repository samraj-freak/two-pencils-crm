import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseEmail } from "./domain";
import {
  classifyEmailMessage,
  normaliseWarmupRules,
  type EmailCampaignType,
} from "./email-classifier";
import { readGoogleSheetRows, refreshGoogleAccessToken } from "./google";
import { decryptSecret } from "./security";

export interface ReconcileChange {
  id: string;
  direction: string;
  from_email: string;
  to_email: string;
  subject: string;
  before_type: string;
  after_type: EmailCampaignType;
  reason: string;
  excluded: boolean;
}

export interface ReconcileSummary {
  dryRun: boolean;
  totalAudited: number;
  changesCount: number;
  beforeCounts: Record<string, number>;
  afterCounts: Record<string, number>;
  excludedCount: number;
  unclassifiedCount: number;
  sheetRowsMatched: number;
  backupSavedAt?: string;
  sampleChanges: ReconcileChange[];
}

export async function loadGoogleSheetOutreachMap(
  supabase: SupabaseClient,
  organisationId: string
): Promise<Map<string, "direct_cold" | "white_label">> {
  const map = new Map<string, "direct_cold" | "white_label">();
  let sheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "";
  let range = process.env.GOOGLE_SHEETS_RANGE || "A1:Z1000";

  if (!sheetId) {
    const { data: cfg } = await supabase
      .from("settings")
      .select("value")
      .eq("organisation_id", organisationId)
      .eq("key", "outreach_sheet_config")
      .maybeSingle();
    const val = cfg?.value as { spreadsheet_id?: string; range?: string } | null;
    if (val?.spreadsheet_id) sheetId = val.spreadsheet_id;
    if (val?.range) range = val.range;
  }
  if (!sheetId) return map;

  try {
    const { data: integration } = await supabase
      .from("integrations")
      .select("encrypted_credentials")
      .eq("organisation_id", organisationId)
      .eq("provider", "gmail")
      .maybeSingle();

    if (!integration?.encrypted_credentials) return map;
    const accessToken = await refreshGoogleAccessToken(
      decryptSecret(integration.encrypted_credentials)
    );
    const rows = await readGoogleSheetRows(accessToken, sheetId, range);
    if (rows.length < 2) return map;

    const headers = rows[0].map((h) => String(h || "").trim().toLowerCase());
    const emailIdx = headers.findIndex((h) => h.includes("email"));
    const segIdx = headers.findIndex(
      (h) => h.includes("segment") || h.includes("campaign") || h.includes("type") || h.includes("white")
    );
    if (emailIdx === -1) return map;

    for (const row of rows.slice(1)) {
      const rawEmail = row[emailIdx];
      const norm = normaliseEmail(rawEmail);
      if (!norm) continue;
      const segVal = segIdx >= 0 ? String(row[segIdx] || "").toLowerCase() : "";
      const seg: "direct_cold" | "white_label" =
        segVal.includes("white") || segVal.includes("agency")
          ? "white_label"
          : "direct_cold";
      map.set(norm, seg);
    }
  } catch {
    // Non-fatal: reconciliation proceeds with CRM + Gmail evidence if Sheets is unavailable
  }
  return map;
}

export async function reconcileHistoricalEmails(
  supabase: SupabaseClient,
  organisationId: string,
  options: { apply: boolean; userId?: string | null }
): Promise<ReconcileSummary> {
  const [messagesRes, leadsRes, clientsRes, profilesRes, rulesRes, sheetMap] =
    await Promise.all([
      supabase
        .from("email_messages")
        .select("*")
        .eq("organisation_id", organisationId)
        .order("sent_at", { ascending: true }),
      supabase
        .from("leads")
        .select("id, normalised_email, is_white_label, first_contacted_at")
        .eq("organisation_id", organisationId)
        .is("deleted_at", null),
      supabase
        .from("clients")
        .select("id, email")
        .eq("organisation_id", organisationId)
        .is("deleted_at", null),
      supabase
        .from("profiles")
        .select("email")
        .eq("organisation_id", organisationId),
      supabase
        .from("settings")
        .select("value")
        .eq("organisation_id", organisationId)
        .eq("key", "warmup_exclusion_rules")
        .maybeSingle(),
      loadGoogleSheetOutreachMap(supabase, organisationId),
    ]);

  const messages = messagesRes.data ?? [];
  const leads = leadsRes.data ?? [];
  const clients = clientsRes.data ?? [];
  const profiles = profilesRes.data ?? [];
  const rules = normaliseWarmupRules(rulesRes.data?.value);

  const leadById = new Map(leads.map((l) => [l.id, l]));
  const leadByEmail = new Map(
    leads
      .filter((l) => l.normalised_email)
      .map((l) => [String(l.normalised_email), l])
  );
  const clientEmails = new Set(
    clients
      .map((c) => normaliseEmail(c.email))
      .filter((v): v is string => Boolean(v))
  );
  const internalEmails = new Set(
    profiles
      .map((p) => normaliseEmail(p.email))
      .filter((v): v is string => Boolean(v))
  );

  const priorOutboundByLead = new Set<string>();
  const beforeCounts: Record<string, number> = {};
  const afterCounts: Record<string, number> = {};
  const changes: ReconcileChange[] = [];
  const updates: Array<{
    id: string;
    lead_id: string | null;
    campaign_type: EmailCampaignType;
    is_excluded_from_metrics: boolean;
    classification_reason: string;
    sheet_matched: boolean;
  }> = [];

  let sheetRowsMatched = 0;
  let excludedCount = 0;
  let unclassifiedCount = 0;

  for (const m of messages) {
    const beforeType = String(m.campaign_type || "unclassified");
    beforeCounts[beforeType] = (beforeCounts[beforeType] ?? 0) + 1;

    // Preserve explicit manual classifications
    if (m.classification_reason === "Manual classification") {
      afterCounts[beforeType] = (afterCounts[beforeType] ?? 0) + 1;
      if (m.is_excluded_from_metrics) excludedCount += 1;
      if (beforeType === "unclassified") unclassifiedCount += 1;
      continue;
    }

    const peerRaw = m.direction === "outbound" ? m.to_email : m.from_email;
    const peerNorm = normaliseEmail(peerRaw) || String(peerRaw || "").toLowerCase();
    const matchedLead =
      (m.lead_id ? leadById.get(m.lead_id) : null) ??
      (peerNorm ? leadByEmail.get(peerNorm) : null) ??
      null;
    const sheetSegment = peerNorm ? sheetMap.get(peerNorm) ?? null : null;
    if (sheetSegment) sheetRowsMatched += 1;

    const hasPrior = Boolean(
      matchedLead?.id && priorOutboundByLead.has(matchedLead.id)
    );
    const res = classifyEmailMessage(
      {
        direction: m.direction === "inbound" ? "inbound" : "outbound",
        fromEmail: String(m.from_email || ""),
        toEmail: String(m.to_email || ""),
        subject: String(m.subject || ""),
        bodyText: m.body_text,
        gmailLabels: Array.isArray(m.gmail_labels) ? m.gmail_labels : [],
        isBounce: m.status === "bounced",
        sentAt: m.sent_at || m.created_at,
      },
      rules,
      {
        lead: matchedLead,
        isClientEmail: peerNorm ? clientEmails.has(peerNorm) : false,
        internalEmails,
        sheetSegment,
        hasPriorOutboundToLead: hasPrior,
      }
    );

    if (m.direction === "outbound" && matchedLead?.id && !res.isExcluded) {
      priorOutboundByLead.add(matchedLead.id);
    }

    afterCounts[res.campaignType] = (afterCounts[res.campaignType] ?? 0) + 1;
    if (res.isExcluded) excludedCount += 1;
    if (res.campaignType === "unclassified") unclassifiedCount += 1;

    const newLeadId = m.lead_id || matchedLead?.id || null;
    const changed =
      beforeType !== res.campaignType ||
      Boolean(m.is_excluded_from_metrics) !== res.isExcluded ||
      newLeadId !== (m.lead_id || null);

    if (changed) {
      changes.push({
        id: m.id,
        direction: m.direction,
        from_email: String(m.from_email || ""),
        to_email: String(m.to_email || ""),
        subject: String(m.subject || ""),
        before_type: beforeType,
        after_type: res.campaignType,
        reason: res.reason,
        excluded: res.isExcluded,
      });
      updates.push({
        id: m.id,
        lead_id: newLeadId,
        campaign_type: res.campaignType,
        is_excluded_from_metrics: res.isExcluded,
        classification_reason: res.reason,
        sheet_matched: Boolean(sheetSegment),
      });
    }
  }

  let backupSavedAt: string | undefined;
  if (options.apply && updates.length > 0) {
    backupSavedAt = new Date().toISOString();
    await supabase.from("settings").upsert(
      {
        organisation_id: organisationId,
        key: "email_reclassification_backup_latest",
        value: {
          backed_up_at: backupSavedAt,
          total_messages: messages.length,
          before_counts: beforeCounts,
          snapshot: messages.map((m) => ({
            id: m.id,
            lead_id: m.lead_id,
            campaign_type: m.campaign_type,
            is_excluded_from_metrics: m.is_excluded_from_metrics,
            classification_reason: m.classification_reason,
          })),
        },
        updated_by: options.userId ?? null,
      },
      { onConflict: "organisation_id,key" }
    );

    for (const u of updates) {
      await supabase
        .from("email_messages")
        .update({
          lead_id: u.lead_id,
          campaign_type: u.campaign_type,
          is_excluded_from_metrics: u.is_excluded_from_metrics,
          classification_reason: u.classification_reason,
          sheet_matched: u.sheet_matched,
        })
        .eq("id", u.id)
        .eq("organisation_id", organisationId);
    }
  }

  return {
    dryRun: !options.apply,
    totalAudited: messages.length,
    changesCount: changes.length,
    beforeCounts,
    afterCounts,
    excludedCount,
    unclassifiedCount,
    sheetRowsMatched,
    backupSavedAt,
    sampleChanges: changes.slice(0, 30),
  };
}
