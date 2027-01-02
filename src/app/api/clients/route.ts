import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { readJson } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [clientsRes, paymentsRes, projectsRes] = await Promise.all([
    supabase.from("clients").select("*").eq("organisation_id", organisationId).is("deleted_at", null).order("created_at", { ascending: false }),
    supabase.from("payments").select("client_id, amount").eq("organisation_id", organisationId),
    supabase.from("projects").select("id, client_id, stage").eq("organisation_id", organisationId).is("deleted_at", null),
  ]);

  if (clientsRes.error) return NextResponse.json({ error: clientsRes.error.message }, { status: 500 });
  const ltvMap = new Map<string, number>();
  for (const p of paymentsRes.data ?? []) {
    if (p.client_id) ltvMap.set(p.client_id, (ltvMap.get(p.client_id) ?? 0) + Number(p.amount || 0));
  }
  const projCountMap = new Map<string, number>();
  for (const pr of projectsRes.data ?? []) {
    if (pr.client_id) projCountMap.set(pr.client_id, (projCountMap.get(pr.client_id) ?? 0) + 1);
  }

  const clients = (clientsRes.data ?? []).map((c) => ({
    ...c,
    lifetime_revenue: ltvMap.get(c.id) ?? 0,
    project_count: projCountMap.get(c.id) ?? 0,
  }));
  return NextResponse.json({ clients });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.business_name) {
    return NextResponse.json({ error: "Business name is required." }, { status: 400 });
  }
  const { data: code } = await supabase.rpc("next_document_number", {
    p_org_id: organisationId,
    p_doc_type: "client",
    p_prefix: "TP-CL",
  });
  const { data, error } = await supabase
    .from("clients")
    .insert({
      organisation_id: organisationId,
      client_code: code || `TP-CL-${Date.now()}`,
      business_name: body.business_name,
      contact_person: body.contact_person || null,
      email: body.email || null,
      phone: body.phone || null,
      whatsapp: body.whatsapp || null,
      website: body.website || null,
      industry: body.industry || null,
      lead_source: body.lead_source || null,
      city: body.city || null,
      gstin: body.gstin || null,
      renewal_date: body.renewal_date || null,
      notes: body.notes || null,
      account_manager: userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ client: data }, { status: 201 });
}
