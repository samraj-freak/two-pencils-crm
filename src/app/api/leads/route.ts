import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, logAuditEvent, getOrgScoringRules } from "@/lib/supabase/auth-context";
import {
  calculateLeadScore,
  findDuplicateMatches,
  normaliseDomain,
  normaliseEmail,
  normalisePhone,
} from "@/lib/domain";

export const dynamic = "force-dynamic";

const createLeadSchema = z.object({
  business_name: z.string().min(1, "Business name is required").max(200),
  contact_person: z.string().max(150).optional().nullable(),
  designation: z.string().max(120).optional().nullable(),
  business_email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().max(40).optional().nullable(),
  whatsapp: z.string().max(40).optional().nullable(),
  website: z.string().max(300).optional().nullable(),
  instagram: z.string().max(300).optional().nullable(),
  linkedin: z.string().max(300).optional().nullable(),
  gbp_link: z.string().max(500).optional().nullable(),
  industry: z.string().max(120).optional().nullable(),
  industry_tier: z.enum(["high_priority", "secondary_priority", "white_label", "other"]).optional().nullable(),
  country: z.string().max(80).optional().nullable(),
  state: z.string().max(80).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  area: z.string().max(120).optional().nullable(),
  lead_source: z.string().max(100).optional().nullable(),
  source_url: z.string().max(500).optional().nullable(),
  service_requirement: z.string().max(300).optional().nullable(),
  estimated_value: z.coerce.number().min(0).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  status: z.enum([
    "new_lead", "qualified", "contacted", "follow_up", "replied",
    "interested", "meeting_scheduled", "proposal_sent", "negotiation", "won", "lost",
  ]).optional(),
  is_white_label: z.boolean().optional(),
  assigned_to: z.string().uuid().optional().nullable(),
  next_follow_up_at: z.string().optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
  tags: z.array(z.string()).optional(),
  opportunities: z.array(z.string()).optional(),
  email_verification_status: z.enum(["unverified", "verified", "invalid", "risky", "catch_all"]).optional(),
  do_not_contact: z.boolean().optional(),
  allow_duplicate: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim();
  const status = sp.get("status");
  const city = sp.get("city");
  const industry = sp.get("industry");
  const priority = sp.get("priority");
  const source = sp.get("source");
  const tier = sp.get("score_tier");
  const whiteLabel = sp.get("white_label");
  const archived = sp.get("archived") === "true";
  const sortBy = sp.get("sort") || "created_at";
  const sortDir = sp.get("dir") === "asc";
  const page = Math.max(1, Number(sp.get("page") || 1) || 1);
  const pageSize = Math.min(500, Math.max(10, Number(sp.get("pageSize") || 100) || 100));
  const offset = (page - 1) * pageSize;

  let query = supabase
    .from("leads")
    .select("*", { count: "exact" })
    .eq("organisation_id", organisationId);

  query = archived ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);

  if (status && status !== "all") query = query.eq("status", status);
  if (city && city !== "all") query = query.eq("city", city);
  if (industry && industry !== "all") query = query.eq("industry", industry);
  if (priority && priority !== "all") query = query.eq("priority", priority);
  if (source && source !== "all") query = query.eq("lead_source", source);
  if (tier && tier !== "all") query = query.eq("score_tier", tier);
  if (whiteLabel === "true") query = query.eq("is_white_label", true);
  if (whiteLabel === "false") query = query.eq("is_white_label", false);

  if (q) {
    const safe = q.replace(/[%_,().\\]/g, "");
    if (safe) {
      query = query.or(
        `business_name.ilike.%${safe}%,contact_person.ilike.%${safe}%,business_email.ilike.%${safe}%,city.ilike.%${safe}%,industry.ilike.%${safe}%,lead_code.ilike.%${safe}%`
      );
    }
  }

  const allowedSorts = ["created_at", "business_name", "lead_score", "estimated_value", "next_follow_up_at", "updated_at"];
  const safeSort = allowedSorts.includes(sortBy) ? sortBy : "created_at";
  query = query.order(safeSort, { ascending: sortDir }).range(offset, offset + pageSize - 1);

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const totalCount = count ?? (data?.length ?? 0);
  return NextResponse.json({
    leads: data ?? [],
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }
  const v = parsed.data;
  const normEmail = normaliseEmail(v.business_email);
  const normPhone = normalisePhone(v.phone || v.whatsapp);
  const normDomain = normaliseDomain(v.website);

  if (!v.allow_duplicate && (normEmail || normPhone || normDomain)) {
    const orParts: string[] = [];
    if (normEmail) orParts.push(`normalised_email.eq.${normEmail}`);
    if (normPhone) orParts.push(`normalised_phone.eq.${normPhone}`);
    if (normDomain) orParts.push(`normalised_domain.eq.${normDomain}`);
    const { data: existing } = await supabase
      .from("leads")
      .select("id, business_name, normalised_email, normalised_phone, normalised_domain")
      .eq("organisation_id", organisationId)
      .is("deleted_at", null)
      .or(orParts.join(","))
      .limit(10);

    const matches = findDuplicateMatches(
      { email: v.business_email, phone: v.phone || v.whatsapp, website: v.website },
      existing ?? []
    );
    if (matches.length > 0) {
      return NextResponse.json(
        { error: "Potential duplicate lead detected.", duplicates: matches },
        { status: 409 }
      );
    }
  }

  const { data: seqCode } = await supabase.rpc("next_document_number", {
    p_org_id: organisationId,
    p_doc_type: "lead",
    p_prefix: "TP-LD",
  });
  const leadCode = seqCode || `TP-LD-${Date.now()}`;

  const scoringRules = await getOrgScoringRules(supabase, organisationId);
  const scoreRes = calculateLeadScore({
    service_requirement: v.service_requirement,
    opportunities: v.opportunities,
    contact_person: v.contact_person,
    designation: v.designation,
    business_email: v.business_email || null,
    email_verification_status: v.email_verification_status,
    notes: v.notes,
    estimated_value: v.estimated_value,
    industry: v.industry,
    status: v.status || "new_lead",
  }, scoringRules);

  const { data: created, error } = await supabase
    .from("leads")
    .insert({
      organisation_id: organisationId,
      lead_code: leadCode,
      business_name: v.business_name,
      contact_person: v.contact_person || null,
      designation: v.designation || null,
      business_email: v.business_email || null,
      normalised_email: normEmail,
      phone: v.phone || null,
      normalised_phone: normPhone,
      whatsapp: v.whatsapp || null,
      website: v.website || null,
      normalised_domain: normDomain,
      instagram: v.instagram || null,
      linkedin: v.linkedin || null,
      gbp_link: v.gbp_link || null,
      industry: v.industry || null,
      industry_tier: v.industry_tier || null,
      country: v.country || "India",
      state: v.state || "Tamil Nadu",
      city: v.city || null,
      area: v.area || null,
      lead_source: v.lead_source || "Manual Research",
      source_url: v.source_url || null,
      service_requirement: v.service_requirement || null,
      estimated_value: v.estimated_value ?? 0,
      lead_score: scoreRes.totalScore,
      score_tier: scoreRes.tier,
      priority: v.priority || "medium",
      status: v.status || "new_lead",
      is_white_label: Boolean(v.is_white_label),
      assigned_to: v.assigned_to || userId,
      next_follow_up_at: v.next_follow_up_at || null,
      notes: v.notes || null,
      tags: v.tags ?? [],
      opportunities: v.opportunities ?? [],
      email_verification_status: v.email_verification_status || "unverified",
      do_not_contact: Boolean(v.do_not_contact),
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await Promise.all([
    supabase.from("lead_scores").insert({
      organisation_id: organisationId,
      lead_id: created.id,
      total_score: scoreRes.totalScore,
      tier: scoreRes.tier,
      breakdown: scoreRes.breakdown,
    }),
    supabase.from("lead_activities").insert({
      organisation_id: organisationId,
      lead_id: created.id,
      activity_type: "created",
      title: `Lead created (${leadCode})`,
      description: `Added via ${v.lead_source || "Manual Research"}. Initial score: ${scoreRes.totalScore}/100 (${scoreRes.tierLabel}).`,
      source_badge: "manual",
      performed_by: userId,
    }),
  ]);

  await logAuditEvent(auth.ctx, "lead.created", "lead", created.id, { business_name: v.business_name });
  return NextResponse.json({ lead: created, score: scoreRes }, { status: 201 });
}
