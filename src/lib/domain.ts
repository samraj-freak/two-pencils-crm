// Pure, framework-free domain logic for Two Pencils OS (tested directly via node --test)

export interface ScoringRules {
  verified_service_requirement: number;
  relevant_business_opportunity: number;
  verified_decision_maker: number;
  expansion_or_buying_signal: number;
  budget_compatibility: number;
  service_portfolio_relevance: number;
  positive_email_engagement: number;
}

export interface ScoreReason {
  criterion: string;
  key: keyof ScoringRules;
  points: number;
  maxPoints: number;
  matched: boolean;
  reason: string;
}

export interface LeadScoreResult {
  totalScore: number;
  tier: "hot" | "warm" | "potential" | "low_priority";
  tierLabel: "Hot" | "Warm" | "Potential" | "Low Priority";
  breakdown: ScoreReason[];
  disclaimer: string;
}

export interface ScorableLeadInput {
  service_requirement?: string | null;
  opportunities?: string[] | null;
  contact_person?: string | null;
  designation?: string | null;
  business_email?: string | null;
  email_verification_status?: string | null;
  notes?: string | null;
  estimated_value?: number | null;
  industry?: string | null;
  status?: string | null;
  has_positive_reply?: boolean;
  has_reply?: boolean;
}

export const DEFAULT_SCORE_WEIGHTS: ScoringRules = {
  verified_service_requirement: 20,
  relevant_business_opportunity: 15,
  verified_decision_maker: 15,
  expansion_or_buying_signal: 15,
  budget_compatibility: 10,
  service_portfolio_relevance: 10,
  positive_email_engagement: 15,
};

const CORE_SERVICE_KEYWORDS = [
  "brand", "logo", "graphic", "website", "web", "seo", "digital", "marketing",
  "social", "reel", "video", "photo", "newsletter", "automation", "ai", "white-label",
  "whitelabel", "brochure", "catalogue", "catalog", "landing", "menu",
];

const EXPANSION_SIGNALS = [
  "new branch", "expansion", "opening", "hiring", "rebrand", "funding",
  "launch", "expanding", "second branch", "franchise", "export",
];

const DECISION_MAKER_TITLES = [
  "founder", "co-founder", "cofounder", "owner", "director", "ceo", "md",
  "managing director", "partner", "principal", "doctor", "dr", "head", "proprietor",
];

