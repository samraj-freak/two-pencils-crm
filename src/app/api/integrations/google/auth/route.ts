import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireAuth } from "@/lib/supabase/auth-context";
import { isGoogleOAuthConfigured } from "@/lib/supabase/env";
import { buildGoogleAuthUrl } from "@/lib/google";

export const dynamic = "force-dynamic";

function signOAuthState(payloadB64: string): string {
  const key = process.env.ENCRYPTION_KEY || process.env.GOOGLE_CLIENT_SECRET || "";
  if (!key) {
    throw new Error("ENCRYPTION_KEY or GOOGLE_CLIENT_SECRET must be set to sign OAuth state.");
  }
  return crypto.createHmac("sha256", key).update(payloadB64).digest("base64url");
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      { error: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured in .env.local." },
      { status: 503 }
    );
  }

  const nonce = crypto.randomBytes(16).toString("hex");
  const payloadB64 = Buffer.from(
    JSON.stringify({
      orgId: auth.ctx.organisationId,
      userId: auth.ctx.userId,
      nonce,
      exp: Date.now() + 10 * 60 * 1000,
    })
  ).toString("base64url");

  const sig = signOAuthState(payloadB64);
  const state = `${payloadB64}.${sig}`;
  const authUrl = buildGoogleAuthUrl(state, req.nextUrl.origin, req.nextUrl.searchParams.get("rankings")==="1");

  const res = NextResponse.json({ authUrl });
  res.cookies.set("tp_google_oauth_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/google/callback",
    maxAge: 600,
  });
  return res;
}
