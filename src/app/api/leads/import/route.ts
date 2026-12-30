import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent, getOrgScoringRules } from "@/lib/supabase/auth-context";
import {
  calculateLeadScore,
  findDuplicateMatches,
  normaliseDomain,
  normaliseEmail,
  normalisePhone,
} from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const body = await req.json();
  const rows: Array<Record<string, unknown>> = Array.isArray(body.rows) ? body.rows : [];
  const mode: "preview" | "commit" = body.mode === "commit" ? "commit" : "preview";
  const skipDuplicates = body.skipDuplicates !== false;
  const sourceLabel = String(body.sourceLabel || "Excel Import (Day 1)");

  if (rows.length === 0) {
    return NextResponse.json({ error: "No rows provided for import." }, { status: 400 });
  }

  const [existingRes, scoringRules] = await Promise.all([
    supabase
      .from("leads")
      .select("id, business_name, normalised_email, normalised_phone, normalised_domain")
      .eq("organisation_id", organisationId)
      .is("deleted_at", null),
    getOrgScoringRules(supabase, organisationId),
  ]);

  const pool = [...(existingRes.data ?? [])];
  const duplicates: Array<{ rowIndex: number; business_name: string; matchedBy: string[]; existingName: string }> = [];
  const toInsert: Array<Record<string, unknown>> = [];
  const invalid: Array<{ rowIndex: number; reason: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const businessName = String(r.business_name ?? "").trim();
    if (!businessName) {
      invalid.push({ rowIndex: i + 1, reason: "Missing business name" });
      continue;
    }

    const email = r.business_email ? String(r.business_email).trim() : null;
    const phone = r.phone ? String(r.phone).trim() : null;
    const whatsapp = r.whatsapp ? String(r.whatsapp).trim() : null;
    const website = r.website ? String(r.website).trim() : null;

    const dupes = findDuplicateMatches({ email, phone: phone || whatsapp, website }, pool);
    if (dupes.length > 0) {
      duplicates.push({
        rowIndex: i + 1,
        business_name: businessName,
        matchedBy: dupes[0].matchedBy,
        existingName: dupes[0].existing.business_name,
      });
      if (skipDuplicates) continue;
    }

    const nEmail = normaliseEmail(email);
    const nPhone = normalisePhone(phone || whatsapp);
    const nDomain = normaliseDomain(website);
    const opportunities =
      typeof r.opportunities === "string"
        ? r.opportunities.split(/[;,]/).map((s) => s.trim()).filter(Boolean)
        : Array.isArray(r.opportunities)
          ? r.opportunities.map(String)
          : [];
    const tags =
      typeof r.tags === "string"
        ? r.tags.split(/[;,]/).map((s) => s.trim()).filter(Boolean)
        : Array.isArray(r.tags)
          ? r.tags.map(String)
          : [];

    const scoreRes = calculateLeadScore({
      service_requirement: r.service_requirement ? String(r.service_requirement) : null,
      opportunities,
      contact_person: r.contact_person ? String(r.contact_person) : null,
      designation: r.designation ? String(r.designation) : null,
      business_email: email,
      estimated_value: Number(r.estimated_value || 0),
      industry: r.industry ? String(r.industry) : null,
      notes: r.notes ? String(r.notes) : null,
    }, scoringRules);

    const record = {
      business_name: businessName,
      contact_person: r.contact_person ? String(r.contact_person).trim() : null,
      designation: r.designation ? String(r.designation).trim() : null,
      business_email: email || null,
      normalised_email: nEmail,
      phone,
      normalised_phone: nPhone,
      whatsapp,
      website,
      normalised_domain: nDomain,
      instagram: r.instagram ? String(r.instagram).trim() : null,
      linkedin: r.linkedin ? String(r.linkedin).trim() : null,
      gbp_link: r.gbp_link ? String(r.gbp_link).trim() : null,
      industry: r.industry ? String(r.industry).trim() : null,
      country: r.country ? String(r.country).trim() : "India",
      state: r.state ? String(r.state).trim() : "Tamil Nadu",
      city: r.city ? String(r.city).trim() : null,
      area: r.area ? String(r.area).trim() : null,
      lead_source: r.lead_source ? String(r.lead_source).trim() : sourceLabel,
      source_url: r.source_url ? String(r.source_url).trim() : null,
      service_requirement: r.service_requirement ? String(r.service_requirement).trim() : null,
      estimated_value: Number(r.estimated_value || 0) || 0,
      priority: ["low", "medium", "high", "urgent"].includes(String(r.priority)) ? String(r.priority) : "medium",
      status: "new_lead",
      notes: r.notes ? String(r.notes).trim() : null,
      tags,
      opportunities,
      lead_score: scoreRes.totalScore,
      score_tier: scoreRes.tier,
      data_origin: "imported",
    };

    pool.push({
      id: `pending-${i}`,
      business_name: businessName,
      normalised_email: nEmail,
      normalised_phone: nPhone,
      normalised_domain: nDomain,
    });
    toInsert.push(record);
  }

  if (mode === "preview") {
    return NextResponse.json({
      totalRows: rows.length,
      readyToImport: toInsert.length,
      duplicateCount: duplicates.length,
      invalidCount: invalid.length,
      duplicates,
      invalid,
      sample: toInsert.slice(0, 10),
    });
  }

  // Commit imports with atomic lead codes
  const insertedIds: string[] = [];
  for (const item of toInsert) {
    const { data: leadCode } = await supabase.rpc("next_document_number", {
      p_org_id: organisationId,
      p_doc_type: "lead",
      p_prefix: "TP-LD",
    });
    const { data: created, error } = await supabase
      .from("leads")
      .insert({
        ...item,
        organisation_id: organisationId,
        lead_code: leadCode || `TP-LD-${Date.now()}-${insertedIds.length}`,
        assigned_to: userId,
        created_by: userId,
      })
      .select("id")
      .single();
    if (!error && created) insertedIds.push(created.id);
  }

  await supabase.from("automation_runs").insert({
    organisation_id: organisationId,
    automation_name: `Spreadsheet Import (${sourceLabel})`,
    connected_system: "CSV / Excel Import",
    verification_level: "imported",
    status: invalid.length > 0 ? "partial" : "success",
    records_processed: rows.length,
    records_succeeded: insertedIds.length,
    records_failed: invalid.length,
    records_pending: 0,
    completed_at: new Date().toISOString(),
  });

  await logAuditEvent(auth.ctx, "leads.imported", "lead", null, {
    imported: insertedIds.length,
    skippedDuplicates: duplicates.length,
    sourceLabel,
  });

  return NextResponse.json({
    imported: insertedIds.length,
    skippedDuplicates: duplicates.length,
    invalidCount: invalid.length,
  });
}
