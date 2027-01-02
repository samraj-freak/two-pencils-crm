import {restriction} from "@/lib/reporting";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { normaliseEmail } from "@/lib/domain";
import { BUSINESS_INFO } from "@/lib/constants";
import { EXCLUDED_CAMPAIGN_TYPES, type EmailCampaignType } from "@/lib/email-classifier";

export const dynamic = "force-dynamic";

const ALLOWED_CAMPAIGN_TYPES: EmailCampaignType[] = [
  "direct_cold",
  "white_label",
  "follow_up",
  "re_engagement",
  "warm_up",
  "client_communication",
  "internal_communication",
  "transactional",
  "unclassified",
];

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const type = req.nextUrl.searchParams.get("type");
  const filter = req.nextUrl.searchParams.get("filter");

  let q = supabase
    .from("email_messages")
    .select("*, leads(id, business_name, city, industry)")
    .eq("organisation_id", organisationId)
    .order("sent_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (type && type !== "all") q = q.eq("campaign_type", type);
  if (filter === "positive") q = q.eq("status", "positive_reply");
  if (filter === "negative") q = q.eq("status", "negative_reply");
  if (filter === "bounced") q = q.eq("status", "bounced");
  if (filter === "replied") q = q.in("status", ["replied", "positive_reply", "negative_reply"]);

  const [msgRes, allMetaRes, campRes, suppRes, settingRes] = await Promise.all([
    q,
    supabase.from("email_messages").select("campaign_type, is_excluded_from_metrics").eq("organisation_id", organisationId),
    supabase.from("campaigns").select("*").eq("organisation_id", organisationId).order("created_at"),
    supabase.from("suppression_list").select("*").eq("organisation_id", organisationId).order("created_at", { ascending: false }),
    supabase.from("settings").select("value").eq("organisation_id", organisationId).eq("key", "email_sending_control").maybeSingle(),
  ]);

  const countsByType: Record<string, number> = {};
  for (const r of allMetaRes.data ?? []) {
    const k = String(r.campaign_type || "unclassified");
    countsByType[k] = (countsByType[k] ?? 0) + 1;
  }

  return NextResponse.json({
    messages: (msgRes.data ?? []).map(m => m.delivery_evidence?.delivery_status === "delayed"
      ? {...m, status:"delayed"} : m.reply_sentiment==="auto_reply"?{...m,status:"automatic"}:m),
    countsByType,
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

  if (body.action === "reclassify_type") {
    const nextType = body.campaign_type as EmailCampaignType;
    if (!body.id || !ALLOWED_CAMPAIGN_TYPES.includes(nextType)) {
      return NextResponse.json({ error: "Valid message ID and campaign_type are required." }, { status: 400 });
    }
    const isExcluded = EXCLUDED_CAMPAIGN_TYPES.has(nextType);
    const { error } = await supabase
      .from("email_messages")
      .update({
        campaign_type: nextType,
        is_excluded_from_metrics: isExcluded,
        classification_reason: "Manual classification",
      })
      .eq("organisation_id", organisationId)
      .eq("id", body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logAuditEvent(auth.ctx, "email.reclassified", "email_message", body.id, {
      campaign_type: nextType,
      is_excluded_from_metrics: isExcluded,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "link" || body.action === "classify") {
    const {data: message} = await supabase.from("email_messages").select("id,lead_id,status,direction")
      .eq("organisation_id", organisationId).eq("id", body.id).single();
    if (!message) return NextResponse.json({error:"Message unavailable."},{status:404});
    const linking = body.action === "link";
    const leadId = linking ? body.lead_id : message.lead_id;
    if (!leadId || (linking && (message.lead_id || message.status === "bounced")) ||
      (!linking && (message.direction !== "inbound" || !["replied","positive_reply","negative_reply"].includes(message.status)
        || !["replied","positive_reply","negative_reply"].includes(body.status)))) {
      return NextResponse.json({error:"Check the message and lead before saving."},{status:409});
    }
    const {data: lead} = await supabase.from("leads").select("id,is_white_label")
      .eq("organisation_id", organisationId).eq("id",leadId).is("deleted_at",null).single();
    if (!lead) return NextResponse.json({error:"Choose an active lead."},{status:400});
    const changes = linking
      ? {lead_id: lead.id, campaign_type: lead.is_white_label ? "white_label" : "direct_cold"}
      : {status:body.status, reply_sentiment:body.status === "positive_reply" ? "positive" : body.status === "negative_reply" ? "negative" : "neutral"};
    let save = supabase.from("email_messages").update(changes).eq("organisation_id",organisationId)
      .eq("id",message.id).eq("status",message.status);
    save = linking ? save.is("lead_id",null) : save.eq("lead_id",lead.id);
    const {error} = await save.select("id").single();
    if (error) return NextResponse.json({error:"Could not apply change. Refresh and retry."},{status:409});
    await logAuditEvent(auth.ctx, linking ? "email.linked" : "email.classified", "email_message", message.id, changes);
    return NextResponse.json({ok:true});
  }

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
  const peer = body.direction === "inbound" ? normaliseEmail(body.from_email) : normTo;
  const {data: contacts, error: lookupError} = await supabase.from("leads").select("id,status,tags,custom_fields,do_not_contact")
    .eq("organisation_id", organisationId).eq("normalised_email", peer || "").is("deleted_at",null).limit(2);
  if (lookupError || (body.direction !== "inbound" && contacts?.some(l => restriction(l)!=="Eligible"))) {
    return NextResponse.json({error:"Recipient on hold or unavailable."},{status:409});
  }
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
      lead_id: contacts?.length === 1 ? contacts[0].id : null,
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
