import { NextResponse } from "next/server";
import {
  isAIProviderConfigured,
  isGoogleOAuthConfigured,
  isSupabaseConfigured,
  isWebhookConfigured,
  isWhatsAppConfigured,
} from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseConfigured = isSupabaseConfigured();
  let supabaseConnected = false;
  let supabaseMessage = "Not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.";

  if (supabaseConfigured) {
    try {
      const sb = await createServerSupabase();
      if (sb) {
        const { error } = await sb.from("roles").select("key").limit(1);
        if (!error) {
          supabaseConnected = true;
          supabaseMessage = "Connected to Supabase PostgreSQL.";
        } else {
          supabaseMessage = `Env vars set, query check returned: ${error.message}`;
        }
      }
    } catch (err) {
      supabaseMessage = `Connection error: ${err instanceof Error ? err.message : "Unknown error"}`;
    }
  }

  return NextResponse.json({
    revision: process.env.VERCEL_GIT_COMMIT_SHA || null,
    status: supabaseConnected ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    services: {
      supabase: {
        configured: supabaseConfigured,
        connected: supabaseConnected,
        message: supabaseMessage,
      },
      googleOAuth: {
        configured: isGoogleOAuthConfigured(),
        message: isGoogleOAuthConfigured()
          ? "Google OAuth client credentials configured."
          : "Disconnected. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET for Gmail/Calendar/Sheets.",
      },
      webhooks: {
        configured: isWebhookConfigured(),
        message: isWebhookConfigured()
          ? "Webhook authentication secret configured."
          : "Disconnected. Set WEBHOOK_SECRET to accept authenticated n8n/external webhooks.",
      },
      aiProvider: {
        configured: isAIProviderConfigured(),
        provider: process.env.AI_PROVIDER || "none",
        message: isAIProviderConfigured()
          ? `Connected to ${process.env.AI_PROVIDER} API.`
          : "Running Jarvis in free rule-based CRM reporting mode (no paid AI API required).",
      },
      whatsappBusiness: {
        configured: isWhatsAppConfigured(),
        message: isWhatsAppConfigured()
          ? "WhatsApp Business Cloud API credentials configured."
          : "Disconnected (free click-to-chat wa.me/919486465877 is active).",
      },
    },
  });
}
