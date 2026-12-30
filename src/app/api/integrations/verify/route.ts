import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { verifyAIProviderConnection } from "@/lib/ai";
import { verifyWhatsAppConnection } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  let body: { provider?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (body.provider === "ai_provider") {
    const check = await verifyAIProviderConnection();
    await supabase
      .from("integrations")
      .upsert(
        {
          organisation_id: organisationId,
          provider: "ai_provider",
          display_name: "AI Provider (Jarvis)",
          status: check.ok ? "connected" : "disconnected",
          config: { provider: check.provider, model: check.model || null },
          last_synced_at: check.ok ? new Date().toISOString() : null,
          last_error: check.ok ? null : check.message,
          updated_by: userId,
        },
        { onConflict: "organisation_id,provider" }
      );
    return NextResponse.json(check, { status: check.ok ? 200 : 400 });
  }

  if (body.provider === "whatsapp_business") {
    const check = await verifyWhatsAppConnection();
    await supabase
      .from("integrations")
      .upsert(
        {
          organisation_id: organisationId,
          provider: "whatsapp_business",
          display_name: "WhatsApp Business API",
          status: check.ok ? "connected" : "disconnected",
          account_email: check.displayPhone || null,
          config: {
            fallback: "click_to_chat",
            number: process.env.WHATSAPP_BUSINESS_NUMBER || "919962276768",
            verified_name: check.verifiedName || null,
          },
          last_synced_at: check.ok ? new Date().toISOString() : null,
          last_error: check.ok ? null : check.message,
          updated_by: userId,
        },
        { onConflict: "organisation_id,provider" }
      );
    return NextResponse.json(check, { status: check.ok ? 200 : 400 });
  }

  return NextResponse.json({ error: "Unsupported provider." }, { status: 400 });
}
