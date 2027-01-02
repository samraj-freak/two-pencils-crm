import {pages,outreach} from "@/lib/reporting";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { calculateAnalyticsRates } from "@/lib/domain";
import { toISTDateKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

function resolveDateRange(range: string | null, startParam: string | null, endParam: string | null) {
  const now = new Date();
  const todayIST = toISTDateKey(now);
  const startOfDay = (ymd: string) => new Date(`${ymd}T00:00:00+05:30`);
  const endOfDay = (ymd: string) => new Date(`${ymd}T23:59:59.999+05:30`);

  if (range === "custom" && startParam && endParam) {
    return { from: startOfDay(startParam), to: endOfDay(endParam) };
  }
  if (range === "yesterday") {
    const y = new Date(now.getTime() - 86400000);
    const yKey = toISTDateKey(y);
    return { from: startOfDay(yKey), to: endOfDay(yKey) };
  }
  if (range === "7d") {
    const d = new Date(now.getTime() - 6 * 86400000);
    return { from: startOfDay(toISTDateKey(d)), to: endOfDay(todayIST) };
  }
  if (range === "30d") {
    const d = new Date(now.getTime() - 29 * 86400000);
    return { from: startOfDay(toISTDateKey(d)), to: endOfDay(todayIST) };
  }
  if (range === "last_month") {
    const [yr, mo] = todayIST.split("-").map(Number);
    const prevMo = mo === 1 ? 12 : mo - 1;
    const prevYr = mo === 1 ? yr - 1 : yr;
    const lastDay = new Date(prevYr, prevMo, 0).getDate();
    return {
      from: startOfDay(`${prevYr}-${String(prevMo).padStart(2, "0")}-01`),
      to: endOfDay(`${prevYr}-${String(prevMo).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`),
    };
  }
  if (range === "this_month") {
    const [yr, mo] = todayIST.split("-");
    return { from: startOfDay(`${yr}-${mo}-01`), to: endOfDay(todayIST) };
  }
  if (range === "all") {
    return { from: new Date(0), to: endOfDay(todayIST) };
  }
  return { from: startOfDay(todayIST), to: endOfDay(todayIST) };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const url = req.nextUrl;
  const range = url.searchParams.get("range") || "30d";
  const { from, to } = resolveDateRange(range, url.searchParams.get("start"), url.searchParams.get("end"));
  const periodMs = Math.max(86400000, to.getTime() - from.getTime());
  const prevFrom = new Date(from.getTime() - periodMs);
  const prevTo = new Date(from.getTime() - 1);
  const todayIST = toISTDateKey(new Date());
  const todayStart = `${todayIST}T00:00:00+05:30`;
  const todayEnd = `${todayIST}T23:59:59.999+05:30`;
  const monthPrefix = todayIST.slice(0, 7);

  const [
    leadsRes,
    emailsRes,
    followUpsRes,
    meetingsRes,
    quotationsRes,
    clientsRes,
    projectsRes,
    invoicesRes,
    paymentsRes,
    coldDmsRes,
    expensesRes,
    tasksRes,
    automationsRes,
    integrationsRes,
    profilesRes,
    settingsRes,
  ] = await Promise.all([
    pages((from,to)=>supabase.from("leads").select("id, business_name, business_email, phone, whatsapp, status, lead_source, city, industry, estimated_value, priority, lead_score, is_white_label, assigned_to, created_at, next_follow_up_at").eq("organisation_id", organisationId).is("deleted_at", null).order("id").range(from,to)),
    pages((from,to)=>supabase.from("email_messages").select("id, lead_id, direction, campaign_type, is_excluded_from_metrics, status, sent_at, created_at, reply_sentiment, delivery_evidence").eq("organisation_id", organisationId).order("id").range(from,to)),
    pages((from,to)=>supabase.from("follow_ups").select("id, lead_id, assigned_to, title, due_at, status, urgency, channel").eq("organisation_id", organisationId).eq("status", "pending").order("id").range(from,to)),
    pages((from,to)=>supabase.from("meetings").select("id, lead_id, assigned_to, title, attendee_name, start_at, status").eq("organisation_id", organisationId).order("id").range(from,to)),
    pages((from,to)=>supabase.from("quotations").select("id, quotation_number, recipient_company, recipient_name, status, grand_total, created_at").eq("organisation_id", organisationId).is("deleted_at", null).order("id").range(from,to)),
    pages((from,to)=>supabase.from("clients").select("id, business_name, status").eq("organisation_id", organisationId).is("deleted_at", null).order("id").range(from,to)),
    pages((from,to)=>supabase.from("projects").select("id, name, stage, service_category, assigned_to, deadline, budget").eq("organisation_id", organisationId).is("deleted_at", null).order("id").range(from,to)),
    pages((from,to)=>supabase.from("invoices").select("id, invoice_number, recipient_company, recipient_name, status, grand_total, paid_amount, balance_due, due_date, issue_date").eq("organisation_id", organisationId).is("deleted_at", null).order("id").range(from,to)),
    pages((from,to)=>supabase.from("payments").select("id, amount, payment_date").eq("organisation_id", organisationId).order("id").range(from,to)),
    pages((from,to)=>supabase.from("cold_dms").select("id, channel, status, sent_at, created_at").eq("organisation_id", organisationId).order("id").range(from,to)),
    pages((from,to)=>supabase.from("expenses").select("id, amount, expense_date").eq("organisation_id", organisationId).is("deleted_at", null).order("id").range(from,to)),
    pages((from,to)=>supabase.from("tasks").select("id, title, status, priority, assigned_to, due_date").eq("organisation_id", organisationId).order("id").range(from,to)),
    supabase.from("automation_runs").select("id, automation_name, status, started_at").eq("organisation_id", organisationId).order("started_at", { ascending: false }).limit(50),
    supabase.from("integrations").select("provider, display_name, status, last_synced_at, last_error").eq("organisation_id", organisationId),
    supabase.from("profiles").select("id, full_name, email, is_active").eq("organisation_id", organisationId).eq("is_active", true),
    supabase.from("settings").select("key, value").eq("organisation_id", organisationId),
  ]);

  const leads = leadsRes.data ?? [];
  const emails = emailsRes.data ?? [];
  const followUps = followUpsRes.data ?? [];
  const meetings = meetingsRes.data ?? [];
  const quotations = quotationsRes.data ?? [];
  const clients = clientsRes.data ?? [];
  const projects = projectsRes.data ?? [];
  const invoices = invoicesRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const coldDms = coldDmsRes.data ?? [];
  const expenses = expensesRes.data ?? [];
  const tasks = tasksRes.data ?? [];
  const automations = automationsRes.data ?? [];
  const integrations = integrationsRes.data ?? [];
  const profiles = profilesRes.data ?? [];
  const settingsMap = Object.fromEntries((settingsRes.data ?? []).map((s) => [s.key, s.value]));

  const inRange = (iso?: string | null) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= from.getTime() && t <= to.getTime();
  };
  const inPrevRange = (iso?: string | null) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= prevFrom.getTime() && t <= prevTo.getTime();
  };
  const isToday = (iso?: string | null) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= new Date(todayStart).getTime() && t <= new Date(todayEnd).getTime();
  };

  const outreachEmails = emails.filter(outreach);
  const outreachInRange = outreachEmails.filter((e) => inRange(e.sent_at || e.created_at));

  const coldSentToday = outreachEmails.filter(
    (e) => e.direction === "outbound" && e.campaign_type === "direct_cold" && isToday(e.sent_at || e.created_at)
  ).length;
  const whiteLabelSentToday = outreachEmails.filter(
    (e) => e.direction === "outbound" && e.campaign_type === "white_label" && isToday(e.sent_at || e.created_at)
  ).length;
  const totalDirectOutreach = outreachInRange.filter(
    (e) => e.direction === "outbound" && e.campaign_type === "direct_cold"
  ).length;
  const totalWhiteLabelOutreach = outreachInRange.filter(
    (e) => e.direction === "outbound" && e.campaign_type === "white_label"
  ).length;
  const followUpsSent = outreachInRange.filter(
    (e) => e.direction === "outbound" && e.campaign_type === "follow_up"
  ).length;
  const negativeRepliesCount = outreachInRange.filter(
    (e) => e.status === "negative_reply"
  ).length;
  const bouncesCount = outreachInRange.filter(
    (e) => e.status === "bounced" && e.delivery_evidence?.delivery_status !== "delayed"
  ).length;
  const warmupExcludedCount = emails.filter((e) => e.campaign_type === "warm_up").length;
  const unclassifiedReviewCount = emails.filter((e) => e.campaign_type === "unclassified").length;
  const coldDmsToday = coldDms.filter(
    (d) => d.status !== "draft" && isToday(d.sent_at || d.created_at)
  ).length;
  const coldDmsTotal = coldDms.filter((d) => d.status !== "draft").length;

  const contacted = new Set(
    outreachInRange.filter((e) => e.direction === "outbound" && e.lead_id).map((e) => e.lead_id)
  );
  const uniqueContacted = contacted.size;
  const uniquePositiveReplies = new Set(
    outreachInRange.filter((e) => e.status === "positive_reply" && e.direction === "inbound" && e.reply_sentiment !== "auto_reply" && contacted.has(e.lead_id)).map((e) => e.lead_id)
  ).size;
  const uniqueGenuineReplies = new Set(
    outreachInRange
      .filter(
        (e) =>
          e.direction === "inbound" &&
          e.reply_sentiment !== "auto_reply" &&
          ["replied", "positive_reply", "negative_reply"].includes(e.status) &&
          contacted.has(e.lead_id)
      )
      .map((e) => e.lead_id)
  ).size;
  const replyRate =
    uniqueContacted > 0
      ? Math.round((uniqueGenuineReplies / uniqueContacted) * 1000) / 10
      : null;
  const wonLeads = leads.filter((l) => l.status === "won").length;
  const lostLeads = leads.filter((l) => l.status === "lost").length;
  const quotesSent = quotations.filter((q) => ["sent", "viewed", "accepted", "rejected"].includes(q.status)).length;
  const quotesAccepted = quotations.filter((q) => q.status === "accepted").length;

  const rates = calculateAnalyticsRates({
    uniqueContacted,
    uniquePositiveReplies,
    uniqueMeetingsBooked: new Set(meetings.filter((m) => contacted.has(m.lead_id)).map((m) => m.lead_id)).size,
    wonClients: leads.filter(l=>l.status==="won" && contacted.has(l.id)).length,
    quotationsSent: quotesSent,
    quotationsAccepted: quotesAccepted,
  });

  const activePipelineValue = leads
    .filter((l) => !["won", "lost"].includes(l.status))
    .reduce((sum, l) => sum + Number(l.estimated_value || 0), 0);
  const monthlyRevenue = payments
    .filter((p) => String(p.payment_date).startsWith(monthPrefix))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const outstandingPayments = invoices
    .filter((i) => !["paid", "cancelled", "draft"].includes(i.status))
    .reduce((sum, i) => sum + Number(i.balance_due || 0), 0);

  // Charts aggregated strictly from real DB records
  const dailyLeadsMap = new Map<string, number>();
  for (const l of leads) {
    if (inRange(l.created_at)) {
      const k = toISTDateKey(l.created_at);
      dailyLeadsMap.set(k, (dailyLeadsMap.get(k) ?? 0) + 1);
    }
  }
  const dailyLeadsChart = Array.from(dailyLeadsMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  const emailPerfMap = new Map<string, { date: string; sent: number; replied: number; bounced: number }>();
  for (const e of outreachEmails) {
    const dt = e.sent_at || e.created_at;
    if (!inRange(dt)) continue;
    const k = toISTDateKey(dt);
    const cur = emailPerfMap.get(k) ?? { date: k, sent: 0, replied: 0, bounced: 0 };
    if (e.direction === "outbound") cur.sent += 1;
    if (e.reply_sentiment!=="auto_reply" && (e.status === "replied" || e.status === "positive_reply")) cur.replied += 1;
    if (e.status === "bounced" && e.delivery_evidence?.delivery_status !== "delayed") cur.bounced += 1;
    emailPerfMap.set(k, cur);
  }
  const emailPerformanceChart = Array.from(emailPerfMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const monthlyRevMap = new Map<string, number>();
  for (const p of payments) {
    const ym = String(p.payment_date).slice(0, 7);
    monthlyRevMap.set(ym, (monthlyRevMap.get(ym) ?? 0) + Number(p.amount || 0));
  }
  const monthlyRevenueChart = Array.from(monthlyRevMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, revenue]) => ({ month, revenue }));

  const countBy = (arr: Array<Record<string, unknown>>, key: string) => {
    const m = new Map<string, { total: number; won: number }>();
    for (const row of arr) {
      const label = String(row[key] || "Unspecified");
      const cur = m.get(label) ?? { total: 0, won: 0 };
      cur.total += 1;
      if (row.status === "won") cur.won += 1;
      m.set(label, cur);
    }
    return Array.from(m.entries())
      .map(([name, v]) => ({
        name,
        total: v.total,
        won: v.won,
        conversionPct: v.total > 0 ? Math.round((v.won / v.total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  };

  const funnelStages = [
    "new_lead", "qualified", "contacted", "follow_up", "replied",
    "interested", "meeting_scheduled", "proposal_sent", "negotiation", "won",
  ];
  const salesFunnelChart = funnelStages.map((stage) => ({
    stage: stage.replaceAll("_", " "),
    count: leads.filter((l) => l.status === stage).length,
  }));

  const serviceRevenueMap = new Map<string, number>();
  for (const proj of projects) {
    const cat = proj.service_category || "Other";
    serviceRevenueMap.set(cat, (serviceRevenueMap.get(cat) ?? 0) + Number(proj.budget || 0));
  }
  const serviceRevenueChart = Array.from(serviceRevenueMap.entries()).map(([service, revenue]) => ({
    service,
    revenue,
  }));

  // Today's priorities widget
  const nowMs = Date.now();
  const todayEndMs = new Date(todayEnd).getTime();
  const newLeadsToday = leads.filter((l) => isToday(l.created_at)).length;
  const humanReplies = outreachInRange.filter(
    (e) =>
      e.direction === "inbound" &&
      e.reply_sentiment !== "auto_reply" &&
      (e.status === "replied" || e.status === "positive_reply" || e.status === "negative_reply")
  ).length;
  const followUpsDueToday = followUps.filter((f) => new Date(f.due_at).getTime() <= todayEndMs).length;
  const monthlyExpenses = expenses
    .filter((e) => String(e.expense_date).startsWith(monthPrefix))
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const netProfitMonth = monthlyRevenue - monthlyExpenses;
  const weightedExpectedRevenue = Math.round(
    monthlyRevenue +
      leads
        .filter((l) => !["won", "lost"].includes(l.status))
        .reduce((s, l) => {
          const val = Number(l.estimated_value || 0);
          const w = l.status === "negotiation" || l.status === "proposal_sent" ? 0.6 : l.status === "interested" || l.status === "meeting_scheduled" ? 0.35 : 0.15;
          return s + val * w;
        }, 0)
  );
  const overdueInvoicesList = invoices.filter(
    (i) => !["paid", "cancelled", "draft"].includes(i.status) && Number(i.balance_due) > 0 && i.due_date && new Date(i.due_date).getTime() < nowMs
  );
  const delayedProjectsList = projects.filter(
    (p) => p.deadline && !["completed", "cancelled"].includes(p.stage) && new Date(p.deadline).getTime() < nowMs
  );
  const failedAutomationsList = automations.filter((a) => a.status === "failed");
  const pendingClientApprovals = quotations.filter((q) => ["sent", "viewed"].includes(q.status)).length;

  const revenueTargetRaw = settingsMap.monthly_revenue_target;
  const revenueTarget =
    typeof revenueTargetRaw === "number"
      ? revenueTargetRaw
      : typeof (revenueTargetRaw as { amount?: number } | undefined)?.amount === "number"
      ? Number((revenueTargetRaw as { amount: number }).amount)
      : 150000;
  const revenueAchievementPct = revenueTarget > 0 ? Math.min(999, Math.round((monthlyRevenue / revenueTarget) * 1000) / 10) : 0;

  const comparisons = {
    leads: {
      current: leads.filter((l) => inRange(l.created_at)).length,
      previous: leads.filter((l) => inPrevRange(l.created_at)).length,
    },
    emails: {
      current: outreachEmails.filter((e) => e.direction === "outbound" && inRange(e.sent_at || e.created_at)).length,
      previous: outreachEmails.filter((e) => e.direction === "outbound" && inPrevRange(e.sent_at || e.created_at)).length,
    },
    revenue: {
      current: payments.filter((p) => inRange(p.payment_date)).reduce((s, p) => s + Number(p.amount || 0), 0),
      previous: payments.filter((p) => inPrevRange(p.payment_date)).reduce((s, p) => s + Number(p.amount || 0), 0),
    },
  };

  const pipelineValueByStage = [
    "new_lead", "qualified", "contacted", "follow_up", "replied",
    "interested", "meeting_scheduled", "proposal_sent", "negotiation", "won", "lost",
  ].map((stage) => {
    const stageLeads = leads.filter((l) => l.status === stage);
    return {
      stage,
      label: stage.replaceAll("_", " "),
      count: stageLeads.length,
      value: stageLeads.reduce((s, l) => s + Number(l.estimated_value || 0), 0),
    };
  });

  const teamWorkload = profiles.map((p) => {
    const memberTasks = tasks.filter((t) => t.assigned_to === p.id && t.status !== "done");
    const overdueTasks = memberTasks.filter((t) => t.due_date && new Date(t.due_date).getTime() < nowMs);
    const activeProj = projects.filter((pr) => pr.assigned_to === p.id && !["completed", "cancelled"].includes(pr.stage));
    return {
      id: p.id,
      name: p.full_name || p.email,
      openTasks: memberTasks.length,
      overdueTasks: overdueTasks.length,
      activeProjects: activeProj.length,
    };
  });

  const dataWarnings = {
    leadsMissingContact: leads.filter((l) => !l.business_email && !l.phone && !l.whatsapp).length,
    leadsMissingValue: leads.filter((l) => !["lost"].includes(l.status) && (!l.estimated_value || Number(l.estimated_value) <= 0)).length,
    leadsMissingCity: leads.filter((l) => !l.city).length,
    projectsMissingDeadline: projects.filter((p) => !["completed", "cancelled"].includes(p.stage) && !p.deadline).length,
  };

  const myDay = {
    tasksDue: tasks.filter((t) => t.status !== "done" && (t.assigned_to === userId || !t.assigned_to)).slice(0, 15),
    followUpsDue: followUps.filter((f) => (f.assigned_to === userId || !f.assigned_to) && new Date(f.due_at).getTime() <= todayEndMs).slice(0, 15),
    meetingsToday: meetings.filter((m) => m.status === "scheduled" && isToday(m.start_at)).slice(0, 10),
    priorityLeads: leads.filter((l) => !["won", "lost"].includes(l.status) && (l.priority === "urgent" || l.lead_score >= 80)).slice(0, 10),
  };

  const priorities = {
    urgentLeads: leads
      .filter((l) => !["won", "lost"].includes(l.status) && (l.priority === "urgent" || l.lead_score >= 80))
      .slice(0, 5),
    positiveReplies: outreachEmails.filter((e) => e.status === "positive_reply").slice(0, 5),
    overdueFollowUps: followUps.filter((f) => new Date(f.due_at).getTime() < nowMs).slice(0, 5),
    upcomingMeetings: meetings
      .filter((m) => m.status === "scheduled" && new Date(m.start_at).getTime() >= nowMs)
      .sort((a, b) => a.start_at.localeCompare(b.start_at))
      .slice(0, 5),
    pendingQuotations: quotations.filter((q) => ["draft", "sent", "viewed"].includes(q.status)).slice(0, 5),
    unpaidInvoices: invoices
      .filter((i) => !["paid", "cancelled"].includes(i.status) && Number(i.balance_due) > 0)
      .slice(0, 5),
    projectDeadlines: projects
      .filter((p) => p.deadline && !["completed", "cancelled"].includes(p.stage))
      .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)))
      .slice(0, 5),
  };

  return NextResponse.json({
    range,
    kpis: {
      totalLeads: leads.length,
      newLeadsToday,
      coldEmailsSentToday: coldSentToday,
      whiteLabelEmailsSentToday: whiteLabelSentToday,
      totalDirectOutreach,
      totalWhiteLabelOutreach,
      followUpsSent,
      uniqueProspectsContacted: uniqueContacted,
      coldDmsToday,
      coldDmsTotal,
      positiveReplies: uniquePositiveReplies,
      negativeReplies: negativeRepliesCount,
      bounces: bouncesCount,
      humanReplies,
      warmupExcluded: warmupExcludedCount,
      unclassifiedReview: unclassifiedReviewCount,
      replyRate,
      positiveReplyRate: rates.positiveReplyRate,
      interestedProspects: leads.filter((l) => l.status === "interested").length,
      meetingsBooked: meetings.filter((m) => m.status !== "cancelled").length,
      pendingFollowUps: followUps.length,
      followUpsDueToday,
      quotationsSent: quotesSent,
      quotationsAccepted: quotesAccepted,
      activeClients: clients.filter((c) => c.status === "active").length,
      activeProjects: projects.filter((p) => !["completed", "cancelled"].includes(p.stage)).length,
      monthlyRevenue,
      expectedRevenue: weightedExpectedRevenue,
      monthlyExpenses,
      netProfit: netProfitMonth,
      outstandingPayments,
      overduePaymentsCount: overdueInvoicesList.length,
      delayedProjectsCount: delayedProjectsList.length,
      clientApprovalsCount: pendingClientApprovals,
      failedAutomationsCount: failedAutomationsList.length,
      expectedPipelineValue: activePipelineValue,
      conversionRate: rates.clientConversionRate,
    },
    dailyDecision: {
      todaySales: {
        newLeads: newLeadsToday,
        emailsSent: coldSentToday + whiteLabelSentToday,
        humanReplies,
        followUpsDue: followUpsDueToday,
        meetingsBooked: meetings.filter((m) => m.status !== "cancelled").length,
      },
      businessPerformance: {
        monthlyRevenue,
        expectedRevenue: weightedExpectedRevenue,
        monthlyExpenses,
        netProfit: netProfitMonth,
        conversionRate: rates.clientConversionRate,
      },
      attentionRequired: {
        overduePayments: overdueInvoicesList.length,
        pendingQuotations: quotations.filter((q) => ["draft", "sent", "viewed"].includes(q.status)).length,
        delayedProjects: delayedProjectsList.length,
        clientApprovals: pendingClientApprovals,
        failedAutomations: failedAutomationsList.length,
      },
    },
    comparisons,
    revenueTarget: {
      target: revenueTarget,
      collected: monthlyRevenue,
      achievementPct: revenueAchievementPct,
    },
    pipelineValueByStage,
    teamWorkload,
    integrationHealth: integrations.map((i) => ({
      provider: i.provider,
      label: i.display_name,
      status: i.status,
      lastSync: i.last_synced_at,
      error: i.last_error,
    })),
    dataWarnings,
    myDay,
    charts: {
      dailyLeads: dailyLeadsChart,
      emailPerformance: emailPerformanceChart,
      monthlyRevenue: monthlyRevenueChart,
      salesFunnel: salesFunnelChart,
      leadSources: countBy(leads, "lead_source").map((x) => ({ name: x.name, value: x.total })),
      cityConversion: countBy(leads, "city"),
      industryConversion: countBy(leads, "industry"),
      serviceRevenue: serviceRevenueChart,
      wonVsLost: [
        { name: "Won", value: wonLeads },
        { name: "Lost", value: lostLeads },
      ],
    },
    priorities,
    rates,
  });
}
