import {pages} from "@/lib/reporting";
import {toISTDateKey} from "@/lib/utils";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, logAuditEvent } from "@/lib/supabase/auth-context";
import { normalisePhone } from "@/lib/domain";
import { pickAllowed, readJson } from "@/lib/security";

export const dynamic = "force-dynamic";

const COLD_DM_UPDATE_FIELDS = [
  "channel",
  "lead_name",
  "business_name",
  "phone",
  "instagram_handle",
  "industry",
  "city",
  "status",
  "message_text",
  "notes",
] as const;

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const channel = req.nextUrl.searchParams.get("channel") || "all";
  const status = req.nextUrl.searchParams.get("status") || "all";
  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();

  const [dmsRes, leadsRes] = await Promise.all([
    pages((from,to)=>supabase
      .from("cold_dms")
      .select("*, leads(id, lead_code, business_name, contact_person, phone, whatsapp, instagram, industry, city, status)")
      .eq("organisation_id", organisationId)
      .order("created_at", { ascending: false })
      .order("id").range(from,to)),
    pages((from,to)=>supabase
      .from("leads")
      .select("id, lead_code, business_name, contact_person, phone, whatsapp, instagram, industry, city, status")
      .eq("organisation_id", organisationId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .order("id").range(from,to)),
  ]);



  const allDms = dmsRes.data ?? [];
  const filtered = allDms.filter((dm) => {
    if (channel !== "all" && dm.channel !== channel) return false;
    if (status !== "all" && dm.status !== status) return false;
    if (q) {
      const hay = `${dm.lead_name || ""} ${dm.business_name || ""} ${dm.phone || ""} ${dm.instagram_handle || ""} ${dm.industry || ""} ${dm.city || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const todayPrefix = toISTDateKey(new Date());
  const sent = allDms.filter(d=>d.status!=="draft" && d.sent_at);
  const summary = {
    total: sent.length,
    today: sent.filter((d) => toISTDateKey(new Date(d.sent_at))===todayPrefix).length,
    instagram: sent.filter((d) => d.channel === "instagram").length,
    whatsapp: sent.filter((d) => d.channel === "whatsapp").length,
    positive: sent.filter((d) => ["positive_reply", "interested", "meeting_booked", "converted"].includes(d.status)).length,
  };

  return NextResponse.json({
    dms: filtered,
    summary,
    leads: leadsRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const parsed = await readJson<{
    lead_id?: string | null;
    channel?: string;
    lead_name?: string;
    business_name?: string;
    phone?: string;
    instagram_handle?: string;
    industry?: string;
    city?: string;
    status?: string;
    message_text?: string;
    notes?: string;
    source?: string;
    sync_to_leads?: boolean;
  }>(req);

  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const body = parsed.data;
  const channel = body.channel === "instagram" ? "instagram" : "whatsapp";
  const leadName = String(body.lead_name || body.business_name || "").trim();
  if (!leadName) {
    return NextResponse.json({ error: "Lead name is required." }, { status: 400 });
  }

  let linkedLeadId = body.lead_id || null;
  const normPhone = normalisePhone(body.phone);

  // Automatically link to existing lead by phone if not explicitly selected
  if (!linkedLeadId && normPhone) {
    const { data: match } = await supabase
      .from("leads")
      .select("id")
      .eq("organisation_id", organisationId)
      .eq("normalised_phone", normPhone)
      .is("deleted_at", null)
      .maybeSingle();
    if (match?.id) linkedLeadId = match.id;
  }

  // Optionally auto-create a lead in CRM when logging a new DM
  if (!linkedLeadId && body.sync_to_leads) {
    const { data: leadCode } = await supabase.rpc("next_document_number", {
      p_org_id: organisationId,
      p_doc_type: "lead",
      p_prefix: "TP-LD",
    });
    const { data: newLead } = await supabase
      .from("leads")
      .insert({
        organisation_id: organisationId,
        lead_code: leadCode || `TP-LD-${Date.now()}`,
        business_name: (body.business_name || leadName).trim(),
        contact_person: leadName,
        phone: body.phone || null,
        whatsapp: channel === "whatsapp" ? body.phone || null : null,
        normalised_phone: normPhone,
        instagram: body.instagram_handle || null,
        industry: body.industry || null,
        city: body.city || null,
        lead_source: channel === "instagram" ? "Instagram Cold DM" : "WhatsApp Cold DM",
        status: body.status === "interested" || body.status === "positive_reply" ? "interested" : "contacted",
        assigned_to: userId,
        created_by: userId,
      })
      .select("id")
      .single();
    if (newLead?.id) linkedLeadId = newLead.id;
  }

  const status = String(body.status || "sent");
  const isReplied = ["replied", "positive_reply", "negative_reply", "interested", "meeting_booked", "converted"].includes(status);

  const { data, error } = await supabase
    .from("cold_dms")
    .insert({
      organisation_id: organisationId,
      lead_id: linkedLeadId,
      channel,
      lead_name: leadName,
      business_name: body.business_name?.trim() || null,
      phone: body.phone?.trim() || null,
      instagram_handle: body.instagram_handle?.trim() || null,
      industry: body.industry?.trim() || null,
      city: body.city?.trim() || null,
      status,
      message_text: body.message_text || null,
      notes: body.notes || null,
      source: body.source === "lead_autofill" ? "lead_autofill" : "manual",
      sent_at: status === "draft" ? null : new Date().toISOString(),
      replied_at: isReplied ? new Date().toISOString() : null,
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (linkedLeadId) {
    await supabase.from("lead_activities").insert({
      organisation_id: organisationId,
      lead_id: linkedLeadId,
      activity_type: "dm_sent",
      title: `${channel === "instagram" ? "Instagram" : "WhatsApp"} Cold DM (${status.replaceAll("_", " ")})`,
      description: body.message_text || undefined,
      source_badge: "manual",
      performed_by: userId,
    });
  }

  await logAuditEvent(auth.ctx, "cold_dm.created", "cold_dm", data.id, { channel, status });
  return NextResponse.json({ dm: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const id = parsed.data.id as string | undefined;
  if (!id) return NextResponse.json({ error: "DM ID is required." }, { status: 400 });

  const patch = pickAllowed(parsed.data, COLD_DM_UPDATE_FIELDS);
  if (typeof patch.status === "string" && ["replied", "positive_reply", "interested", "meeting_booked", "converted"].includes(patch.status)) {
    patch.replied_at = new Date().toISOString();
  }
  patch.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("cold_dms")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ dm: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "DM ID is required." }, { status: 400 });

  const { error } = await supabase
    .from("cold_dms")
    .delete()
    .eq("id", id)
    .eq("organisation_id", organisationId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAuditEvent(auth.ctx, "cold_dm.deleted", "cold_dm", id);
  return NextResponse.json({ ok: true });
}
