import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { exchangeGoogleCode, fetchGoogleUserEmail } from "@/lib/google";
import { encryptSecret } from "@/lib/security";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function verifyOAuthState(state: string, cookieNonce: string | undefined): { orgId: string } {
  const [payloadB64, sig] = state.split(".");
  if (!payloadB64 || !sig) {
    throw new Error("Invalid OAuth state format.");
  }
  const key = process.env.ENCRYPTION_KEY || process.env.GOOGLE_CLIENT_SECRET || "";
  if (!key) {
    throw new Error("Server OAuth signing key missing.");
  }
  const expectedSig = crypto.createHmac("sha256", key).update(payloadB64).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("OAuth state signature mismatch.");
  }

  const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
    orgId?: string;
    nonce?: string;
    exp?: number;
  };
  if (!parsed.orgId || !parsed.nonce || !parsed.exp) {
    throw new Error("Incomplete OAuth state payload.");
  }
  if (Date.now() > parsed.exp) {
    throw new Error("OAuth state expired. Please try connecting again.");
  }
  if (!cookieNonce || parsed.nonce !== cookieNonce) {
    throw new Error("OAuth nonce validation failed (CSRF protection).");
  }
  return { orgId: parsed.orgId };
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const err = req.nextUrl.searchParams.get("error");
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, "");
  const cookieNonce = req.cookies.get("tp_google_oauth_nonce")?.value;

  const redirectWithCleanup = (url: string) => {
    const res = NextResponse.redirect(url);
    res.cookies.delete({ name: "tp_google_oauth_nonce", path: "/api/integrations/google/callback" });
    return res;
  };

  if (err || !code || !state) {
    return redirectWithCleanup(
      `${baseUrl}/integrations?google=error&reason=${encodeURIComponent(err || "missing_code")}`
    );
  }

  try {
    const { orgId } = verifyOAuthState(state, cookieNonce);
    const tokens = await exchangeGoogleCode(code, req.nextUrl.origin);
    const email = await fetchGoogleUserEmail(tokens.access_token);
    const expectedSender = process.env.GMAIL_EXPECTED_SENDER || "contact@twopencils.design";
    const senderMatches = email?.toLowerCase() === expectedSender.toLowerCase();

    const admin = createAdminSupabase();
    if (!admin) {
      return redirectWithCleanup(`${baseUrl}/integrations?google=error&reason=no_service_role`);
    }

    const encrypted = tokens.refresh_token ? encryptSecret(tokens.refresh_token) : undefined;
    for (const provider of ["gmail", "google_calendar", "google_sheets"]) {
      const payload: Record<string, unknown> = {
        organisation_id: orgId,
        provider,
        display_name:
          provider === "gmail"
            ? "Gmail API"
            : provider === "google_calendar"
              ? "Google Calendar API"
              : "Google Sheets API",
        status: provider === "gmail" ? "tracking_only" : "connected",
        account_email: email,
        config: {
          expected_sender: expectedSender,
          sender_verified: senderMatches,
          scopes: tokens.scope,
        },
        last_error:
          senderMatches || provider !== "gmail"
            ? null
            : `Connected as ${email}; expected ${expectedSender}.`,
      };
      // Preserve existing stored refresh token if Google omits it on reconnect
      if (encrypted !== undefined) {
        payload.encrypted_credentials = encrypted;
      }

      const { error: upsertErr } = await admin
        .from("integrations")
        .upsert(payload, { onConflict: "organisation_id,provider" });
      if (upsertErr) throw upsertErr;
    }

    return redirectWithCleanup(
      `${baseUrl}/integrations?google=connected&email=${encodeURIComponent(email || "")}`
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "oauth_failed";
    return redirectWithCleanup(
      `${baseUrl}/integrations?google=error&reason=${encodeURIComponent(msg)}`
    );
  }
}