export function calculateLeadScore(
  lead: ScorableLeadInput,
  rules: ScoringRules = DEFAULT_SCORE_WEIGHTS
): LeadScoreResult {
  const breakdown: ScoreReason[] = [];

  // 1. Verified service requirement
  const svc = (lead.service_requirement ?? "").trim();
  const hasSvc = svc.length >= 3;
  breakdown.push({
    key: "verified_service_requirement",
    criterion: "Verified service requirement",
    maxPoints: rules.verified_service_requirement,
    points: hasSvc ? rules.verified_service_requirement : 0,
    matched: hasSvc,
    reason: hasSvc ? `Documented requirement: "${svc}"` : "No verified service requirement recorded yet.",
  });

  // 2. Relevant business opportunity
  const opps = (lead.opportunities ?? []).filter((o) => o.trim().length > 0);
  const hasOpp = opps.length > 0;
  breakdown.push({
    key: "relevant_business_opportunity",
    criterion: "Relevant business opportunity",
    maxPoints: rules.relevant_business_opportunity,
    points: hasOpp ? rules.relevant_business_opportunity : 0,
    matched: hasOpp,
    reason: hasOpp ? `${opps.length} evidenced opportunity flag(s): ${opps.slice(0, 3).join(", ")}` : "No evidenced website, SEO, or branding opportunity recorded.",
  });

  // 3. Verified decision-maker contact
  const contactName = (lead.contact_person ?? "").trim();
  const desig = (lead.designation ?? "").toLowerCase();
  const isDM = DECISION_MAKER_TITLES.some((t) => desig.includes(t));
  const hasEmail = (lead.business_email ?? "").includes("@");
  const emailVerified = lead.email_verification_status === "verified";
  let dmPoints = 0;
  let dmReason = "No decision-maker contact verified.";
  if (contactName && (isDM || emailVerified) && hasEmail) {
    dmPoints = rules.verified_decision_maker;
    dmReason = `Contact "${contactName}" (${lead.designation || "email verified"}) available.`;
  } else if (contactName && hasEmail) {
    dmPoints = Math.round(rules.verified_decision_maker * 0.6);
    dmReason = `Named contact "${contactName}" with email; designation/verification pending.`;
  } else if (hasEmail) {
    dmPoints = Math.round(rules.verified_decision_maker * 0.3);
    dmReason = "Generic email available; decision-maker name pending.";
  }
  breakdown.push({
    key: "verified_decision_maker",
    criterion: "Verified decision-maker contact",
    maxPoints: rules.verified_decision_maker,
    points: dmPoints,
    matched: dmPoints > 0,
    reason: dmReason,
  });

  // 4. Business expansion or active buying signal
  const combinedText = `${opps.join(" ")} ${lead.notes ?? ""}`.toLowerCase();
  const matchedSignal = EXPANSION_SIGNALS.find((s) => combinedText.includes(s));
  breakdown.push({
    key: "expansion_or_buying_signal",
    criterion: "Business expansion or active buying signal",
    maxPoints: rules.expansion_or_buying_signal,
    points: matchedSignal ? rules.expansion_or_buying_signal : 0,
    matched: Boolean(matchedSignal),
    reason: matchedSignal ? `Signal noted: "${matchedSignal}"` : "No expansion or active buying signal documented.",
  });

  // 5. Budget compatibility evidence
  const est = Number(lead.estimated_value ?? 0);
  const budgetOk = est >= 3500;
  breakdown.push({
    key: "budget_compatibility",
    criterion: "Budget compatibility evidence",
    maxPoints: rules.budget_compatibility,
    points: budgetOk ? rules.budget_compatibility : 0,
    matched: budgetOk,
    reason: budgetOk ? `Estimated deal value ₹${est.toLocaleString("en-IN")} aligns with internal catalogue.` : "No estimated budget recorded (>= ₹3,500).",
  });

  // 6. Service and portfolio relevance
  const relevanceText = `${svc} ${lead.industry ?? ""}`.toLowerCase();
  const svcMatch = CORE_SERVICE_KEYWORDS.some((k) => relevanceText.includes(k));
  const priorityIndustries = [
    "dental", "aesthetic", "dermatology", "manufactur", "textile",
    "engineering", "industrial", "cafe", "restaurant", "agency", "studio",
  ];
  const indMatch = priorityIndustries.some((k) => (lead.industry ?? "").toLowerCase().includes(k));
  const relPoints = svcMatch || indMatch ? rules.service_portfolio_relevance : 0;
  breakdown.push({
    key: "service_portfolio_relevance",
    criterion: "Service and portfolio relevance",
    maxPoints: rules.service_portfolio_relevance,
    points: relPoints,
    matched: relPoints > 0,
    reason: relPoints > 0 ? "Aligns with Two Pencils core services or target industries." : "Outside standard service/industry fit.",
  });

  // 7. Positive email engagement
  const engagedPositive = Boolean(
    lead.has_positive_reply ||
      ["interested", "meeting_scheduled", "proposal_sent", "negotiation", "won"].includes(lead.status ?? "")
  );
  const engagedReplied = Boolean(lead.has_reply || lead.status === "replied");
  let engPoints = 0;
  let engReason = "No positive email engagement recorded yet.";
  if (engagedPositive) {
    engPoints = rules.positive_email_engagement;
    engReason = "Positive reply or active sales progression recorded.";
  } else if (engagedReplied) {
    engPoints = Math.round(rules.positive_email_engagement * 0.5);
    engReason = "Prospect replied; positive intent not yet confirmed.";
  }
  breakdown.push({
    key: "positive_email_engagement",
    criterion: "Positive email engagement",
    maxPoints: rules.positive_email_engagement,
    points: engPoints,
    matched: engPoints > 0,
    reason: engReason,
  });

  const maxTotal = Object.values(rules).reduce((acc, v) => acc + v, 0) || 100;
  const rawTotal = breakdown.reduce((acc, b) => acc + b.points, 0);
  const totalScore = Math.max(0, Math.min(100, Math.round((rawTotal / maxTotal) * 100)));

  let tier: LeadScoreResult["tier"] = "low_priority";
  let tierLabel: LeadScoreResult["tierLabel"] = "Low Priority";
  if (totalScore >= 80) {
    tier = "hot";
    tierLabel = "Hot";
  } else if (totalScore >= 60) {
    tier = "warm";
    tierLabel = "Warm";
  } else if (totalScore >= 40) {
    tier = "potential";
    tierLabel = "Potential";
  }

  return {
    totalScore,
    tier,
    tierLabel,
    breakdown,
    disclaimer: "Rule-based prioritisation indicator only — not a guaranteed probability of conversion.",
  };
}

