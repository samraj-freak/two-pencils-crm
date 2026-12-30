import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { ONBOARDING_CHECKLISTS } from "@/lib/constants";
import { pickAllowed, readJson } from "@/lib/security";

const PROJECT_UPDATE_FIELDS = [
  "name",
  "client_id",
  "service_category",
  "description",
  "stage",
  "budget",
  "start_date",
  "deadline",
  "assigned_to",
  "progress",
  "revision_count",
  "client_feedback",
  "deliverables",
  "onboarding_checklist",
  "deleted_at",
] as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data, error } = await supabase
    .from("projects")
    .select("*, clients(id, business_name, client_code)")
    .eq("organisation_id", organisationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ projects: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "designer", "developer"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.name) return NextResponse.json({ error: "Project name is required." }, { status: 400 });

  const category = String(body.service_category || "Website Development");
  const checklist = (ONBOARDING_CHECKLISTS[category] ?? []).map((title) => ({ title, done: false }));

  const { data, error } = await supabase
    .from("projects")
    .insert({
      organisation_id: organisationId,
      client_id: body.client_id || null,
      name: body.name,
      service_category: category,
      description: body.description || null,
      stage: body.stage || "onboarding",
      budget: Number(body.budget || 0),
      start_date: body.start_date || null,
      deadline: body.deadline || null,
      assigned_to: body.assigned_to || userId,
      onboarding_checklist: checklist,
      created_by: userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ project: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "designer", "developer"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const id = parsed.data.id as string | undefined;
  if (!id) return NextResponse.json({ error: "Project ID required." }, { status: 400 });
  const patch = pickAllowed(parsed.data, PROJECT_UPDATE_FIELDS);
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields provided." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("projects")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ project: data });
}
