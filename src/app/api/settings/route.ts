import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { pickAllowed, readJson } from "@/lib/security";

const ORG_UPDATE_FIELDS = [
  "name",
  "tagline",
  "email",
  "phone",
  "whatsapp",
  "website",
  "design_portfolio_url",
  "website_portfolio_url",
  "address",
  "city",
  "state",
  "country",
  "gstin",
  "pan",
  "bank_name",
  "bank_account_name",
  "bank_account_number",
  "bank_ifsc",
  "upi_id",
  "logo_url",
  "primary_color",
  "accent_color",
  "gst_enabled",
  "gst_rate",
] as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [orgRes, settingsRes] = await Promise.all([
    supabase.from("organisations").select("*").eq("id", organisationId).single(),
    supabase.from("settings").select("*").eq("organisation_id", organisationId).not("key","like","studio.%"),
  ]);

  return NextResponse.json({
    organisation: orgRes.data ?? null,
    settings: Object.fromEntries((settingsRes.data ?? []).map((s) => [s.key, s.value])),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const parsed = await readJson<{
    organisation?: Record<string, unknown>;
    settingKey?: string;
    settingValue?: unknown;
  }>(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;

  if (body.organisation && typeof body.organisation === "object") {
    const orgPatch = pickAllowed(body.organisation, ORG_UPDATE_FIELDS);
    if (Object.keys(orgPatch).length > 0) {
      const { error } = await supabase.from("organisations").update(orgPatch).eq("id", organisationId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  if (String(body.settingKey).startsWith("studio.")) return NextResponse.json({error:"Reserved key"},{status:403});
  if (body.settingKey && body.settingValue !== undefined) {
    const { error } = await supabase
      .from("settings")
      .upsert(
        {
          organisation_id: organisationId,
          key: body.settingKey,
          value: body.settingValue,
          updated_by: userId,
        },
        { onConflict: "organisation_id,key" }
      );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAuditEvent(auth.ctx, "settings.updated", "settings", body.settingKey || "organisation");
  return NextResponse.json({ ok: true });
}
