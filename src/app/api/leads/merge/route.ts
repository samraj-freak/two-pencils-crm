import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const { primaryId, duplicateId } = await req.json();
  if (!primaryId || !duplicateId || primaryId === duplicateId) {
    return NextResponse.json(
      { error: "Select two distinct leads to merge." },
      { status: 400 },
    );
  }

  const [{ data: primary }, { data: dupe }] = await Promise.all([
    supabase
      .from("leads")
      .select("*")
      .eq("id", primaryId)
      .eq("organisation_id", organisationId)
      .single(),
    supabase
      .from("leads")
      .select("*")
      .eq("id", duplicateId)
      .eq("organisation_id", organisationId)
      .single(),
  ]);

  if (!primary || !dupe || primary.deleted_at || dupe.deleted_at) {
    return NextResponse.json(
      { error: "One or both leads could not be found." },
      { status: 404 },
    );
  }

  const mergedTags = Array.from(
    new Set([...(primary.tags ?? []), ...(dupe.tags ?? [])]),
  );
  const mergedOpps = Array.from(
    new Set([...(primary.opportunities ?? []), ...(dupe.opportunities ?? [])]),
  );

  await supabase
    .from("leads")
    .update({
      do_not_contact: primary.do_not_contact || dupe.do_not_contact,
      normalised_email: primary.normalised_email || dupe.normalised_email,
      normalised_phone: primary.normalised_phone || dupe.normalised_phone,
      normalised_domain: primary.normalised_domain || dupe.normalised_domain,
      city: primary.city || dupe.city,
      industry: primary.industry || dupe.industry,
      contact_person: primary.contact_person || dupe.contact_person,
      designation: primary.designation || dupe.designation,
      business_email: primary.business_email || dupe.business_email,
      phone: primary.phone || dupe.phone,
      whatsapp: primary.whatsapp || dupe.whatsapp,
      website: primary.website || dupe.website,
      instagram: primary.instagram || dupe.instagram,
      linkedin: primary.linkedin || dupe.linkedin,
      gbp_link: primary.gbp_link || dupe.gbp_link,
      tags: mergedTags,
      opportunities: mergedOpps,
      notes: [
        primary.notes,
        dupe.notes ? `[Merged from ${dupe.lead_code}]: ${dupe.notes}` : null,
      ]
        .filter(Boolean)
        .join("\n\n"),
    })
    .eq("id", primaryId)
    .eq("organisation_id", organisationId)
    .throwOnError();

  const moved = await Promise.all(
    [
      "lead_activities",
      "follow_ups",
      "email_messages",
      "meetings",
      "quotations",
      "clients",
      "documents",
      "email_threads",
      "website_audits",
    ].map((table) =>
      supabase
        .from(table)
        .update({ lead_id: primaryId })
        .eq("organisation_id", organisationId)
        .eq("lead_id", duplicateId),
    ),
  );
  if (moved.some((x) => x.error))
    return NextResponse.json(
      {
        error:
          "Some links could not be moved. Both records remain active for review.",
      },
      { status: 409 },
    );
  if (primary.do_not_contact || dupe.do_not_contact)
    await supabase
      .from("follow_ups")
      .update({ status: "stopped", stopped_reason: "Merged contact on hold" })
      .eq("organisation_id", organisationId)
      .eq("lead_id", primaryId)
      .in("status", ["pending", "snoozed"])
      .throwOnError();
  await supabase
    .from("leads")
    .update({ merged_into_id: primaryId, deleted_at: new Date().toISOString() })
    .eq("organisation_id", organisationId)
    .eq("id", duplicateId)
    .throwOnError();

  await supabase.from("lead_activities").insert({
    organisation_id: organisationId,
    lead_id: primaryId,
    activity_type: "merged",
    title: `Merged duplicate lead ${dupe.lead_code} (${dupe.business_name})`,
    source_badge: "system",
    performed_by: userId,
  });

  await logAuditEvent(auth.ctx, "lead.merged", "lead", primaryId, {
    duplicateId,
    duplicateCode: dupe.lead_code,
  });
  return NextResponse.json({ ok: true, primaryId });
}
