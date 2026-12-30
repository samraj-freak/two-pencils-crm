import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { calculateAnalyticsRates } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [leadsRes, emailsRes, meetingsRes, quotesRes, clientsRes, projectsRes, paymentsRes] = await Promise.all([
    supabase.from("leads").select("id, city, industry, status, lead_source, is_white_label, estimated_value, lost_reason").eq("organisation_id", organisationId).is("deleted_at", null),
    supabase.from("email_messages").select("lead_id, direction, status, campaign_type").eq("organisation_id", organisationId),
    supabase.from("meetings").select("lead_id, status").eq("organisation_id", organisationId),
    supabase.from("quotations").select("status, grand_total").eq("organisation_id", organisationId).is("deleted_at", null),
    supabase.from("clients").select("id, status").eq("organisation_id", organisationId).is("deleted_at", null),
    supabase.from("projects").select("service_category, budget, stage").eq("organisation_id", organisationId).is("deleted_at", null),
    supabase.from("payments").select("amount, payment_date").eq("organisation_id", organisationId),
  ]);

  const leads = leadsRes.data ?? [];
  const emails = emailsRes.data ?? [];
  const meetings = meetingsRes.data ?? [];
  const quotes = quotesRes.data ?? [];
  const projects = projectsRes.data ?? [];
  const payments = paymentsRes.data ?? [];

  const uniqueContacted = new Set(emails.filter((e) => e.direction === "outbound" && e.lead_id).map((e) => e.lead_id)).size;
  const uniquePositive = new Set(emails.filter((e) => e.status === "positive_reply" && e.lead_id).map((e) => e.lead_id)).size;
  const uniqueMeetings = new Set(meetings.filter((m) => m.lead_id).map((m) => m.lead_id)).size;
  const wonCount = leads.filter((l) => l.status === "won").length;
  const quotesSent = quotes.filter((q) => ["sent", "viewed", "accepted", "rejected"].includes(q.status)).length;
  const quotesAccepted = quotes.filter((q) => q.status === "accepted").length;

  const rates = calculateAnalyticsRates({
    uniqueContacted,
    uniquePositiveReplies: uniquePositive,
    uniqueMeetingsBooked: uniqueMeetings,
    wonClients: wonCount,
    quotationsSent: quotesSent,
    quotationsAccepted: quotesAccepted,
  });

  const groupStats = (key: "city" | "industry") => {
    const map = new Map<string, { name: string; leads: number; won: number; value: number }>();
    for (const l of leads) {
      const k = l[key] || "Unspecified";
      const cur = map.get(k) ?? { name: k, leads: 0, won: 0, value: 0 };
      cur.leads += 1;
      if (l.status === "won") {
        cur.won += 1;
        cur.value += Number(l.estimated_value || 0);
      }
      map.set(k, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.leads - a.leads);
  };

  return NextResponse.json({
    summary: {
      totalLeads: leads.length,
      uniqueContacted,
      uniquePositive,
      uniqueMeetings,
      quotationsSent: quotesSent,
      quotationsAccepted: quotesAccepted,
      clientsAcquired: clientsRes.data?.length ?? 0,
      revenueCollected: payments.reduce((s, p) => s + Number(p.amount || 0), 0),
      whiteLabelLeads: leads.filter((l) => l.is_white_label).length,
      lostCount: leads.filter((l) => l.status === "lost").length,
    },
    rates,
    byCity: groupStats("city"),
    byIndustry: groupStats("industry"),
    byService: projects.reduce((acc: Array<{ service: string; count: number; budget: number }>, p) => {
      const name = p.service_category || "Other";
      const existing = acc.find((x) => x.service === name);
      if (existing) {
        existing.count += 1;
        existing.budget += Number(p.budget || 0);
      } else {
        acc.push({ service: name, count: 1, budget: Number(p.budget || 0) });
      }
      return acc;
    }, []),
  });
}
