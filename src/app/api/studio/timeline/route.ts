import {restriction} from "@/lib/reporting";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { suggestion } from "@/lib/studio";
import { findDuplicateMatches } from "@/lib/domain";
import { z } from "zod";
export async function GET(req: Request) {
  const auth = await requireAuth([
    "super_admin",
    "founder",
    "manager",
    "sales_executive",
  ]);
  if (!auth.ok) return auth.response;
  const { supabase: db, organisationId: org } = auth.ctx;
  const leadId = new URL(req.url).searchParams.get("id");
  if (!leadId) {
    const { data: leads, error } = await db
      .from("leads")
      .select(
        "id,business_name,lead_code,status,normalised_email,normalised_phone,normalised_domain,custom_fields,tags,do_not_contact,next_follow_up_at,lead_score",
      )
      .eq("organisation_id", org)
      .is("deleted_at", null)
      .order("lead_score", { ascending: false });
    if (error)
      return NextResponse.json(
        { error: "Lead lookup failed" },
        { status: 500 },
      );
    const { data: blocks } = await db
      .from("suppression_list")
      .select("normalised_email")
      .eq("organisation_id", org);
    const { data: mail } = await db
      .from("email_messages")
      .select("lead_id,status,reply_sentiment")
      .eq("organisation_id", org)
      .eq("direction", "inbound")
      .order("sent_at", { ascending: false });
    const result = leads.map((l, i) => {
      const blocked =
        !blocks ||
        !mail ||
        restriction(l)!=="Eligible" ||
        blocks.some((b) => b.normalised_email === l.normalised_email);
      const latest = mail?.find(
        (m) => m.lead_id === l.id && m.reply_sentiment !== "auto_reply",
      );
      return {
        ...l,
        blocked,
        action: suggestion(
          l.status,
          blocked,
          l.next_follow_up_at,
          latest?.status,
        ),
        duplicates: findDuplicateMatches(
          {
            email: l.normalised_email,
            phone: l.normalised_phone,
            website: l.normalised_domain,
          },
          leads.slice(i + 1),
        ).filter(
          (x) =>
            x.matchedBy.some((k) => k !== "domain") ||
            x.existing.business_name.toLowerCase() ===
              l.business_name.toLowerCase(),
        ),
      };
    });
    return NextResponse.json({ leads: result });
  }
  const [activities, emails, meetings, quotes, reminders] = await Promise.all([
    db
      .from("lead_activities")
      .select("activity_type,title,description,occurred_at")
      .eq("organisation_id", org)
      .eq("lead_id", leadId)
      .in("activity_type", [
        "note",
        "call",
        "whatsapp",
        "status_change",
        "merged",
        "created",
      ]),
    db
      .from("email_messages")
      .select(
        "subject,status,reply_sentiment,direction,sent_at,created_at,delivery_evidence",
      )
      .eq("organisation_id", org)
      .eq("lead_id", leadId),
    db
      .from("meetings")
      .select("title,status,start_at,outcome_notes")
      .eq("organisation_id", org)
      .eq("lead_id", leadId),
    db
      .from("quotations")
      .select("quotation_number,title,status,grand_total,created_at")
      .eq("organisation_id", org)
      .eq("lead_id", leadId)
      .is("deleted_at", null),
    db
      .from("follow_ups")
      .select("title,status,due_at")
      .eq("organisation_id", org)
      .eq("lead_id", leadId),
  ]);
  if ([activities, emails, meetings, quotes, reminders].some((x) => x.error))
    return NextResponse.json(
      { error: "Incomplete timeline. Check access." },
      { status: 400 },
    );
  const events = [
    ...activities.data!.map((x) => ({
      at: x.occurred_at,
      type: x.activity_type,
      title: x.title,
      detail: x.description,
    })),
    ...emails.data!.map((x) => ({
      at: x.sent_at || x.created_at,
      type: "Email · " + x.direction,
      title: x.subject,
      detail:
        x.delivery_evidence?.delivery_status || x.reply_sentiment || x.status,
    })),
    ...meetings.data!.map((x) => ({
      at: x.start_at,
      type: "Meeting",
      title: x.title,
      detail: x.outcome_notes || x.status,
    })),
    ...quotes.data!.map((x) => ({
      at: x.created_at,
      type: x.quotation_number,
      title: x.title,
      detail: x.status + " · ₹" + x.grand_total,
    })),
    ...reminders.data!.map((x) => ({
      at: x.due_at,
      type: "Reminder",
      title: x.title,
      detail: x.status,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return NextResponse.json({ events });
}
export async function POST(req: Request) {
  const auth = await requireAuth([
    "super_admin",
    "founder",
    "manager",
    "sales_executive",
  ]);
  if (!auth.ok) return auth.response;
  const { supabase: db, organisationId: org, userId } = auth.ctx;
  const input = z
    .object({
      id: z.string().uuid(),
      type: z.enum(["call", "whatsapp", "note"]),
      text: z.string().trim().min(1).max(2000),
    })
    .safeParse(await req.json());
  if (!input.success)
    return NextResponse.json(
      { error: "Enter a valid activity" },
      { status: 400 },
    );
  const { id, type, text } = input.data;
  const { data } = await db
    .from("leads")
    .select("id")
    .eq("organisation_id", org)
    .eq("id", id)
    .is("deleted_at", null)
    .single();
  if (!data)
    return NextResponse.json({ error: "Lead unavailable" }, { status: 404 });
  const { error } = await db
    .from("lead_activities")
    .insert({
      organisation_id: org,
      lead_id: id,
      activity_type: type,
      title:
        type === "note"
          ? "Note"
          : type === "call"
            ? "Call logged"
            : "WhatsApp logged",
      description: text,
      performed_by: userId,
    });
  return error
    ? NextResponse.json({ error: "Could not log activity" }, { status: 400 })
    : NextResponse.json({ ok: true });
}
