import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data } = await supabase
    .from("audit_logs")
    .select("*")
    .eq("organisation_id", organisationId)
    .order("created_at", { ascending: false })
    .limit(150);

  return NextResponse.json({ logs: data ?? [] });
}