export function normaliseEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed.includes("@")) return null;
  const [local, domain] = trimmed.split("@");
  if (!local || !domain) return null;
  if (domain === "gmail.com" || domain === "googlemail.com") {
    const cleanLocal = local.split("+")[0].replaceAll(".", "");
    return `${cleanLocal}@gmail.com`;
  }
  return `${local}@${domain}`;
}

export function normalisePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits.slice(-10);
}

export function normaliseDomain(urlOrDomain: string | null | undefined): string | null {
  if (!urlOrDomain) return null;
  let value = urlOrDomain.trim().toLowerCase();
  if (!value) return null;
  if (!value.startsWith("http://") && !value.startsWith("https://")) {
    value = `https://${value}`;
  }
  try {
    const u = new URL(value);
    const host = u.hostname.replace(/^www\./, "");
    const genericHosts = [
      "instagram.com", "facebook.com", "linkedin.com", "youtube.com",
      "google.com", "goo.gl", "wa.me", "whatsapp.com", "linktr.ee", "gmail.com",
    ];
    if (!host || genericHosts.some((g) => host === g || host.endsWith(`.${g}`))) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

export interface DuplicateCandidate {
  id: string;
  business_name: string;
  normalised_email?: string | null;
  normalised_phone?: string | null;
  normalised_domain?: string | null;
}

export interface DuplicateMatch {
  existing: DuplicateCandidate;
  matchedBy: Array<"email" | "phone" | "domain">;
}

export function findDuplicateMatches(
  candidate: { email?: string | null; phone?: string | null; website?: string | null },
  existingLeads: DuplicateCandidate[]
): DuplicateMatch[] {
  const nEmail = normaliseEmail(candidate.email);
  const nPhone = normalisePhone(candidate.phone);
  const nDomain = normaliseDomain(candidate.website);
  const matches: DuplicateMatch[] = [];

  for (const existing of existingLeads) {
    const matchedBy: Array<"email" | "phone" | "domain"> = [];
    if (nEmail && existing.normalised_email === nEmail) matchedBy.push("email");
    if (nPhone && existing.normalised_phone === nPhone) matchedBy.push("phone");
    if (nDomain && existing.normalised_domain === nDomain) matchedBy.push("domain");
    if (matchedBy.length > 0) {
      matches.push({ existing, matchedBy });
    }
  }
  return matches;
}

// Indian numbering system amount in words
const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (!h) return twoDigits(rem);
  return `${ONES[h]} Hundred${rem ? " " + twoDigits(rem) : ""}`;
}

export function amountToIndianWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return "Zero Rupees Only";
  const rounded = Math.round(amount * 100) / 100;
  let rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  if (rupees === 0 && paise === 0) return "Zero Rupees Only";

  const parts: string[] = [];
  const crore = Math.floor(rupees / 10000000);
  rupees %= 10000000;
  const lakh = Math.floor(rupees / 100000);
  rupees %= 100000;
  const thousand = Math.floor(rupees / 1000);
  rupees %= 1000;

  if (crore > 0) parts.push(`${amountToIndianWordsRaw(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rupees > 0) parts.push(threeDigits(rupees));

  let result = parts.length > 0 ? `Rupees ${parts.join(" ")}` : "Zero Rupees";
  if (paise > 0) {
    result += ` and ${twoDigits(paise)} Paise`;
  }
  return `${result} Only`;
}

function amountToIndianWordsRaw(n: number): string {
  if (n < 1000) return threeDigits(n);
  return `${amountToIndianWordsRaw(Math.floor(n / 100))} ${twoDigits(n % 100)}`;
}

export interface LineItemInput {
  quantity: number;
  unit_price: number;
}

export function calculateDocumentTotals(params: {
  items: LineItemInput[];
  discountType?: "flat" | "percent";
  discountValue?: number;
  gstEnabled?: boolean;
  gstRate?: number;
}) {
  const subtotal =
    Math.round(
      params.items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0), 0) * 100
    ) / 100;
  const discountValue = Math.max(0, Number(params.discountValue ?? 0));
  const rawDiscount =
    params.discountType === "percent" ? (subtotal * Math.min(discountValue, 100)) / 100 : discountValue;
  const discountAmount = Math.round(Math.min(rawDiscount, subtotal) * 100) / 100;
  const taxableAmount = Math.round((subtotal - discountAmount) * 100) / 100;
  const gstRate = params.gstEnabled ? Math.max(0, Number(params.gstRate ?? 0)) : 0;
  const gstAmount = params.gstEnabled ? Math.round(((taxableAmount * gstRate) / 100) * 100) / 100 : 0;
  const grandTotal = Math.round((taxableAmount + gstAmount) * 100) / 100;

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    gstRate,
    gstAmount,
    grandTotal,
    amountInWords: amountToIndianWords(grandTotal),
  };
}

export function calculateInvoiceStatus(params: {
  grandTotal: number;
  paidAmount: number;
  dueDate: string;
  currentStatus?: string;
}): { balanceDue: number; status: "draft" | "sent" | "partially_paid" | "paid" | "overdue" | "cancelled" } {
  if (params.currentStatus === "cancelled") {
    return { balanceDue: 0, status: "cancelled" };
  }
  const balanceDue = Math.max(0, Math.round((params.grandTotal - params.paidAmount) * 100) / 100);
  if (params.grandTotal > 0 && balanceDue <= 0.01) {
    return { balanceDue: 0, status: "paid" };
  }
  if (params.paidAmount > 0) {
    return { balanceDue, status: "partially_paid" };
  }
  if (params.currentStatus === "draft") {
    return { balanceDue, status: "draft" };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (params.dueDate && params.dueDate < today) {
    return { balanceDue, status: "overdue" };
  }
  return { balanceDue, status: "sent" };
}

export function safeRate(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(denominator) || denominator <= 0) return null;
  return Math.round(((numerator / denominator) * 100) * 10) / 10;
}

export function calculateAnalyticsRates(input: {
  uniqueContacted: number;
  uniquePositiveReplies: number;
  uniqueMeetingsBooked: number;
  wonClients: number;
  quotationsSent: number;
  quotationsAccepted: number;
}) {
  return {
    positiveReplyRate: safeRate(input.uniquePositiveReplies, input.uniqueContacted),
    meetingRate: safeRate(input.uniqueMeetingsBooked, input.uniqueContacted),
    clientConversionRate: safeRate(input.wonClients, input.uniqueContacted),
    quotationAcceptanceRate: safeRate(input.quotationsAccepted, input.quotationsSent),
    sampleSizes: {
      contacted: input.uniqueContacted,
      quotationsSent: input.quotationsSent,
    },
    insufficientContactData: input.uniqueContacted < 10,
    insufficientQuoteData: input.quotationsSent < 5,
  };
}

export function renderTemplate(template: string, variables: Record<string, string | null | undefined>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    return val !== undefined && val !== null && String(val).trim() !== "" ? String(val) : `[${key}]`;
  });
}

export function buildWhatsAppLink(phone: string | null | undefined, message?: string): string {
  const digits = (phone ?? "919486465877").replace(/\D/g, "");
  const cleanDigits = digits.length === 10 ? `91${digits}` : digits || "919486465877";
  const base = `https://wa.me/${cleanDigits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
