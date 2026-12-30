import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { canSchedule, refreshNextFollowUp } from "@/lib/follow-up-state";
import { readJson } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const view = req.nextUrl.searchParams.get("view") || "all";
  const { data, error } = await supabase
    .from("follow_ups")
    .select("*, leads(id, lead_code, business_name, contact_person, whatsapp, phone, business_email, city, status, do_not_contact)")
    .eq("organisation_id", organisationId)
    .order("due_at", { ascending: true })
    .limit(300);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = data ?? [];
  const today = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata"}).format(new Date());
  const startToday = new Date(today + "T00:00:00+05:30");
  const endToday = new Date(today + "T23:59:59.999+05:30");

  const filtered = rows.filter((r) => {
    const due = new Date(r.due_at).getTime();
    if (view === "overdue") return r.status === "pending" && due < startToday.getTime();
    if (view === "today") return r.status === "pending" && due >= startToday.getTime() && due <= endToday.getTime();
    if (view === "upcoming") return r.status === "pending" && due > endToday.getTime();
    if (view === "completed") return r.status === "completed";
    if (view === "snoozed") return r.status === "snoozed";
    return true;
  });

  return NextResponse.json({ followUps: filtered, total: rows.length });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.lead_id || !body.title || !body.due_at) {
    return NextResponse.json({ error: "Lead, title, and due date are required." }, { status: 400 });
  }

  if (!await canSchedule(supabase, organisationId, String(body.lead_id))) {
    return NextResponse.json({error:"This lead is unavailable, on hold or suppressed."},{status:409});
  }
  const { data, error } = await supabase
    .from("follow_ups")
    .insert({
      organisation_id: organisationId,
      lead_id: body.lead_id,
      assigned_to: body.assigned_to || userId,
      sequence_step: Number(body.sequence_step || 1),
      channel: body.channel || "email",
      title: body.title,
      notes: body.notes || null,
      whatsapp_message: body.whatsapp_message || null,
      due_at: body.due_at,
      urgency: body.urgency || "normal",
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await refreshNextFollowUp(supabase, organisationId, data.lead_id);
  return NextResponse.json({ followUp: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.id) return NextResponse.json({ error: "Follow-up ID required." }, { status: 400 });

  if (body.snoozed_until || body.status === "pending" || body.status === "snoozed") {
    const {data: current} = await supabase.from("follow_ups").select("lead_id,status")
      .eq("organisation_id", organisationId).eq("id", body.id).single();
    if (!current || !["pending","snoozed"].includes(current.status) || !await canSchedule(supabase, organisationId, current.lead_id)) {
      return NextResponse.json({error:"Cannot resume a stopped or restricted follow-up."},{status:409});
    }
  }
  const patch: Record<string, unknown> = {};
  if (body.status) patch.status = body.status;
  if (body.status === "completed") patch.completed_at = new Date().toISOString();
  if (body.snoozed_until) {
    patch.snoozed_until = body.snoozed_until;
    patch.due_at = body.snoozed_until;
    patch.status = "snoozed";
  }
  if (body.whatsapp_message !== undefined) patch.whatsapp_message = body.whatsapp_message;
  if (body.stopped_reason) patch.stopped_reason = body.stopped_reason;

  const { data, error } = await supabase
    .from("follow_ups")
    .update(patch)
    .eq("id", body.id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await refreshNextFollowUp(supabase, organisationId, data.lead_id);
  return NextResponse.json({ followUp: data });
}
