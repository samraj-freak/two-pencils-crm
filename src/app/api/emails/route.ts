import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { normaliseEmail } from "@/lib/domain";
import { BUSINESS_INFO } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const type = req.nextUrl.searchParams.get("type");

  let q = supabase
    .from("email_messages")
    .select("*, leads(id, business_name, city, industry)")
    .eq("organisation_id", organisationId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (type) q = q.eq("campaign_type", type);

  const [msgRes, campRes, suppRes, settingRes] = await Promise.all([
    q,
    supabase.from("campaigns").select("*").eq("organisation_id", organisationId).order("created_at"),
    supabase.from("suppression_list").select("*").eq("organisation_id", organisationId).order("created_at", { ascending: false }),
    supabase.from("settings").select("value").eq("organisation_id", organisationId).eq("key", "email_sending_control").maybeSingle(),
  ]);

  return NextResponse.json({
    messages: msgRes.data ?? [],
    campaigns: campRes.data ?? [],
    suppressionList: suppRes.data ?? [],
    sendingControl: settingRes.data?.value ?? {
      tracking_only_mode: true,
      crm_sending_enabled: false,
      external_automation_confirmed_off: false,
      kill_switch: false,
      daily_limit_direct: 20,
      daily_limit_white_label: 5,
      min_interval_minutes: 5,
      intended_sender: BUSINESS_INFO.email,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const body = await req.json();

  // Add to suppression list
  if (body.action === "suppress") {
    const norm = normaliseEmail(body.email);
    if (!norm) return NextResponse.json({ error: "Valid email required." }, { status: 400 });
    const { data, error } = await supabase
      .from("suppression_list")
      .upsert(
        {
          organisation_id: organisationId,
          email: body.email,
          normalised_email: norm,
          domain: norm.split("@")[1] || null,
          reason: body.reason || "manual",
          source: "manual",
          notes: body.notes || null,
          created_by: userId,
        },
        { onConflict: "organisation_id,normalised_email" }
      )
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ suppressed: data }, { status: 201 });
  }

  // Log / track outreach email (honors tracking-only mode & never auto-sends externally!)
  if (!body.to_email || !body.subject) {
    return NextResponse.json({ error: "Recipient email and subject are required." }, { status: 400 });
  }
  const normTo = normaliseEmail(body.to_email);
  if (normTo) {
    const { data: suppressed } = await supabase
      .from("suppression_list")
      .select("id, reason")
      .eq("organisation_id", organisationId)
      .eq("normalised_email", normTo)
      .maybeSingle();
    if (suppressed) {
      return NextResponse.json(
        { error: `Recipient is on suppression list (${suppressed.reason}). Blocked to prevent unwanted email.` },
        { status: 409 }
      );
    }
  }

  // Safety check: block direct send unless explicitly enabled & kill switch off
  if (body.action === "send") {
    const { data: ctrl } = await supabase
      .from("settings")
      .select("value")
      .eq("organisation_id", organisationId)
      .eq("key", "email_sending_control")
      .maybeSingle();
    const c = (ctrl?.value ?? {}) as Record<string, unknown>;
    if (c.tracking_only_mode !== false || !c.crm_sending_enabled || !c.external_automation_confirmed_off || c.kill_switch) {
      return NextResponse.json(
        {
          error:
            "CRM is in tracking-only safety mode. External ChatGPT sending automation must be confirmed off and CRM sending explicitly enabled by an admin in Settings before sending.",
        },
        { status: 403 }
      );
    }
  }

  const { data, error } = await supabase
    .from("email_messages")
    .insert({
      organisation_id: organisationId,
      lead_id: body.lead_id || null,
      direction: body.direction || "outbound",
      campaign_type: body.campaign_type || "direct_cold",
      status: body.status || "draft",
      verification_source: "manual",
      idempotency_key: body.idempotency_key || `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      from_email: body.from_email || BUSINESS_INFO.email,
      to_email: body.to_email,
      subject: body.subject,
      body_text: body.body_text || null,
      sent_at: body.status === "sent" ? new Date().toISOString() : null,
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "email.logged", "email_message", data.id, { to: data.to_email, status: data.status });
  return NextResponse.json({ message: data }, { status: 201 });
}
