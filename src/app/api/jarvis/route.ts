import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { isAIProviderConfigured } from "@/lib/supabase/env";
import { callJarvisAI } from "@/lib/ai";
import { formatINR, toISTDateKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId, roleKey } = auth.ctx;

  let body: { prompt?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const prompt = String(body.prompt || "").trim();
  const q = prompt.toLowerCase();
  if (!q) return NextResponse.json({ error: "Enter a question for Jarvis." }, { status: 400 });

  const todayIST = toISTDateKey(new Date());
  const canViewFinance = ["super_admin", "founder", "manager", "accountant"].includes(roleKey);

  const [leadsRes, emailsRes, followUpsRes, quotesRes, invoicesRes, paymentsRes] = await Promise.all([
    supabase.from("leads").select("id, business_name, city, industry, status, lead_score, estimated_value").eq("organisation_id", organisationId).is("deleted_at", null),
    supabase.from("email_messages").select("direction, status, to_email, from_email, subject, sent_at, created_at").eq("organisation_id", organisationId),
    supabase.from("follow_ups").select("id, title, due_at, status, leads(business_name)").eq("organisation_id", organisationId).eq("status", "pending"),
    canViewFinance ? supabase.from("quotations").select("quotation_number, recipient_company, recipient_name, grand_total, status").eq("organisation_id", organisationId).is("deleted_at", null) : Promise.resolve({ data: [] }),
    canViewFinance ? supabase.from("invoices").select("invoice_number, recipient_company, recipient_name, balance_due, status").eq("organisation_id", organisationId).is("deleted_at", null) : Promise.resolve({ data: [] }),
    canViewFinance ? supabase.from("payments").select("amount, payment_date").eq("organisation_id", organisationId) : Promise.resolve({ data: [] }),
  ]);

  const leads = leadsRes.data ?? [];
  const emails = emailsRes.data ?? [];
  const followUps = followUpsRes.data ?? [];
  const quotes = (quotesRes.data ?? []) as Array<{ quotation_number: string; recipient_company: string | null; recipient_name: string; grand_total: number; status: string }>;
  const invoices = (invoicesRes.data ?? []) as Array<{ invoice_number: string; recipient_company: string | null; recipient_name: string; balance_due: number; status: string }>;
  const payments = (paymentsRes.data ?? []) as Array<{ amount: number; payment_date: string }>;

  const emailsToday = emails.filter((e) => e.direction === "outbound" && ["sent", "replied", "positive_reply", "negative_reply"].includes(e.status) && toISTDateKey(e.sent_at || e.created_at) === todayIST).length;
  const positiveReplies = emails.filter((e) => e.status === "positive_reply");
  const pendingQuotes = quotes.filter((x) => ["draft", "sent", "viewed"].includes(x.status));
  const unpaidInvoices = invoices.filter((i) => !["paid", "cancelled", "draft"].includes(i.status) && Number(i.balance_due) > 0);
  const pipelineVal = leads.filter((l) => !["won", "lost"].includes(l.status)).reduce((s, l) => s + Number(l.estimated_value || 0), 0);
  const collectedMonth = payments.filter((p) => String(p.payment_date).startsWith(todayIST.slice(0, 7))).reduce((s, p) => s + Number(p.amount || 0), 0);

  let reply = "";
  let mode: "rule_based" | "ai_api" = "rule_based";

  // Try optional configured AI provider first (grounded strictly in authorised snapshot)
  if (isAIProviderConfigured()) {
    const aiRes = await callJarvisAI({
      userPrompt: prompt,
      userRole: roleKey,
      crmSnapshot: {
        todayIST,
        totalLeads: leads.length,
        emailsToday,
        positiveRepliesCount: positiveReplies.length,
        pendingFollowUpsCount: followUps.length,
        leadsSample: leads.slice(0, 25),
        positiveRepliesSample: positiveReplies.slice(0, 10),
        pendingFollowUpsSample: followUps.slice(0, 15),
        ...(canViewFinance
          ? {
              pendingQuotations: pendingQuotes.slice(0, 15),
              unpaidInvoices: unpaidInvoices.slice(0, 15),
              activePipelineValueINR: pipelineVal,
              collectedThisMonthINR: collectedMonth,
            }
          : { financeAccess: "restricted_for_role" }),
      },
    });
    if (aiRes.ok) {
      reply = aiRes.reply;
      mode = "ai_api";
    }
  }

  // Fallback to free deterministic rule-based reporting mode
  if (!reply) {
    if (q.includes("email") && q.includes("today")) {
      reply = `Today (${todayIST}), the CRM has logged **${emailsToday}** sent outbound email(s) (target: 20 direct + 5 white-label = 25/day).`;
    } else if (q.includes("positive") || q.includes("replied")) {
      reply = positiveReplies.length === 0
        ? "No positive replies are currently recorded in the CRM."
        : `**${positiveReplies.length} positive reply(ies)** found:\n` + positiveReplies.slice(0, 8).map((r) => `• ${r.from_email} — "${r.subject}"`).join("\n");
    } else if (q.includes("follow")) {
      const overdue = followUps.filter((f) => new Date(f.due_at).getTime() < Date.now());
      reply = followUps.length === 0
        ? "You have no pending follow-ups right now."
        : `You have **${followUps.length} pending follow-up(s)** (**${overdue.length} overdue**):\n` +
          followUps.slice(0, 8).map((f) => {
            const lRel = f.leads as { business_name?: string } | { business_name?: string }[] | null;
            const bName = (Array.isArray(lRel) ? lRel[0]?.business_name : lRel?.business_name) ?? "Lead";
            return `• ${bName}: ${f.title}`;
          }).join("\n");
    } else if (q.includes("city")) {
      const m = new Map<string, { total: number; won: number }>();
      for (const l of leads) {
        const c = l.city || "Unspecified";
        const cur = m.get(c) ?? { total: 0, won: 0 };
        cur.total += 1;
        if (l.status === "won") cur.won += 1;
        m.set(c, cur);
      }
      const rows = Array.from(m.entries()).sort((a, b) => b[1].won - a[1].won || b[1].total - a[1].total);
      reply = rows.length === 0
        ? "Insufficient data — add leads with city details to compare conversion."
        : "City performance (verified CRM records):\n" +
          rows.slice(0, 6).map(([c, v]) => `• ${c}: ${v.won} won / ${v.total} leads (${v.total > 0 ? ((v.won / v.total) * 100).toFixed(1) : "0"}%)`).join("\n");
    } else if (q.includes("industry")) {
      const m = new Map<string, { total: number; value: number }>();
      for (const l of leads) {
        const ind = l.industry || "Unspecified";
        const cur = m.get(ind) ?? { total: 0, value: 0 };
        cur.total += 1;
        if (l.status === "won") cur.value += Number(l.estimated_value || 0);
        m.set(ind, cur);
      }
      const rows = Array.from(m.entries()).sort((a, b) => b[1].value - a[1].value || b[1].total - a[1].total);
      reply = rows.length === 0
        ? "Insufficient data — add leads and won deals to compare industries."
        : "Industry breakdown:\n" +
          rows.slice(0, 6).map(([k, v]) => `• ${k}: ${formatINR(v.value)} won value across ${v.total} lead(s)`).join("\n");
    } else if (q.includes("revenue") || q.includes("quotation") || q.includes("outstanding") || q.includes("invoice")) {
      if (!canViewFinance) {
        reply = "Financial data is restricted to Super Admin, Founder, Manager, and Accountant roles.";
      } else if (q.includes("quotation")) {
        reply = pendingQuotes.length === 0
          ? "No pending quotations right now."
          : `**${pendingQuotes.length} pending quotation(s):**\n` + pendingQuotes.slice(0, 8).map((x) => `• ${x.quotation_number} — ${x.recipient_company || x.recipient_name}: ${formatINR(x.grand_total)} (${x.status})`).join("\n");
      } else if (q.includes("outstanding") || q.includes("invoice")) {
        const totalDue = unpaidInvoices.reduce((s, i) => s + Number(i.balance_due || 0), 0);
        reply = unpaidInvoices.length === 0
          ? "No unpaid invoices found."
          : `**${unpaidInvoices.length} unpaid invoice(s)** totalling **${formatINR(totalDue)}**:\n` + unpaidInvoices.slice(0, 8).map((i) => `• ${i.invoice_number} — ${i.recipient_company || i.recipient_name}: ${formatINR(i.balance_due)} due`).join("\n");
      } else {
        reply = `**Collected revenue this month:** ${formatINR(collectedMonth)}\n**Active pipeline value (projected):** ${formatINR(pipelineVal)}\n**Outstanding invoice balance:** ${formatINR(unpaidInvoices.reduce((s, i) => s + Number(i.balance_due || 0), 0))}\n*(Collected revenue and projected pipeline are kept strictly separate.)*`;
      }
    } else {
      reply =
        `**Two Pencils OS — Daily Briefing (${todayIST})**\n` +
        `• Total active leads: **${leads.length}**\n` +
        `• Outbound emails logged today: **${emailsToday}** (daily target: 25)\n` +
        `• Positive replies recorded: **${positiveReplies.length}**\n` +
        `• Pending follow-ups: **${followUps.length}**\n` +
        (canViewFinance
          ? `• Pending quotations: **${pendingQuotes.length}**\n• Unpaid invoices: **${unpaidInvoices.length}**\n• Active pipeline value: **${formatINR(pipelineVal)}**\n• Collected this month: **${formatINR(collectedMonth)}**`
          : "") +
        `\n\nMode: Free rule-based reporting (no paid AI API call used).`;
    }
  }

  await supabase.from("jarvis_messages").insert([
    { organisation_id: organisationId, user_id: userId, role: "user", content: prompt, mode },
    { organisation_id: organisationId, user_id: userId, role: "assistant", content: reply, mode },
  ]);

  return NextResponse.json({ reply, mode });
}
