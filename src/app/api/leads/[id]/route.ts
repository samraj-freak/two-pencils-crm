import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent, getOrgScoringRules } from "@/lib/supabase/auth-context";
import { calculateLeadScore, normaliseDomain, normaliseEmail, normalisePhone } from "@/lib/domain";
import { ONBOARDING_CHECKLISTS } from "@/lib/constants";
import { pickAllowed, readJson } from "@/lib/security";

const LEAD_UPDATE_FIELDS = [
  "business_name",
  "contact_person",
  "designation",
  "business_email",
  "phone",
  "whatsapp",
  "website",
  "instagram",
  "linkedin",
  "gbp_url",
  "industry",
  "is_white_label",
  "country",
  "state",
  "city",
  "area",
  "lead_source",
  "source_url",
  "service_requirement",
  "estimated_value",
  "priority",
  "status",
  "assigned_to",
  "first_contacted_at",
  "last_contacted_at",
  "next_follow_up_at",
  "notes",
  "tags",
  "opportunities",
  "email_verification_status",
  "do_not_contact",
  "lost_reason",
  "competitor_info",
  "reconnect_at",
  "deleted_at",
] as const;

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  const [leadRes, activitiesRes, scoreRes, followUpsRes, emailsRes, quotesRes] = await Promise.all([
    supabase.from("leads").select("*").eq("id", id).eq("organisation_id", organisationId).single(),
    supabase.from("lead_activities").select("*").eq("lead_id", id).order("occurred_at", { ascending: false }).limit(100),
    supabase.from("lead_scores").select("*").eq("lead_id", id).order("calculated_at", { ascending: false }).limit(1),
    supabase.from("follow_ups").select("*").eq("lead_id", id).order("due_at", { ascending: true }),
    supabase.from("email_messages").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
    supabase.from("quotations").select("id, quotation_number, title, grand_total, status, created_at").eq("lead_id", id),
  ]);

  if (leadRes.error || !leadRes.data) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  return NextResponse.json({
    lead: leadRes.data,
    activities: activitiesRes.data ?? [],
    latestScore: scoreRes.data?.[0] ?? null,
    followUps: followUpsRes.data ?? [],
    emails: emailsRes.data ?? [],
    quotations: quotesRes.data ?? [],
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const { id } = await params;

  const parsed = await readJson(req);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const body = parsed.data;
  const { data: current, error: fetchErr } = await supabase
    .from("leads")
    .select("*")
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .single();

  if (fetchErr || !current) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }

  const updateFields: Record<string, unknown> = pickAllowed(body, LEAD_UPDATE_FIELDS);

  if ("business_email" in updateFields) {
    updateFields.normalised_email = normaliseEmail(updateFields.business_email as string | undefined);
  }
  if ("phone" in updateFields || "whatsapp" in updateFields) {
    updateFields.normalised_phone = normalisePhone(
      (updateFields.phone ?? current.phone ?? updateFields.whatsapp) as string | undefined
    );
  }
  if ("website" in updateFields) {
    updateFields.normalised_domain = normaliseDomain(updateFields.website as string | undefined);
  }

  const merged = { ...current, ...updateFields };
  const [scoringRules, emailFlags] = await Promise.all([
    getOrgScoringRules(supabase, organisationId),
    supabase.from("email_messages").select("status").eq("lead_id", id).in("status", ["replied", "positive_reply"]),
  ]);
  const statuses = (emailFlags.data ?? []).map((e) => e.status);
  const scoreRes = calculateLeadScore({
    service_requirement: merged.service_requirement,
    opportunities: merged.opportunities,
    contact_person: merged.contact_person,
    designation: merged.designation,
    business_email: merged.business_email,
    email_verification_status: merged.email_verification_status,
    notes: merged.notes,
    estimated_value: merged.estimated_value,
    industry: merged.industry,
    status: merged.status,
    has_positive_reply: statuses.includes("positive_reply"),
    has_reply: statuses.includes("replied"),
  }, scoringRules);
  updateFields.lead_score = scoreRes.totalScore;
  updateFields.score_tier = scoreRes.tier;

  const { data: updated, error } = await supabase
    .from("leads")
    .update(updateFields)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await supabase.from("lead_scores").insert({
    organisation_id: organisationId,
    lead_id: id,
    total_score: scoreRes.totalScore,
    tier: scoreRes.tier,
    breakdown: scoreRes.breakdown,
  });

  if (typeof body.status === "string" && body.status && body.status !== current.status) {
    await supabase.from("lead_activities").insert({
      organisation_id: organisationId,
      lead_id: id,
      activity_type: "status_change",
      title: `Stage changed: ${current.status.replaceAll("_", " ")} → ${body.status.replaceAll("_", " ")}`,
      description: body.lost_reason ? `Reason: ${String(body.lost_reason)}` : undefined,
      source_badge: "manual",
      performed_by: userId,
    });

    // Automatically stop active follow-ups on won/lost
    if (body.status === "won" || body.status === "lost") {
      await supabase
        .from("follow_ups")
        .update({ status: "stopped", stopped_reason: `Deal marked ${body.status}` })
        .eq("lead_id", id)
        .eq("status", "pending");
    }
  }

  let createdClient = null;
  let createdProject = null;

  // Won automation: create Client + optional onboarding checklist + Project
  if (body.status === "won" && current.status !== "won" && body.create_client_on_win !== false) {
    const { data: clientCode } = await supabase.rpc("next_document_number", {
      p_org_id: organisationId,
      p_doc_type: "client",
      p_prefix: "TP-CL",
    });
    const svcKey = Object.keys(ONBOARDING_CHECKLISTS).find((k) =>
      String(updated.service_requirement || "").toLowerCase().includes(k.toLowerCase())
    ) || "Website Development";
    const checklist = (ONBOARDING_CHECKLISTS[svcKey] ?? []).map((title) => ({ title, done: false }));

    const { data: client } = await supabase
      .from("clients")
      .insert({
        organisation_id: organisationId,
        lead_id: id,
        client_code: clientCode || `TP-CL-${Date.now()}`,
        business_name: updated.business_name,
        contact_person: updated.contact_person,
        designation: updated.designation,
        email: updated.business_email,
        phone: updated.phone,
        whatsapp: updated.whatsapp,
        website: updated.website,
        industry: updated.industry,
        city: updated.city,
        state: updated.state,
        country: updated.country,
        onboarding_checklist: checklist,
        account_manager: userId,
      })
      .select("*")
      .single();
    createdClient = client;

    if (client && body.create_project_on_win) {
      const { data: proj } = await supabase
        .from("projects")
        .insert({
          organisation_id: organisationId,
          client_id: client.id,
          name: `${updated.business_name} — ${updated.service_requirement || "Project"}`,
          service_category: svcKey,
          budget: updated.estimated_value || 0,
          onboarding_checklist: checklist,
          assigned_to: userId,
          created_by: userId,
        })
        .select("*")
        .single();
      createdProject = proj;
    }
  }

  await logAuditEvent(auth.ctx, "lead.updated", "lead", id, { fields: Object.keys(body) });
  return NextResponse.json({ lead: updated, score: scoreRes, createdClient, createdProject });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { id } = await params;

  const { error } = await supabase
    .from("leads")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  await logAuditEvent(auth.ctx, "lead.archived", "lead", id);
  return NextResponse.json({ ok: true });
}
