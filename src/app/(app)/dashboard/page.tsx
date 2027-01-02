"use client";

import * as React from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  Users,
  UserPlus,
  Mail,
  MessageCircle,
  Handshake,
  ThumbsUp,
  Star,
  CalendarCheck,
  CalendarClock,
  FileSpreadsheet,
  CheckCircle2,
  Building2,
  FolderKanban,
  IndianRupee,
  AlertCircle,
  TrendingUp,
  Percent,
  RefreshCw,
  ArrowRight,
  Database,
} from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatINR, formatPercent } from "@/lib/utils";
import { PageHeader, StatCard, Skeleton, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect } from "@/components/ui/input";

interface DashboardPayload {
  range: string;
  kpis: Record<string, number | null>;
  dailyDecision?: {
    todaySales: { newLeads: number; emailsSent: number; humanReplies: number; followUpsDue: number; meetingsBooked: number };
    businessPerformance: { monthlyRevenue: number; expectedRevenue: number; monthlyExpenses: number; netProfit: number; conversionRate: number | null };
    attentionRequired: { overduePayments: number; pendingQuotations: number; delayedProjects: number; clientApprovals: number; failedAutomations: number };
  };
  comparisons?: {
    leads: { current: number; previous: number };
    emails: { current: number; previous: number };
    revenue: { current: number; previous: number };
  };
  revenueTarget?: { target: number; collected: number; achievementPct: number };
  pipelineValueByStage?: Array<{ stage: string; label: string; count: number; value: number }>;
  teamWorkload?: Array<{ id: string; name: string; openTasks: number; overdueTasks: number; activeProjects: number }>;
  integrationHealth?: Array<{ provider: string; label: string; status: string; lastSync: string | null; error: string | null }>;
  dataWarnings?: { leadsMissingContact: number; leadsMissingValue: number; leadsMissingCity: number; projectsMissingDeadline: number };
  charts: {
    dailyLeads: Array<{ date: string; count: number }>;
    emailPerformance: Array<{ date: string; sent: number; replied: number; bounced: number }>;
    monthlyRevenue: Array<{ month: string; revenue: number }>;
    salesFunnel: Array<{ stage: string; count: number }>;
    leadSources: Array<{ name: string; value: number }>;
    cityConversion: Array<{ name: string; total: number; won: number; conversionPct: number }>;
    industryConversion: Array<{ name: string; total: number; won: number; conversionPct: number }>;
    serviceRevenue: Array<{ service: string; revenue: number }>;
    wonVsLost: Array<{ name: string; value: number }>;
  };
  priorities: {
    urgentLeads: Array<{ id: string; business_name: string; priority: string; lead_score: number }>;
    positiveReplies: Array<{ id: string; subject: string }>;
    overdueFollowUps: Array<{ id: string; title: string; due_at: string }>;
    upcomingMeetings: Array<{ id: string; title: string; start_at: string }>;
    pendingQuotations: Array<{ id: string; quotation_number: string; grand_total: number; recipient_company: string | null; recipient_name: string }>;
    unpaidInvoices: Array<{ id: string; invoice_number: string; balance_due: number; recipient_company: string | null; recipient_name: string }>;
    projectDeadlines: Array<{ id: string; name: string; deadline: string }>;
  };
}

const CHART_COLORS = ["#FF5C35", "#18181B", "#2563EB", "#16A34A", "#D97706", "#7C3AED", "#0891B2", "#DC2626"];

const EMPTY_DATA: DashboardPayload = {
  range: "30d",
  kpis: {
    totalLeads: 0, newLeadsToday: 0, coldEmailsSentToday: 0, whiteLabelEmailsSentToday: 0,
    coldDmsToday: 0, coldDmsTotal: 0,
    positiveReplies: 0, interestedProspects: 0, meetingsBooked: 0, pendingFollowUps: 0,
    quotationsSent: 0, quotationsAccepted: 0, activeClients: 0, activeProjects: 0,
    monthlyRevenue: 0, outstandingPayments: 0, expectedPipelineValue: 0, conversionRate: null,
  },
  charts: {
    dailyLeads: [], emailPerformance: [], monthlyRevenue: [], salesFunnel: [],
    leadSources: [], cityConversion: [], industryConversion: [], serviceRevenue: [],
    wonVsLost: [],
  },
  priorities: {
    urgentLeads: [], positiveReplies: [], overdueFollowUps: [], upcomingMeetings: [],
    pendingQuotations: [], unpaidInvoices: [], projectDeadlines: [],
  },
};

