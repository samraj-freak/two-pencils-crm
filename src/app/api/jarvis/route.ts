import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { isAIProviderConfigured } from "@/lib/supabase/env";
import { callJarvisAI } from "@/lib/ai";
import { BUSINESS_INFO } from "@/lib/constants";
import { formatINR, toISTDateKey } from "@/lib/utils";
import { readJson } from "@/lib/security";

export const dynamic = "force-dynamic";

interface SuggestedDraft {
  lead_id?: string | null;
  business_name?: string;
  to_email?: string;
  subject: string;
  body: string;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId, roleKey } = auth.ctx;

  const parsed = await readJson<{ prompt?: string }>(req);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const prompt = String(parsed.data.prompt || "").trim();
  const q = prompt.toLowerCase();
  if (!q) return NextResponse.json({ error: "Enter a question for Jarvis." }, { status: 400 });

  const todayIST = toISTDateKey(new Date());
  const canViewFinance = ["super_admin", "founder", "manager", "accountant"].includes(roleKey);

  const [
    leadsRes,
    emailsRes,
    followUpsRes,
    dmsRes,
    auditsRes,
    servicesRes,
    automationsRes,
    quotesRes,
    invoicesRes,
    paymentsRes,
  ] = await Promise.all([
    supabase
      .from("leads")
      .select("id, business_name, contact_person, business_email, city, industry, status, priority, lead_score, estimated_value, service_requirement, lost_reason, competitor_info, created_at")
      .eq("organisation_id", organisationId)
      .is("deleted_at", null),
    supabase
      .from("email_messages")
      .select("lead_id, direction, status, to_email, from_email, subject, body_text, reply_sentiment, sent_at, created_at")
      .eq("organisation_id", organisationId),
    supabase
      .from("follow_ups")
      .select("id, lead_id, title, due_at, status, leads(business_name)")
      .eq("organisation_id", organisationId)
      .eq("status", "pending"),
    supabase
      .from("cold_dms")
      .select("id, channel, lead_name, status, sent_at, created_at")
      .eq("organisation_id", organisationId),
    supabase
      .from("website_audits")
      .select("id, url, overall_score, issues, recommended_services, lead_id, audited_at")
      .eq("organisation_id", organisationId)
      .order("audited_at", { ascending: false })
      .limit(20),
    supabase
      .from("services")
      .select("name, category, default_price, unit_label")
      .eq("organisation_id", organisationId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("automation_runs")
      .select("automation_name, status, error_message, started_at")
      .eq("organisation_id", organisationId)
      .order("started_at", { ascending: false })
      .limit(20),
    canViewFinance
      ? supabase.from("quotations").select("quotation_number, recipient_company, recipient_name, grand_total, status").eq("organisation_id", organisationId).is("deleted_at", null)
      : Promise.resolve({ data: [] }),
    canViewFinance
      ? supabase.from("invoices").select("invoice_number, recipient_company, recipient_name, balance_due, status").eq("organisation_id", organisationId).is("deleted_at", null)
      : Promise.resolve({ data: [] }),
    canViewFinance
      ? supabase.from("payments").select("amount, payment_date").eq("organisation_id", organisationId)
      : Promise.resolve({ data: [] }),
  ]);

  const leads = leadsRes.data ?? [];
  const emails = emailsRes.data ?? [];
  const followUps = followUpsRes.data ?? [];
  const dms = dmsRes.data ?? [];
  const audits = auditsRes.data ?? [];
  const services = servicesRes.data ?? [];
  const automations = automationsRes.data ?? [];
  const quotes = (quotesRes.data ?? []) as Array<{ quotation_number: string; recipient_company: string | null; recipient_name: string; grand_total: number; status: string }>;
  const invoices = (invoicesRes.data ?? []) as Array<{ invoice_number: string; recipient_company: string | null; recipient_name: string; balance_due: number; status: string }>;
  const payments = (paymentsRes.data ?? []) as Array<{ amount: number; payment_date: string }>;

  const emailsToday = emails.filter((e) => e.direction === "outbound" && ["sent", "replied", "positive_reply", "negative_reply"].includes(e.status) && toISTDateKey(e.sent_at || e.created_at) === todayIST).length;
  const dmsToday = dms.filter((d) => d.status !== "draft" && toISTDateKey(d.sent_at || d.created_at) === todayIST).length;
  const positiveReplies = emails.filter((e) => e.status === "positive_reply");
  const pendingQuotes = quotes.filter((x) => ["draft", "sent", "viewed"].includes(x.status));
  const unpaidInvoices = invoices.filter((i) => !["paid", "cancelled", "draft"].includes(i.status) && Number(i.balance_due) > 0);
  const activeLeads = leads.filter((l) => !["won", "lost"].includes(l.status));
  const pipelineVal = activeLeads.reduce((s, l) => s + Number(l.estimated_value || 0), 0);
  const weightedPipeline = activeLeads.reduce((s, l) => {
    const val = Number(l.estimated_value || 0);
    const w =
      l.status === "negotiation" || l.status === "proposal_sent"
        ? 0.6
        : l.status === "interested" || l.status === "meeting_scheduled"
        ? 0.35
        : 0.15;
    return s + val * w;
  }, 0);
  const collectedMonth = payments.filter((p) => String(p.payment_date).startsWith(todayIST.slice(0, 7))).reduce((s, p) => s + Number(p.amount || 0), 0);
  const failedAutomations = automations.filter((a) => a.status === "failed");

  let reply = "";
  let mode: "rule_based" | "ai_api" = "rule_based";
  let suggestedDraft: SuggestedDraft | null = null;

  if (isAIProviderConfigured()) {
    const aiRes = await callJarvisAI({
      userPrompt: prompt,
      userRole: roleKey,
      crmSnapshot: {
        todayIST,
        totalLeads: leads.length,
        emailsToday,
        dmsToday,
        positiveRepliesCount: positiveReplies.length,
        pendingFollowUpsCount: followUps.length,
        failedAutomationsCount: failedAutomations.length,
        leadsSample: leads.slice(0, 25),
        positiveRepliesSample: positiveReplies.slice(0, 10),
        pendingFollowUpsSample: followUps.slice(0, 15),
        recentAudits: audits.slice(0, 8),
        ...(canViewFinance
          ? {
              pendingQuotations: pendingQuotes.slice(0, 15),
              unpaidInvoices: unpaidInvoices.slice(0, 15),
              activePipelineValueINR: pipelineVal,
              weightedForecastINR: Math.round(weightedPipeline),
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

  if (!reply) {
    if (q.includes("suggest") && q.includes("repl") || q.includes("draft reply") || q.includes("approval")) {
      const targetReply = positiveReplies[0];
      const targetLead =
        (targetReply?.lead_id ? leads.find((l) => l.id === targetReply.lead_id) : null) ||
        activeLeads.sort((a, b) => Number(b.lead_score || 0) - Number(a.lead_score || 0))[0];

      if (!targetLead) {
        reply = "No active leads or replies found to draft a reply for.";
      } else {
        const contact = targetLead.contact_person || `${targetLead.business_name} team`;
        const service = targetLead.service_requirement || "branding and website upgrade";
        const subj = targetReply?.subject
          ? `Re: ${targetReply.subject}`
          : `Next steps for ${targetLead.business_name} — ${service}`;
        const body =
          `Hello ${contact},\n\n` +
          `Thank you for getting back to us. Based on ${targetLead.business_name}'s goals around ${service}, I can put together a concise scope, timeline, and pricing estimate for a focused initial phase.\n\n` +
          `Would a quick 15-minute call this week work, or should I send over the quotation directly? You can also reach us on WhatsApp at https://wa.me/${BUSINESS_INFO.whatsappDigits}.\n\n` +
          `Warm regards,\n${BUSINESS_INFO.founder} | Founder\n${BUSINESS_INFO.name}`;
        suggestedDraft = {
          lead_id: targetLead.id,
          business_name: targetLead.business_name,
          to_email: targetLead.business_email || targetReply?.from_email || "",
          subject: subj,
          body,
        };
        reply =
          `**Suggested Reply Draft — [APPROVAL REQUIRED — NOT SENT]**\n` +
          `Prospect: **${targetLead.business_name}** (${targetLead.business_email || "No email on file"})\n` +
          `Subject: **${subj}**\n\n` +
          `${body}\n\n` +
          `*Use the buttons below to copy or save as a CRM draft. Outbound sending stays disabled unless explicitly approved.*`;
      }
    } else if (q.includes("proposal") || q.includes("quotation draft") || q.includes("draft quote") || q.includes("draft a quotation")) {
      if (!canViewFinance) {
        reply = "Quotation and pricing drafting is restricted to Super Admin, Founder, Manager, and Accountant roles.";
      } else {
        const topLead = activeLeads.sort((a, b) => Number(b.lead_score || 0) - Number(a.lead_score || 0))[0];
        const sampleServices = services.slice(0, 4);
        const estTotal = sampleServices.slice(0, 2).reduce((s, x) => s + Number(x.default_price || 0), 0);
        reply =
          `**Proposal & Quotation Draft${topLead ? ` for ${topLead.business_name}` : ""}**\n` +
          `• Recommended Scope: ${topLead?.service_requirement || "Business Website + Digital Growth Setup"}\n` +
          `• Catalogue Reference Items:\n` +
          (sampleServices.length > 0
            ? sampleServices.map((s) => `  - ${s.name} (${s.category}): ${formatINR(s.default_price)} / ${s.unit_label}`).join("\n")
            : "  - Business Website: ₹18,000 | SEO Starter: ₹7,500") +
          `\n• Suggested Starter Bundle Estimate: **${formatINR(estTotal || 18000)}**\n` +
          `• Payment Terms: 50% advance + 50% before final delivery\n` +
          `\nOpen **Quotations** to generate the branded PDF or shareable client link.`;
      }
    } else if (q.includes("forecast") || (q.includes("monthly") && q.includes("revenue"))) {
      if (!canViewFinance) {
        reply = "Financial forecasting is restricted to Super Admin, Founder, Manager, and Accountant roles.";
      } else {
        const openInvoicesTotal = unpaidInvoices.reduce((s, i) => s + Number(i.balance_due || 0), 0);
        const forecastTotal = Math.round(collectedMonth + openInvoicesTotal * 0.8 + weightedPipeline);
        reply =
          `**Monthly Revenue Forecast (${todayIST.slice(0, 7)})**\n` +
          `• Collected this month: **${formatINR(collectedMonth)}**\n` +
          `• Unpaid invoices due: **${formatINR(openInvoicesTotal)}**\n` +
          `• Weighted active pipeline (${activeLeads.length} deals): **${formatINR(Math.round(weightedPipeline))}** (unweighted: ${formatINR(pipelineVal)})\n` +
          `• **Projected Month Estimate:** **${formatINR(forecastTotal)}**\n` +
          `*(Forecast blends collected revenue with stage-weighted pipeline probability — kept separate from confirmed cash.)*`;
      }
    } else if (q.includes("lost")) {
      const lost = leads.filter((l) => l.status === "lost");
      if (lost.length === 0) {
        reply = "No lost deals are currently recorded in the CRM.";
      } else {
        const reasons = new Map<string, number>();
        for (const l of lost) {
          const r = l.lost_reason || "No reason logged";
          reasons.set(r, (reasons.get(r) ?? 0) + 1);
        }
        const lostVal = lost.reduce((s, l) => s + Number(l.estimated_value || 0), 0);
        reply =
          `**Lost-Deal Analysis (${lost.length} deals · ${formatINR(lostVal)} value)**\n` +
          Array.from(reasons.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([r, c]) => `• ${r}: **${c}** deal(s)`)
            .join("\n") +
          `\n\nTip: Review competitor notes and schedule reconnect dates in **All Leads**.`;
      }
    } else if (q.includes("audit") || q.includes("website")) {
      if (audits.length === 0) {
        reply = "No website audits have been run yet. Open **Website Audit** to audit a prospect's site and generate service recommendations.";
      } else {
        reply =
          `**Website Audit Sales Recommendations (${audits.length} recent audits)**\n` +
          audits.slice(0, 5).map((a) => {
            const recs = Array.isArray(a.recommended_services) ? (a.recommended_services as string[]).slice(0, 3).join(", ") : "Website & SEO review";
            return `• **${a.url}** (Score: ${a.overall_score ?? "N/A"}/100) → Recommend: ${recs}`;
          }).join("\n");
      }
    } else if (q.includes("priority") || q.includes("priorit") || q.includes("hot") || q.includes("top prospect")) {
      const top = [...activeLeads]
        .sort((a, b) => Number(b.lead_score || 0) - Number(a.lead_score || 0) || Number(b.estimated_value || 0) - Number(a.estimated_value || 0))
        .slice(0, 6);
      reply = top.length === 0
        ? "No active prospects found."
        : `**Today's Highest-Priority Prospects:**\n` +
          top.map((l, i) => `${i + 1}. **${l.business_name}** (${l.city || "—"} · ${l.industry || "—"}) — Score **${l.lead_score}/100**, Stage: ${l.status.replaceAll("_", " ")}, Est: ${formatINR(l.estimated_value || 0)}`).join("\n");
    } else if (q.includes("email") && q.includes("today")) {
      reply = `Today (${todayIST}), the CRM has logged **${emailsToday}** outbound email(s) and **${dmsToday}** Cold DM(s) (Email target: 20 direct + 5 white-label = 25/day).`;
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
    } else if (q.includes("city") && q.includes("industry") || q.includes("compar")) {
      const byCity = new Map<string, { total: number; won: number }>();
      const byInd = new Map<string, { total: number; won: number }>();
      for (const l of leads) {
        const c = l.city || "Unspecified";
        const curC = byCity.get(c) ?? { total: 0, won: 0 };
        curC.total += 1;
        if (l.status === "won") curC.won += 1;
        byCity.set(c, curC);

        const ind = l.industry || "Unspecified";
        const curI = byInd.get(ind) ?? { total: 0, won: 0 };
        curI.total += 1;
        if (l.status === "won") curI.won += 1;
        byInd.set(ind, curI);
      }
      reply =
        `**City & Industry Conversion Comparison**\n*Cities:*\n` +
        Array.from(byCity.entries()).slice(0, 5).map(([c, v]) => `• ${c}: ${v.won}/${v.total} (${v.total > 0 ? ((v.won / v.total) * 100).toFixed(1) : "0"}%)`).join("\n") +
        `\n\n*Industries:*\n` +
        Array.from(byInd.entries()).slice(0, 5).map(([ind, v]) => `• ${ind}: ${v.won}/${v.total} (${v.total > 0 ? ((v.won / v.total) * 100).toFixed(1) : "0"}%)`).join("\n");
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
    } else if (q.includes("quotation")) {
      if (!canViewFinance) {
        reply = "Quotation data is restricted to Super Admin, Founder, Manager, and Accountant roles.";
      } else {
        reply = pendingQuotes.length === 0
          ? "No pending quotations right now."
          : `**${pendingQuotes.length} pending quotation(s):**\n` + pendingQuotes.slice(0, 8).map((x) => `• ${x.quotation_number} — ${x.recipient_company || x.recipient_name}: ${formatINR(x.grand_total)} (${x.status})`).join("\n");
      }
    } else if (q.includes("outstanding") || q.includes("invoice")) {
      if (!canViewFinance) {
        reply = "Invoice data is restricted to Super Admin, Founder, Manager, and Accountant roles.";
      } else {
        const totalDue = unpaidInvoices.reduce((s, i) => s + Number(i.balance_due || 0), 0);
        reply = unpaidInvoices.length === 0
          ? "No unpaid invoices found."
          : `**${unpaidInvoices.length} unpaid invoice(s)** totalling **${formatINR(totalDue)}**:\n` + unpaidInvoices.slice(0, 8).map((i) => `• ${i.invoice_number} — ${i.recipient_company || i.recipient_name}: ${formatINR(i.balance_due)} due`).join("\n");
      }
    } else {
      const overdueCount = followUps.filter((f) => new Date(f.due_at).getTime() < Date.now()).length;
      reply =
        `**Two Pencils OS — Daily Business Briefing (${todayIST})**\n` +
        `• Active leads: **${activeLeads.length}** (${leads.length} total)\n` +
        `• Outbound today: **${emailsToday}** email(s) + **${dmsToday}** Cold DM(s)\n` +
        `• Positive replies: **${positiveReplies.length}**\n` +
        `• Pending follow-ups: **${followUps.length}** (${overdueCount} overdue)\n` +
        (failedAutomations.length > 0 ? `• Failed automations needing attention: **${failedAutomations.length}**\n` : "") +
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

  return NextResponse.json({ reply, mode, suggestedDraft });
}
