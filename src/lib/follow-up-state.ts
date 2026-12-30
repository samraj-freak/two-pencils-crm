import type { SupabaseClient } from "@supabase/supabase-js";

export async function canSchedule(db: SupabaseClient, org: string, id: string) {
  const {data: lead, error} = await db.from("leads").select("normalised_email,do_not_contact")
    .eq("id", id).eq("organisation_id", org).is("deleted_at", null).single();
  if (error || !lead || lead.do_not_contact) return false;
  if (!lead.normalised_email) return true;
  const check = await db.from("suppression_list").select("id")
    .eq("organisation_id", org).eq("normalised_email", lead.normalised_email).maybeSingle();
  return !check.error && !check.data;
}

export async function refreshNextFollowUp(db: SupabaseClient, org: string, id: string) {
  const {data, error} = await db.from("follow_ups").select("due_at")
    .eq("organisation_id", org).eq("lead_id", id).in("status", ["pending","snoozed"])
    .order("due_at").limit(1).maybeSingle();
  if (error) throw error;
  const result = await db.from("leads").update({next_follow_up_at: data?.due_at ?? null})
    .eq("organisation_id", org).eq("id", id);
  if (result.error) throw result.error;
}
