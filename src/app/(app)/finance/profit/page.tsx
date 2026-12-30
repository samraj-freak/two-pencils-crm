"use client";

import * as React from "react";
import { PieChart, TrendingUp, CreditCard, Wallet } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatINR } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface Summary { collectedRevenue: number; projectCosts: number; totalExpenses: number; grossProfit: number; netProfit: number; recurringMonthlyRevenue: number }

export default function ProfitPage() {
  const [s, setS] = React.useState<Summary>({ collectedRevenue: 0, projectCosts: 0, totalExpenses: 0, grossProfit: 0, netProfit: 0, recurringMonthlyRevenue: 0 });
  React.useEffect(() => {
    apiFetch<{ summary: Summary }>("/api/expenses").then((r) => { if (r.data?.summary) setS(r.data.summary); });
  }, []);

  const margin = s.collectedRevenue > 0 ? ((s.netProfit / s.collectedRevenue) * 100).toFixed(1) : "—";

  return (
    <div className="space-y-5">
      <PageHeader title="Profit Overview" description="Calculated strictly from collected payments minus recorded expenses (no projected pipeline mixed in)." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Collected Revenue" value={formatINR(s.collectedRevenue)} icon={Wallet} />
        <StatCard label="Total Expenses" value={formatINR(s.totalExpenses)} icon={CreditCard} />
        <StatCard label="Gross Profit" value={formatINR(s.grossProfit)} subtext="After freelancer/project costs" icon={TrendingUp} />
        <StatCard label="Net Profit" value={formatINR(s.netProfit)} subtext={`Margin: ${margin}${margin === "—" ? "" : "%"}`} icon={PieChart} accent />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Recurring Monthly Revenue (MRR)</CardTitle>
          <CardDescription>Sum of active recurring monthly invoices (excluding cancelled).</CardDescription>
        </CardHeader>
        <CardContent className="text-2xl font-semibold tabular-nums">{formatINR(s.recurringMonthlyRevenue)}</CardContent>
      </Card>
    </div>
  );
}
