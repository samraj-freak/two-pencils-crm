import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("organisation_id", organisationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ documents: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const title = String(body.title || "").trim();
  if (!title) {
    return NextResponse.json({ error: "Document title is required." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("documents")
    .insert({
      organisation_id: organisationId,
      title,
      category: String(body.category || "other"),
      file_name: body.file_name ? String(body.file_name) : null,
      file_path: body.file_path ? String(body.file_path) : null,
      is_private: body.is_private !== false,
      metadata: typeof body.metadata === "object" && body.metadata ? body.metadata : {},
      uploaded_by: userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "document.created", "document", data.id, { title });
  return NextResponse.json({ document: data }, { status: 201 });
}
