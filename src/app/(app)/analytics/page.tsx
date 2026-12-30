"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { exportGenericTablePDF } from "@/lib/pdf";
import { formatINR, formatPercent } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface AnalyticsPayload {
  summary: { totalLeads: number; uniqueContacted: number; uniquePositive: number; uniqueMeetings: number; quotationsSent: number; quotationsAccepted: number; clientsAcquired: number; revenueCollected: number; whiteLabelLeads: number; lostCount: number };
  rates: { positiveReplyRate: number | null; meetingRate: number | null; clientConversionRate: number | null; quotationAcceptanceRate: number | null; sampleSizes: { contacted: number; quotationsSent: number }; insufficientContactData: boolean; insufficientQuoteData: boolean };
  byCity: Array<{ name: string; leads: number; won: number; value: number }>;
  byIndustry: Array<{ name: string; leads: number; won: number; value: number }>;
}

export default function AnalyticsPage() {
  const [data, setData] = React.useState<AnalyticsPayload | null>(null);
  React.useEffect(() => {
    apiFetch<AnalyticsPayload>("/api/analytics").then((r) => setData(r.data));
  }, []);

  const r = data?.rates;
  const s = data?.summary;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics and Reports"
        description="Honest KPI calculations using unique prospects, explicit formulas, sample sizes, and safe zero-denominator handling."
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={!data}
            onClick={() => data && exportGenericTablePDF(
              "Two Pencils OS — City Performance Report",
              `Sample contacted: ${data.rates.sampleSizes.contacted}`,
              ["City", "Leads", "Won", "Won Value (INR)"],
              data.byCity.map((c) => [c.name, String(c.leads), String(c.won), formatINR(c.value)]),
              "two-pencils-analytics-report.pdf"
            )}
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Positive Reply Rate" value={formatPercent(r?.positiveReplyRate)} subtext={`n=${r?.sampleSizes.contacted ?? 0} unique contacted`} accent />
        <StatCard label="Meeting Booking Rate" value={formatPercent(r?.meetingRate)} subtext={`n=${r?.sampleSizes.contacted ?? 0} unique contacted`} />
        <StatCard label="Client Conversion Rate" value={formatPercent(r?.clientConversionRate)} subtext={`Won / unique contacted`} />
        <StatCard label="Quotation Acceptance" value={formatPercent(r?.quotationAcceptanceRate)} subtext={`n=${r?.sampleSizes.quotationsSent ?? 0} quotes sent`} />
      </div>

      {(r?.insufficientContactData || r?.insufficientQuoteData) && (
        <Badge variant="warning">Insufficient sample size for statistical confidence — keep collecting verified campaign data before drawing conclusions.</Badge>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Formula Definitions</CardTitle>
          <CardDescription>Zero denominators safely render as “—” instead of NaN or 0%.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-[var(--muted-foreground)]">
          <div><strong className="text-[var(--foreground)]">Positive Reply Rate</strong> = Unique positive replies ÷ Unique contacted prospects</div>
          <div><strong className="text-[var(--foreground)]">Meeting Rate</strong> = Unique prospects booking meetings ÷ Unique contacted prospects</div>
          <div><strong className="text-[var(--foreground)]">Client Conversion Rate</strong> = Won clients ÷ Unique contacted prospects</div>
          <div><strong className="text-[var(--foreground)]">Quotation Acceptance Rate</strong> = Accepted quotations ÷ Quotations sent</div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle>By City (Sample: {s?.totalLeads ?? 0})</CardTitle></CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs text-left">
              <thead className="border-y border-[var(--border)] bg-[var(--surface)]"><tr><th className="p-3">City</th><th className="p-3">Leads</th><th className="p-3">Won</th><th className="p-3 text-right">Won Value</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(data?.byCity ?? []).map((c) => (
                  <tr key={c.name}><td className="p-3 font-medium">{c.name}</td><td className="p-3">{c.leads}</td><td className="p-3">{c.won}</td><td className="p-3 text-right tabular-nums">{formatINR(c.value)}</td></tr>
                ))}
                {!data?.byCity.length && <tr><td colSpan={4} className="p-4 text-center text-[var(--muted-foreground)]">No data yet.</td></tr>}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>By Industry (Sample: {s?.totalLeads ?? 0})</CardTitle></CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs text-left">
              <thead className="border-y border-[var(--border)] bg-[var(--surface)]"><tr><th className="p-3">Industry</th><th className="p-3">Leads</th><th className="p-3">Won</th><th className="p-3 text-right">Won Value</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(data?.byIndustry ?? []).map((i) => (
                  <tr key={i.name}><td className="p-3 font-medium">{i.name}</td><td className="p-3">{i.leads}</td><td className="p-3">{i.won}</td><td className="p-3 text-right tabular-nums">{formatINR(i.value)}</td></tr>
                ))}
                {!data?.byIndustry.length && <tr><td colSpan={4} className="p-4 text-center text-[var(--muted-foreground)]">No data yet.</td></tr>}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
