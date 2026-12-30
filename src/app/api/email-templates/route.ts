import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { pickAllowed, readJson } from "@/lib/security";

const EMAIL_TEMPLATE_UPDATE_FIELDS = [
  "name",
  "category",
  "subject",
  "body",
  "placeholders",
  "is_active",
] as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { data, error } = await supabase
    .from("email_templates")
    .select("*")
    .eq("organisation_id", organisationId)
    .order("category")
    .order("name");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ templates: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.name || !body.subject || !body.body) {
    return NextResponse.json({ error: "Name, subject, and body are required." }, { status: 400 });
  }
  const key = body.key || String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, "_") + "_" + Date.now().toString().slice(-4);
  const placeholders = Array.from(
    new Set(
      [...`${body.subject} ${body.body}`.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1])
    )
  );
  const { data, error } = await supabase
    .from("email_templates")
    .insert({
      organisation_id: organisationId,
      key,
      name: body.name,
      category: body.category || "Outreach",
      subject: body.subject,
      body: body.body,
      placeholders,
      created_by: userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ template: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const id = parsed.data.id as string | undefined;
  if (!id) return NextResponse.json({ error: "Template ID required." }, { status: 400 });
  const patch = pickAllowed(parsed.data, EMAIL_TEMPLATE_UPDATE_FIELDS);
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields provided." }, { status: 400 });
  }
  const { data, error } = await supabase
    .from("email_templates")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ template: data });
}
