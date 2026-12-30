import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const { primaryId, duplicateId } = await req.json();
  if (!primaryId || !duplicateId || primaryId === duplicateId) {
    return NextResponse.json({ error: "Select two distinct leads to merge." }, { status: 400 });
  }

  const [{ data: primary }, { data: dupe }] = await Promise.all([
    supabase.from("leads").select("*").eq("id", primaryId).eq("organisation_id", organisationId).single(),
    supabase.from("leads").select("*").eq("id", duplicateId).eq("organisation_id", organisationId).single(),
  ]);

  if (!primary || !dupe) {
    return NextResponse.json({ error: "One or both leads could not be found." }, { status: 404 });
  }

  const mergedTags = Array.from(new Set([...(primary.tags ?? []), ...(dupe.tags ?? [])]));
  const mergedOpps = Array.from(new Set([...(primary.opportunities ?? []), ...(dupe.opportunities ?? [])]));

  await supabase
    .from("leads")
    .update({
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
      notes: [primary.notes, dupe.notes ? `[Merged from ${dupe.lead_code}]: ${dupe.notes}` : null]
        .filter(Boolean)
        .join("\n\n"),
    })
    .eq("id", primaryId);

  // Reparent linked records
  await Promise.all([
    supabase.from("lead_activities").update({ lead_id: primaryId }).eq("lead_id", duplicateId),
    supabase.from("follow_ups").update({ lead_id: primaryId }).eq("lead_id", duplicateId),
    supabase.from("email_messages").update({ lead_id: primaryId }).eq("lead_id", duplicateId),
    supabase.from("meetings").update({ lead_id: primaryId }).eq("lead_id", duplicateId),
    supabase.from("leads").update({ merged_into_id: primaryId, deleted_at: new Date().toISOString() }).eq("id", duplicateId),
  ]);

  await supabase.from("lead_activities").insert({
    organisation_id: organisationId,
    lead_id: primaryId,
    activity_type: "merged",
    title: `Merged duplicate lead ${dupe.lead_code} (${dupe.business_name})`,
    source_badge: "system",
    performed_by: userId,
  });

  await logAuditEvent(auth.ctx, "lead.merged", "lead", primaryId, { duplicateId, duplicateCode: dupe.lead_code });
  return NextResponse.json({ ok: true, primaryId });
}
