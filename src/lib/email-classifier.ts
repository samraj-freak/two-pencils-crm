function normaliseEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0) return null;
  let local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  if (!domain || !domain.includes(".")) return null;
  if (domain === "gmail.com" || domain === "googlemail.com") {
    const plusIdx = local.indexOf("+");
    if (plusIdx >= 0) local = local.slice(0, plusIdx);
    local = local.replace(/\./g, "");
  }
  return `${local}@${domain}`;
}

export type EmailCampaignType =
  | "direct_cold"
  | "white_label"
  | "follow_up"
  | "re_engagement"
  | "warm_up"
  | "client_communication"
  | "internal_communication"
  | "transactional"
  | "unclassified";

export const EXCLUDED_CAMPAIGN_TYPES = new Set<EmailCampaignType>([
  "warm_up",
  "unclassified",
  "client_communication",
  "internal_communication",
  "transactional",
]);

export const OUTREACH_CAMPAIGN_TYPES = new Set<EmailCampaignType>([
  "direct_cold",
  "white_label",
  "follow_up",
  "re_engagement",
]);

export interface WarmupRulesConfig {
  excludedEmails: string[];
  excludedDomains: string[];
  excludedLabels: string[];
  subjectPatterns: string[];
}

export const DEFAULT_WARMUP_RULES: WarmupRulesConfig = {
  excludedEmails: [],
  excludedDomains: [],
  excludedLabels: ["warm-up", "warmup", "lemwarm", "instantly", "smartlead", "mailwarm", "warmy"],
  subjectPatterns: ["[warm]", "| warm", "warmup"],
};

export interface EmailClassificationInput {
  direction: "outbound" | "inbound";
  fromEmail: string;
  toEmail: string;
  subject: string;
  bodyText?: string | null;
  gmailLabels?: string[];
  isBounce?: boolean;
  sentAt?: string | null;
}

export interface ClassificationContext {
  lead?: {
    id: string;
    is_white_label?: boolean | null;
    first_contacted_at?: string | null;
  } | null;
  isClientEmail?: boolean;
  internalEmails?: Set<string>;
  internalDomains?: Set<string>;
  sheetSegment?: "direct_cold" | "white_label" | null;
  hasPriorOutboundToLead?: boolean;
}

export interface ClassificationResult {
  campaignType: EmailCampaignType;
  isExcluded: boolean;
  reason: string;
}

const TRANSACTIONAL_LOCAL_PREFIXES = [
  "mailer-daemon",
  "postmaster",
  "noreply",
  "no-reply",
  "do-not-reply",
  "donotreply",
  "notifications",
  "billing",
  "invoices",
  "receipts",
  "support",
];

const TRANSACTIONAL_DOMAINS = new Set([
  "supabase.com",
  "vercel.com",
  "github.com",
  "accounts.google.com",
  "google.com",
  "stripe.com",
  "razorpay.com",
  "calendly.com",
]);

export function normaliseWarmupRules(raw: unknown): WarmupRulesConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_WARMUP_RULES;
  const r = raw as Partial<WarmupRulesConfig>;
  const cleanList = (arr: unknown, fallback: string[]) =>
    Array.isArray(arr)
      ? arr.map((x) => String(x).trim().toLowerCase()).filter(Boolean)
      : fallback;

  return {
    excludedEmails: cleanList(r.excludedEmails, DEFAULT_WARMUP_RULES.excludedEmails),
    excludedDomains: cleanList(r.excludedDomains, DEFAULT_WARMUP_RULES.excludedDomains),
    excludedLabels: cleanList(r.excludedLabels, DEFAULT_WARMUP_RULES.excludedLabels),
    subjectPatterns: cleanList(r.subjectPatterns, DEFAULT_WARMUP_RULES.subjectPatterns),
  };
}

