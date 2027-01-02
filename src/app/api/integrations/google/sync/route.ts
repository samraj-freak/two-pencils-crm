import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { syncPage } from "@/lib/sync-page";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  return syncPage(req, supabase, organisationId, userId);
}
