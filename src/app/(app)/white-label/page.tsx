"use client";

import * as React from "react";
import Link from "next/link";
import { Handshake, Plus } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import type { Lead } from "@/lib/types";
import { formatINR } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function WhiteLabelPage() {
  const [leads, setLeads] = React.useState<Lead[]>([]);
  React.useEffect(() => {
    apiFetch<{ leads: Lead[] }>("/api/leads?white_label=true").then((r) => setLeads(r.data?.leads ?? []));
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="White-Label Agency Outreach"
        description="Separate daily outreach lane for branding, digital marketing, web dev & creative agencies (2–50 employees). Target: 5/day."
        actions={<Link href="/leads"><Button size="sm"><Plus className="h-3.5 w-3.5" /> Add Agency Target</Button></Link>}
      />
      {leads.length === 0 ? (
        <EmptyState icon={Handshake} title="No white-label agency targets yet" description="Mark any agency lead as White-Label in All Leads or Lead Finder to manage partner outreach separately." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {leads.map((l) => (
            <Card key={l.id}>
              <CardContent className="p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{l.business_name}</span>
                  <Badge variant="info">{l.status.replaceAll("_", " ")}</Badge>
                </div>
                <div className="text-[var(--muted-foreground)]">{l.contact_person || "—"} · {l.city || "—"}</div>
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                  <span>Score: <strong>{l.lead_score}/100</strong></span>
                  <span className="font-semibold tabular-nums">{formatINR(l.estimated_value)}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
