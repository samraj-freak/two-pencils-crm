import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { pickAllowed, readJson } from "@/lib/security";

const MEETING_UPDATE_FIELDS = [
  "lead_id",
  "client_id",
  "title",
  "description",
  "attendee_name",
  "attendee_email",
  "meeting_link",
  "location",
  "start_at",
  "end_at",
  "status",
  "outcome_notes",
  "assigned_to",
] as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const { data, error } = await supabase
    .from("meetings")
    .select("*, leads(id, business_name, city)")
    .eq("organisation_id", organisationId)
    .order("start_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ meetings: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.title || !body.start_at || !body.end_at) {
    return NextResponse.json({ error: "Title, start time, and end time are required." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("meetings")
    .insert({
      organisation_id: organisationId,
      lead_id: body.lead_id || null,
      client_id: body.client_id || null,
      title: body.title,
      description: body.description || null,
      attendee_name: body.attendee_name || null,
      attendee_email: body.attendee_email || null,
      meeting_link: body.meeting_link || null,
      location: body.location || null,
      start_at: body.start_at,
      end_at: body.end_at,
      assigned_to: body.assigned_to || userId,
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (body.lead_id) {
    await supabase.from("leads").update({ status: "meeting_scheduled" }).eq("id", body.lead_id);
    await supabase.from("lead_activities").insert({
      organisation_id: organisationId,
      lead_id: body.lead_id,
      activity_type: "meeting_booked",
      title: `Meeting booked: ${body.title}`,
      source_badge: "manual",
      performed_by: userId,
    });
  }

  return NextResponse.json({ meeting: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const id = parsed.data.id as string | undefined;
  if (!id) return NextResponse.json({ error: "Meeting ID required." }, { status: 400 });
  const patch = pickAllowed(parsed.data, MEETING_UPDATE_FIELDS);
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields provided." }, { status: 400 });
  }
  const { data, error } = await supabase
    .from("meetings")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ meeting: data });
}