export function classifyEmailMessage(
  input: EmailClassificationInput,
  rules: WarmupRulesConfig,
  ctx: ClassificationContext = {}
): ClassificationResult {
  const fromNorm = normaliseEmail(input.fromEmail) || input.fromEmail.trim().toLowerCase();
  const toNorm = normaliseEmail(input.toEmail) || input.toEmail.trim().toLowerCase();
  const peerEmail = input.direction === "outbound" ? toNorm : fromNorm;
  const peerDomain = peerEmail.split("@")[1] || "";
  const fromDomain = fromNorm.split("@")[1] || "";
  const toDomain = toNorm.split("@")[1] || "";
  const subjectLower = (input.subject || "").toLowerCase();
  const labelsLower = (input.gmailLabels ?? []).map((l) => l.toLowerCase());

  // 1. Warm-up detection (explicit evidence only — never solely because unmatched)
  if (labelsLower.some((lbl) => rules.excludedLabels.some((ex) => lbl.includes(ex)))) {
    return {
      campaignType: "warm_up",
      isExcluded: true,
      reason: "Matched Gmail warm-up label rule",
    };
  }
  if (peerEmail && rules.excludedEmails.includes(peerEmail)) {
    return {
      campaignType: "warm_up",
      isExcluded: true,
      reason: `Matched warm-up excluded email (${peerEmail})`,
    };
  }
  if (peerDomain && rules.excludedDomains.includes(peerDomain)) {
    return {
      campaignType: "warm_up",
      isExcluded: true,
      reason: `Matched warm-up excluded domain (${peerDomain})`,
    };
  }
  if (rules.subjectPatterns.some((pat) => pat && subjectLower.includes(pat))) {
    return {
      campaignType: "warm_up",
      isExcluded: true,
      reason: "Matched warm-up subject pattern",
    };
  }

  // 2. Internal studio communication
  const internalDomains = ctx.internalDomains ?? new Set(["twopencils.design"]);
  const internalEmails = ctx.internalEmails ?? new Set<string>();
  const bothInternal =
    (internalDomains.has(fromDomain) || internalEmails.has(fromNorm)) &&
    (internalDomains.has(toDomain) || internalEmails.has(toNorm));
  if (bothInternal) {
    return {
      campaignType: "internal_communication",
      isExcluded: true,
      reason: "Internal Two Pencils team communication",
    };
  }

  // 3. Transactional / automated system notifications (excluding matched lead bounces)
  const peerLocal = peerEmail.split("@")[0] || "";
  if (
    !ctx.lead &&
    !ctx.sheetSegment &&
    (input.isBounce ||
      TRANSACTIONAL_LOCAL_PREFIXES.some((p) => peerLocal.startsWith(p)) ||
      TRANSACTIONAL_DOMAINS.has(peerDomain))
  ) {
    return {
      campaignType: "transactional",
      isExcluded: true,
      reason: "System or transactional notification",
    };
  }

  // 4. Client communication (when peer is an active client and not an outreach lead)
  if (ctx.isClientEmail && !ctx.lead && !ctx.sheetSegment) {
    return {
      campaignType: "client_communication",
      isExcluded: true,
      reason: "Matched existing client record",
    };
  }

  // 5. Verified White-label outreach (lead or Google Sheet segment)
  if (ctx.lead?.is_white_label || ctx.sheetSegment === "white_label") {
    if (
      input.direction === "outbound" &&
      (ctx.hasPriorOutboundToLead || /^(re|fw|fwd):/i.test(input.subject.trim()))
    ) {
      return {
        campaignType: "follow_up",
        isExcluded: false,
        reason: "Follow-up to verified white-label prospect",
      };
    }
    return {
      campaignType: "white_label",
      isExcluded: false,
      reason: ctx.sheetSegment === "white_label"
        ? "Matched white-label Google Sheet outreach"
        : "Matched white-label lead",
    };
  }

  // 6. Verified Direct Cold / Follow-up outreach (lead or Google Sheet segment)
  if (ctx.lead || ctx.sheetSegment === "direct_cold") {
    if (
      input.direction === "outbound" &&
      (ctx.hasPriorOutboundToLead || /^(re|fw|fwd):/i.test(input.subject.trim()))
    ) {
      return {
        campaignType: "follow_up",
        isExcluded: false,
        reason: "Follow-up to verified direct prospect",
      };
    }
    return {
      campaignType: "direct_cold",
      isExcluded: false,
      reason: ctx.sheetSegment === "direct_cold"
        ? "Matched direct cold Google Sheet outreach"
        : "Matched direct CRM lead",
    };
  }

  // 7. Unmatched messages NEVER default to cold outreach
  return {
    campaignType: "unclassified",
    isExcluded: true,
    reason: "Unmatched recipient — awaiting manual review",
  };
}