export default function DashboardPage() {
  const [range, setRange] = React.useState("30d");
  const [customStart, setCustomStart] = React.useState("");
  const [customEnd, setCustomEnd] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [disconnected, setDisconnected] = React.useState(false);
  const [data, setData] = React.useState<DashboardPayload>(EMPTY_DATA);

  const load = React.useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ range });
    if (range === "custom" && customStart && customEnd) {
      qs.set("start", customStart);
      qs.set("end", customEnd);
    }
    const res = await apiFetch<DashboardPayload>(`/api/dashboard?${qs.toString()}`);
    if (res.data) {
      setData(res.data);
      setDisconnected(false);
    } else {
      setData(EMPTY_DATA);
      setDisconnected(res.disconnected || res.unauthorized);
    }
    setLoading(false);
  }, [range, customStart, customEnd]);

  React.useEffect(() => {
    load();
  }, [load]);

  const k = data.kpis;
  const kpiCards = [
    { label: "Total Leads", value: k.totalLeads ?? 0, icon: Users, href: "/leads" },
    { label: "New Leads Today", value: k.newLeadsToday ?? 0, icon: UserPlus, href: "/leads?sort=created_at&dir=desc" },
    { label: "Cold Emails Today", value: `${k.coldEmailsSentToday ?? 0} / 20`, subtext: "Daily direct target", icon: Mail, href: "/cold-emails", accent: true },
    { label: "White-Label Today", value: `${k.whiteLabelEmailsSentToday ?? 0} / 5`, subtext: "Agency target", icon: Handshake, href: "/white-label" },
    { label: "Insta / WA Cold DMs", value: k.coldDmsToday ?? 0, subtext: `${k.coldDmsTotal ?? 0} total logged`, icon: MessageCircle, href: "/cold-dms", accent: true },
    { label: "Positive Replies", value: k.positiveReplies ?? 0, icon: ThumbsUp, href: "/cold-emails?filter=positive" },
    { label: "Interested Prospects", value: k.interestedProspects ?? 0, icon: Star, href: "/leads?status=interested" },
    { label: "Meetings Booked", value: k.meetingsBooked ?? 0, icon: CalendarCheck, href: "/meetings" },
    { label: "Pending Follow-ups", value: k.pendingFollowUps ?? 0, icon: CalendarClock, href: "/follow-ups" },
    { label: "Quotations Sent", value: k.quotationsSent ?? 0, icon: FileSpreadsheet, href: "/quotations" },
    { label: "Quotations Accepted", value: k.quotationsAccepted ?? 0, icon: CheckCircle2, href: "/quotations?status=accepted" },
    { label: "Active Clients", value: k.activeClients ?? 0, icon: Building2, href: "/clients" },
    { label: "Active Projects", value: k.activeProjects ?? 0, icon: FolderKanban, href: "/projects" },
    { label: "Monthly Revenue", value: formatINR(k.monthlyRevenue ?? 0), subtext: "Collected this month", icon: IndianRupee, href: "/finance/revenue", accent: true },
    { label: "Outstanding Payments", value: formatINR(k.outstandingPayments ?? 0), icon: AlertCircle, href: "/finance/pending" },
    { label: "Expected Pipeline", value: formatINR(k.expectedPipelineValue ?? 0), subtext: "Projected (not revenue)", icon: TrendingUp, href: "/pipeline" },
    { label: "Conversion Rate", value: formatPercent(k.conversionRate), subtext: "Won / unique contacted", icon: Percent, href: "/analytics" },
  ];

  const renderChartEmpty = (msg: string) => (
    <div className="flex h-[220px] items-center justify-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-lg">
      {msg}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agency Command Dashboard"
        description="Live business metrics for Two Pencils Design Studio — INR · Asia/Kolkata. Every card links to its filtered records."
        badge={disconnected ? <Badge variant="warning">Database Disconnected</Badge> : <Badge variant="success">Live Supabase Data</Badge>}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <NativeSelect value={range} onChange={(e) => setRange(e.target.value)} className="w-[150px] h-8 text-xs">
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="this_month">This month</option>
              <option value="last_month">Last month</option>
              <option value="all">All time</option>
              <option value="custom">Custom range</option>
            </NativeSelect>
            {range === "custom" && (
              <>
                <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="h-8 w-[135px] text-xs" />
                <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="h-8 w-[135px] text-xs" />
              </>
            )}
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 16 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {kpiCards.map((c) => (
              <StatCard key={c.label} label={c.label} value={c.value} subtext={c.subtext} icon={c.icon} href={c.href} accent={c.accent} />
            ))}
          </div>

          {/* Verified Outreach & Warm-up Exclusion Breakdown */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Verified Outreach &amp; Reconciliation Metrics</CardTitle>
              <CardDescription>
                Excludes warm-up, internal, transactional, client, and unclassified emails. Every metric opens its filtered records.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
              <Link href="/cold-emails?type=direct_cold" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Today Cold (Target 20)</div>
                <div className="text-base font-semibold mt-0.5">{k.coldEmailsSentToday ?? 0} / 20</div>
              </Link>
              <Link href="/cold-emails?type=white_label" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Today WL (Target 5)</div>
                <div className="text-base font-semibold mt-0.5">{k.whiteLabelEmailsSentToday ?? 0} / 5</div>
              </Link>
              <Link href="/cold-emails?type=direct_cold" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Total Direct</div>
                <div className="text-base font-semibold mt-0.5">{k.totalDirectOutreach ?? 0}</div>
              </Link>
              <Link href="/cold-emails?type=white_label" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Total White-Label</div>
                <div className="text-base font-semibold mt-0.5">{k.totalWhiteLabelOutreach ?? 0}</div>
              </Link>
              <Link href="/cold-emails?type=follow_up" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Follow-ups Sent</div>
                <div className="text-base font-semibold mt-0.5">{k.followUpsSent ?? 0}</div>
              </Link>
              <Link href="/leads" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Unique Contacted</div>
                <div className="text-base font-semibold mt-0.5">{k.uniqueProspectsContacted ?? 0}</div>
              </Link>
              <Link href="/cold-emails?filter=replied" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Genuine Replies</div>
                <div className="text-base font-semibold mt-0.5">{k.humanReplies ?? 0}</div>
              </Link>
              <Link href="/cold-emails?filter=positive" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Positive Replies</div>
                <div className="text-base font-semibold mt-0.5">{k.positiveReplies ?? 0}</div>
              </Link>
              <Link href="/cold-emails?filter=negative" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Negative Replies</div>
                <div className="text-base font-semibold mt-0.5">{k.negativeReplies ?? 0}</div>
              </Link>
              <Link href="/cold-emails?filter=bounced" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Bounces</div>
                <div className="text-base font-semibold mt-0.5">{k.bounces ?? 0}</div>
              </Link>
              <Link href="/meetings" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Meetings Booked</div>
                <div className="text-base font-semibold mt-0.5">{k.meetingsBooked ?? 0}</div>
              </Link>
              <Link href="/analytics" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Reply Rate</div>
                <div className="text-base font-semibold mt-0.5">{formatPercent(k.replyRate)}</div>
              </Link>
              <Link href="/analytics" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Positive Reply Rate</div>
                <div className="text-base font-semibold mt-0.5">{formatPercent(k.positiveReplyRate)}</div>
              </Link>
              <Link href="/analytics" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Conversion Rate</div>
                <div className="text-base font-semibold mt-0.5">{formatPercent(k.conversionRate)}</div>
              </Link>
              <Link href="/cold-emails?type=warm_up" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Warm-up Excluded</div>
                <div className="text-base font-semibold mt-0.5">{k.warmupExcluded ?? 0}</div>
              </Link>
              <Link href="/cold-emails?type=unclassified" className="rounded-lg border border-[var(--border)] p-2.5 hover:border-[#FF5C35]">
                <div className="text-[10px] text-[var(--muted-foreground)]">Unclassified Review</div>
                <div className="text-base font-semibold mt-0.5">{k.unclassifiedReview ?? 0}</div>
              </Link>
            </CardContent>
          </Card>

          {/* 3-Column Daily Decision Grid */}
          {data.dailyDecision && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Today&apos;s Sales</CardTitle>
                  <CardDescription>Daily prospecting &amp; outreach activity</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <Link href="/leads" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>New leads</span><span className="font-semibold">{data.dailyDecision.todaySales.newLeads}</span></Link>
                  <Link href="/cold-emails" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Emails sent</span><span className="font-semibold">{data.dailyDecision.todaySales.emailsSent}</span></Link>
                  <Link href="/cold-emails?filter=positive" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Human replies</span><span className="font-semibold">{data.dailyDecision.todaySales.humanReplies}</span></Link>
                  <Link href="/follow-ups" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Follow-ups due</span><span className="font-semibold">{data.dailyDecision.todaySales.followUpsDue}</span></Link>
                  <Link href="/meetings" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Meetings booked</span><span className="font-semibold">{data.dailyDecision.todaySales.meetingsBooked}</span></Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Business Performance</CardTitle>
                  <CardDescription>Revenue, expenses &amp; conversion</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <Link href="/finance/revenue" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Monthly revenue</span><span className="font-semibold">{formatINR(data.dailyDecision.businessPerformance.monthlyRevenue)}</span></Link>
                  <Link href="/pipeline" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Expected revenue</span><span className="font-semibold">{formatINR(data.dailyDecision.businessPerformance.expectedRevenue)}</span></Link>
                  <Link href="/finance/expenses" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Monthly expenses</span><span className="font-semibold">{formatINR(data.dailyDecision.businessPerformance.monthlyExpenses)}</span></Link>
                  <Link href="/finance/profit" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Net profit</span><span className="font-semibold">{formatINR(data.dailyDecision.businessPerformance.netProfit)}</span></Link>
                  <Link href="/analytics" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Conversion rate</span><span className="font-semibold">{formatPercent(data.dailyDecision.businessPerformance.conversionRate)}</span></Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Attention Required</CardTitle>
                  <CardDescription>Items needing immediate action</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <Link href="/finance/pending" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Overdue payments</span><Badge variant={data.dailyDecision.attentionRequired.overduePayments > 0 ? "danger" : "secondary"}>{data.dailyDecision.attentionRequired.overduePayments}</Badge></Link>
                  <Link href="/quotations" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Pending quotations</span><Badge variant="secondary">{data.dailyDecision.attentionRequired.pendingQuotations}</Badge></Link>
                  <Link href="/projects" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Delayed projects</span><Badge variant={data.dailyDecision.attentionRequired.delayedProjects > 0 ? "danger" : "secondary"}>{data.dailyDecision.attentionRequired.delayedProjects}</Badge></Link>
                  <Link href="/studio" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Client approvals</span><Badge variant="secondary">{data.dailyDecision.attentionRequired.clientApprovals}</Badge></Link>
                  <Link href="/automation" className="flex justify-between py-1 hover:text-[#FF5C35]"><span>Failed automations</span><Badge variant={data.dailyDecision.attentionRequired.failedAutomations > 0 ? "danger" : "secondary"}>{data.dailyDecision.attentionRequired.failedAutomations}</Badge></Link>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Revenue Target, Period Comparison & Health */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {data.revenueTarget && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Monthly Revenue Target</CardTitle>
                  <CardDescription>
                    {formatINR(data.revenueTarget.collected)} / {formatINR(data.revenueTarget.target)} ({data.revenueTarget.achievementPct}%)
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="h-2.5 w-full rounded-full bg-[var(--muted)] overflow-hidden">
                    <div
                      className="h-full bg-[#FF5C35] transition-all"
                      style={{ width: `${Math.min(100, data.revenueTarget.achievementPct)}%` }}
                    />
                  </div>
                  {data.comparisons && (
                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-[var(--muted-foreground)]">
                      <div>Leads: <strong>{data.comparisons.leads.current}</strong> vs {data.comparisons.leads.previous}</div>
                      <div>Emails: <strong>{data.comparisons.emails.current}</strong> vs {data.comparisons.emails.previous}</div>
                      <div>Rev: <strong>{formatINR(data.comparisons.revenue.current)}</strong></div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {data.teamWorkload && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Weekly Team Workload</CardTitle>
                  <CardDescription>Open tasks &amp; active projects per member</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs">
                  {data.teamWorkload.length === 0 ? (
                    <p className="text-[var(--muted-foreground)]">No active team members.</p>
                  ) : (
                    data.teamWorkload.slice(0, 5).map((m) => (
                      <div key={m.id} className="flex items-center justify-between py-0.5">
                        <span className="truncate font-medium">{m.name}</span>
                        <span className="text-[11px] text-[var(--muted-foreground)]">
                          {m.openTasks} task(s){m.overdueTasks > 0 ? ` (${m.overdueTasks} overdue)` : ""} · {m.activeProjects} proj
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Integration Health &amp; Data Quality</CardTitle>
                <CardDescription>Connected systems &amp; completeness warnings</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {(data.integrationHealth ?? []).map((ih) => (
                    <Badge key={ih.provider} variant={ih.status === "connected" ? "success" : ih.status === "error" ? "danger" : "secondary"}>
                      {ih.label}: {ih.status}
                    </Badge>
                  ))}
                </div>
                {data.dataWarnings && (
                  <div className="text-[11px] text-[var(--muted-foreground)] pt-1 space-y-0.5">
                    <div>• Leads missing contact: <strong>{data.dataWarnings.leadsMissingContact}</strong></div>
                    <div>• Leads missing deal value: <strong>{data.dataWarnings.leadsMissingValue}</strong></div>
                    <div>• Projects missing deadline: <strong>{data.dataWarnings.projectsMissingDeadline}</strong></div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Today's Priorities Widget */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Today&apos;s Priorities</CardTitle>
            <CardDescription>Actionable items needing immediate attention across sales, quotations, invoices, and projects.</CardDescription>
          </div>
          <Link href="/jarvis">
            <Button variant="outline" size="sm">Ask Jarvis Briefing <ArrowRight className="h-3.5 w-3.5" /></Button>
          </Link>
        </CardHeader>
        <CardContent>
          {disconnected ? (
            <EmptyState
              icon={Database}
              title="Connect Supabase to view real-time priorities"
              description="No placeholder leads or synthetic metrics are shown while disconnected."
              action={<Link href="/setup"><Button size="sm">Configure Supabase</Button></Link>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
              <div className="rounded-lg border border-[var(--border)] p-3 space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>Hot / Urgent Leads</span>
                  <Badge variant="default">{data.priorities.urgentLeads.length}</Badge>
                </div>
                {data.priorities.urgentLeads.length === 0 ? <p className="text-[var(--muted-foreground)]">None right now.</p> :
                  data.priorities.urgentLeads.map((l) => (
                    <Link key={l.id} href={`/leads?q=${encodeURIComponent(l.business_name)}`} className="block truncate hover:text-[#FF5C35]">
                      • {l.business_name} ({l.lead_score}/100)
                    </Link>
                  ))}
              </div>
              <div className="rounded-lg border border-[var(--border)] p-3 space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>Overdue Follow-ups</span>
                  <Badge variant="danger">{data.priorities.overdueFollowUps.length}</Badge>
                </div>
                {data.priorities.overdueFollowUps.length === 0 ? <p className="text-[var(--muted-foreground)]">No overdue follow-ups.</p> :
                  data.priorities.overdueFollowUps.map((f) => (
                    <Link key={f.id} href="/follow-ups?view=overdue" className="block truncate hover:text-[#FF5C35]">
                      • {f.title} ({formatDateIN(f.due_at)})
                    </Link>
                  ))}
              </div>
              <div className="rounded-lg border border-[var(--border)] p-3 space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>Pending Quotes &amp; Unpaid Invoices</span>
                  <Badge variant="warning">{data.priorities.pendingQuotations.length + data.priorities.unpaidInvoices.length}</Badge>
                </div>
                {data.priorities.pendingQuotations.slice(0, 2).map((q) => (
                  <Link key={q.id} href="/quotations" className="block truncate hover:text-[#FF5C35]">
                    • Quote {q.quotation_number} ({formatINR(q.grand_total)})
                  </Link>
                ))}
                {data.priorities.unpaidInvoices.slice(0, 2).map((i) => (
                  <Link key={i.id} href="/finance/pending" className="block truncate hover:text-[#FF5C35]">
                    • Inv {i.invoice_number} ({formatINR(i.balance_due)} due)
                  </Link>
                ))}
                {data.priorities.pendingQuotations.length + data.priorities.unpaidInvoices.length === 0 && (
                  <p className="text-[var(--muted-foreground)]">All clear.</p>
                )}
              </div>
              <div className="rounded-lg border border-[var(--border)] p-3 space-y-2">
                <div className="flex items-center justify-between font-semibold">
                  <span>Meetings &amp; Deadlines</span>
                  <Badge variant="info">{data.priorities.upcomingMeetings.length + data.priorities.projectDeadlines.length}</Badge>
                </div>
                {data.priorities.upcomingMeetings.slice(0, 2).map((m) => (
                  <Link key={m.id} href="/meetings" className="block truncate hover:text-[#FF5C35]">
                    • {m.title} ({formatDateIN(m.start_at)})
                  </Link>
                ))}
                {data.priorities.projectDeadlines.slice(0, 2).map((p) => (
                  <Link key={p.id} href="/projects" className="block truncate hover:text-[#FF5C35]">
                    • {p.name} (due {formatDateIN(p.deadline)})
                  </Link>
                ))}
                {data.priorities.upcomingMeetings.length + data.priorities.projectDeadlines.length === 0 && (
                  <p className="text-[var(--muted-foreground)]">No upcoming items.</p>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 9 Analytical Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle>Daily Lead Generation</CardTitle></CardHeader>
          <CardContent>
            {data.charts.dailyLeads.length === 0 ? renderChartEmpty("No leads recorded in selected date range.") : (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={data.charts.dailyLeads}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#FF5C35" fill="#FF5C35" fillOpacity={0.18} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Email Performance</CardTitle></CardHeader>
          <CardContent>
            {data.charts.emailPerformance.length === 0 ? renderChartEmpty("No email activity logged in selected date range.") : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.charts.emailPerformance}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="sent" fill="#18181B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="replied" fill="#FF5C35" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="bounced" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Monthly Collected Revenue (INR)</CardTitle></CardHeader>
          <CardContent>
            {data.charts.monthlyRevenue.length === 0 ? renderChartEmpty("No recorded payments yet.") : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.charts.monthlyRevenue}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Bar dataKey="revenue" fill="#16A34A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Sales Funnel</CardTitle></CardHeader>
          <CardContent>
            {data.charts.salesFunnel.every((s) => s.count === 0) ? renderChartEmpty("Add leads to populate pipeline funnel.") : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.charts.salesFunnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="stage" width={110} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#FF5C35" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Lead Sources</CardTitle></CardHeader>
          <CardContent>
            {data.charts.leadSources.length === 0 ? renderChartEmpty("No lead source data yet.") : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={data.charts.leadSources} dataKey="value" nameKey="name" outerRadius={80} label>
                    {data.charts.leadSources.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Won vs Lost Opportunities</CardTitle></CardHeader>
          <CardContent>
            {data.charts.wonVsLost.every((w) => w.value === 0) ? renderChartEmpty("No closed won/lost deals yet.") : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={data.charts.wonVsLost} dataKey="value" nameKey="name" outerRadius={80} label>
                    <Cell fill="#16A34A" />
                    <Cell fill="#DC2626" />
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>City-wise Conversion</CardTitle></CardHeader>
          <CardContent>
            {data.charts.cityConversion.length === 0 ? renderChartEmpty("No city records yet.") : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.charts.cityConversion}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="total" name="Total Leads" fill="#18181B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="won" name="Won" fill="#FF5C35" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Industry-wise Conversion</CardTitle></CardHeader>
          <CardContent>
            {data.charts.industryConversion.length === 0 ? renderChartEmpty("No industry records yet.") : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.charts.industryConversion}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="total" name="Total Leads" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="won" name="Won" fill="#16A34A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Service-wise Project Value (INR)</CardTitle></CardHeader>
          <CardContent>
            {data.charts.serviceRevenue.length === 0 ? renderChartEmpty("Create projects to track service-wise value.") : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.charts.serviceRevenue}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="service" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Bar dataKey="revenue" fill="#FF5C35" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
