import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [locRes, indRes, resRes, leadsRes, emailsRes] = await Promise.all([
    supabase.from("target_locations").select("*").eq("organisation_id", organisationId).order("priority").order("city"),
    supabase.from("target_industries").select("*").eq("organisation_id", organisationId).order("category").order("name"),
    supabase.from("market_research").select("*").eq("organisation_id", organisationId).order("research_date", { ascending: false }),
    supabase.from("leads").select("id, city, industry, status, estimated_value").eq("organisation_id", organisationId).is("deleted_at", null),
    supabase.from("email_messages").select("lead_id, direction, status").eq("organisation_id", organisationId),
  ]);

  return NextResponse.json({
    locations: locRes.data ?? [],
    industries: indRes.data ?? [],
    research: resRes.data ?? [],
    leads: leadsRes.data ?? [],
    emails: emailsRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const body = await req.json();

  if (body.kind === "location") {
    if (!body.city) return NextResponse.json({ error: "City is required." }, { status: 400 });
    const { data, error } = await supabase
      .from("target_locations")
      .insert({
        organisation_id: organisationId,
        city: body.city,
        state: body.state || "Tamil Nadu",
        country: body.country || "India",
        priority: body.priority || "secondary",
        notes: body.notes || null,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ location: data }, { status: 201 });
  }

  const { data, error } = await supabase
    .from("market_research")
    .insert({
      organisation_id: organisationId,
      location_city: body.location_city,
      industry: body.industry,
      source_url: body.source_url || null,
      evidence_notes: body.evidence_notes || null,
      local_agency_competition: body.local_agency_competition || "unknown",
      competition_evidence: body.competition_evidence || null,
      sample_size: Number(body.sample_size || 0),
      created_by: userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ research: data }, { status: 201 });
}
