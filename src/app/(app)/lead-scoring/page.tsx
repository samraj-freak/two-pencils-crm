"use client";

import * as React from "react";
import { toast } from "sonner";
import { Gauge, Save } from "lucide-react";
import { DEFAULT_SCORING_RULES } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";

const LABELS: Record<keyof typeof DEFAULT_SCORING_RULES, string> = {
  verified_service_requirement: "Verified service requirement",
  relevant_business_opportunity: "Relevant business opportunity",
  verified_decision_maker: "Verified decision-maker contact",
  expansion_or_buying_signal: "Business expansion or active buying signal",
  budget_compatibility: "Budget compatibility evidence",
  service_portfolio_relevance: "Service and portfolio relevance",
  positive_email_engagement: "Positive email engagement",
};

export default function LeadScoringPage() {
  const [rules, setRules] = React.useState(DEFAULT_SCORING_RULES);

  React.useEffect(() => {
    apiFetch<{ settings: { lead_scoring_rules?: typeof DEFAULT_SCORING_RULES } }>("/api/settings").then((r) => {
      if (r.data?.settings?.lead_scoring_rules) setRules(r.data.settings.lead_scoring_rules);
    });
  }, []);

  const total = Object.values(rules).reduce((s, v) => s + Number(v || 0), 0);

  const save = async () => {
    const res = await apiFetch("/api/settings", {
      method: "PATCH",
      body: JSON.stringify({ settingKey: "lead_scoring_rules", settingValue: rules }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Scoring weights saved.");
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title="Intelligent Lead Scoring"
        description="Editable rule-based prioritisation rubric out of 100. Not presented as a guaranteed conversion probability."
        actions={<Button size="sm" onClick={save}><Save className="h-3.5 w-3.5" /> Save Rules</Button>}
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2"><Gauge className="h-4 w-4 text-[#FF5C35]" /> Scoring Weights</CardTitle>
            <CardDescription>Total weight: {total} points (normalised to 0–100 automatically)</CardDescription>
          </div>
          <Badge variant={total === 100 ? "success" : "warning"}>Total: {total}</Badge>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {(Object.keys(LABELS) as Array<keyof typeof DEFAULT_SCORING_RULES>).map((key) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <Label className="flex-1">{LABELS[key]}</Label>
              <Input
                type="number"
                min="0"
                max="100"
                className="w-24 h-8 text-right tabular-nums"
                value={rules[key]}
                onChange={(e) => setRules({ ...rules, [key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Classification Tiers</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-xs">
          <Badge variant="default">80–100: Hot</Badge>
          <Badge variant="warning">60–79: Warm</Badge>
          <Badge variant="info">40–59: Potential</Badge>
          <Badge variant="outline">0–39: Low Priority</Badge>
        </CardContent>
      </Card>
    </div>
  );
}
