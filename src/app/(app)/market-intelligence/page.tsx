"use client";

import * as React from "react";
import { TrendingUp } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatINR } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface MarketResp {
  locations: Array<{ id: string; city: string; priority: string }>;
  leads: Array<{ id: string; city: string | null; industry: string | null; status: string; estimated_value: number }>;
  emails: Array<{ lead_id: string | null; direction: string; status: string }>;
}

export default function MarketIntelligencePage() {
  const [data, setData] = React.useState<MarketResp | null>(null);
  React.useEffect(() => {
    apiFetch<MarketResp>("/api/market-intelligence").then((r) => setData(r.data));
  }, []);

  const rows = React.useMemo(() => {
    if (!data) return [];
    const map = new Map<string, { key: string; city: string; industry: string; prospects: number; contacted: number; positive: number; won: number; revenue: number }>();
    const contactedSet = new Set(data.emails.filter((e) => e.direction === "outbound" && e.lead_id).map((e) => e.lead_id));
    const positiveSet = new Set(data.emails.filter((e) => e.status === "positive_reply" && e.lead_id).map((e) => e.lead_id));

    for (const l of data.leads) {
      const city = l.city || "Unspecified";
      const industry = l.industry || "Unspecified";
      const key = `${city}__${industry}`;
      const cur = map.get(key) ?? { key, city, industry, prospects: 0, contacted: 0, positive: 0, won: 0, revenue: 0 };
      cur.prospects += 1;
      if (contactedSet.has(l.id)) cur.contacted += 1;
      if (positiveSet.has(l.id)) cur.positive += 1;
      if (l.status === "won") { cur.won += 1; cur.revenue += Number(l.estimated_value || 0); }
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.prospects - a.prospects);
  }, [data]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Market Intelligence"
        description="Compares actual campaign performance across Chennai, Coimbatore, Tiruppur, Karur, and custom locations. Low competition is never assumed to mean high conversion."
      />
      {rows.length === 0 ? (
        <EmptyState icon={TrendingUp} title="Insufficient market data" description="Add leads and record outreach activity to compare city × industry reply rates, closed deals, and actual revenue." />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Location × Industry Opportunity Matrix</CardTitle>
            <CardDescription>Rows with fewer than 10 contacted prospects display an insufficient-data badge.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-y border-[var(--border)] bg-[var(--surface)]">
                <tr><th className="p-3">City</th><th className="p-3">Industry</th><th className="p-3">Prospects</th><th className="p-3">Contacted</th><th className="p-3">Positive Rate</th><th className="p-3">Won</th><th className="p-3 text-right">Won Value</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td className="p-3 font-medium">{r.city}</td>
                    <td className="p-3">{r.industry}</td>
                    <td className="p-3">{r.prospects}</td>
                    <td className="p-3">{r.contacted}</td>
                    <td className="p-3">
                      {r.contacted < 10 ? <Badge variant="warning">Insufficient data (n={r.contacted})</Badge> : `${((r.positive / r.contacted) * 100).toFixed(1)}%`}
                    </td>
                    <td className="p-3">{r.won}</td>
                    <td className="p-3 text-right tabular-nums">{formatINR(r.revenue)}</td>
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
