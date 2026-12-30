"use client";

import * as React from "react";
import { IndianRupee, TrendingUp, AlertCircle, Repeat } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatINR } from "@/lib/utils";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface FinanceResp {
  summary: { collectedRevenue: number; invoicedRevenue: number; outstandingPayments: number; projectedPipeline: number; recurringMonthlyRevenue: number };
  payments: Array<{ id: string; receipt_number: string; amount: number; payment_date: string; payment_method: string; invoices?: { invoice_number: string; recipient_name: string } | null }>;
}

export default function RevenuePage() {
  const [data, setData] = React.useState<FinanceResp | null>(null);
  React.useEffect(() => {
    apiFetch<FinanceResp>("/api/expenses").then((r) => setData(r.data));
  }, []);
  const s = data?.summary;

  return (
    <div className="space-y-5">
      <PageHeader title="Revenue Overview" description="Collected revenue, invoiced revenue, and projected pipeline are strictly separated." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Collected Revenue" value={formatINR(s?.collectedRevenue ?? 0)} icon={IndianRupee} accent />
        <StatCard label="Invoiced Revenue" value={formatINR(s?.invoicedRevenue ?? 0)} icon={TrendingUp} />
        <StatCard label="Outstanding Receivables" value={formatINR(s?.outstandingPayments ?? 0)} icon={AlertCircle} />
        <StatCard label="Projected Pipeline" value={formatINR(s?.projectedPipeline ?? 0)} subtext="Not realised revenue" icon={Repeat} />
      </div>
      {(data?.payments ?? []).length === 0 ? (
        <EmptyState icon={IndianRupee} title="No collected payments yet" description="Record invoice payments to build verified monthly and annual revenue totals." />
      ) : (
        <Card>
          <CardHeader><CardTitle>Payment Ledger</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-y border-[var(--border)] bg-[var(--surface)]"><tr><th className="p-3">Receipt</th><th className="p-3">Invoice</th><th className="p-3">Client</th><th className="p-3">Date</th><th className="p-3 text-right">Amount</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data!.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="p-3 font-medium">{p.receipt_number}</td>
                    <td className="p-3">{p.invoices?.invoice_number || "—"}</td>
                    <td className="p-3">{p.invoices?.recipient_name || "—"}</td>
                    <td className="p-3">{formatDateIN(p.payment_date)}</td>
                    <td className="p-3 text-right font-semibold tabular-nums">{formatINR(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
