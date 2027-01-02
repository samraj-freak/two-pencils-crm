import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { pickAllowed, readJson } from "@/lib/security";

const SERVICE_UPDATE_FIELDS = [
  "code",
  "category",
  "name",
  "description",
  "billing_type",
  "unit_label",
  "default_price",
  "deliverables",
  "is_bundle",
  "is_internal_only",
  "is_active",
  "sort_order",
] as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("organisation_id", organisationId)
    .order("sort_order", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ services: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;

  if (!body.name || !body.category) {
    return NextResponse.json({ error: "Name and category are required." }, { status: 400 });
  }
  const code = body.code || `SRV-${Date.now().toString().slice(-5)}`;
  const { data, error } = await supabase
    .from("services")
    .insert({
      organisation_id: organisationId,
      code,
      category: body.category,
      name: body.name,
      description: body.description || null,
      billing_type: body.billing_type || "one_time",
      unit_label: body.unit_label || "project",
      default_price: Number(body.default_price || 0),
      deliverables: Array.isArray(body.deliverables) ? body.deliverables : [],
      is_bundle: Boolean(body.is_bundle),
      is_internal_only: body.is_internal_only !== false,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "service.created", "service", data.id, { name: data.name });
  return NextResponse.json({ service: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const id = parsed.data.id as string | undefined;
  if (!id) return NextResponse.json({ error: "Service ID required." }, { status: 400 });
  const patch = pickAllowed(parsed.data, SERVICE_UPDATE_FIELDS);
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields provided." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("services")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "service.updated", "service", id, patch);
  return NextResponse.json({ service: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Service ID required." }, { status: 400 });

  const { error } = await supabase
    .from("services")
    .delete()
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "service.deleted", "service", id);
  return NextResponse.json({ ok: true });
}
