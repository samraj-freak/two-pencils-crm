"use client";

import * as React from "react";
import { toast } from "sonner";
import { Globe, Download, Loader2, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { exportWebsiteAuditPDF } from "@/lib/pdf";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface AuditResult {
  url: string;
  final_url?: string;
  audit_score: number;
  summary: string;
  checks: Array<{ name: string; status: string; evidence: string }>;
  recommended_services: string[];
  unavailable_checks: string[];
  audited_at: string;
}

export default function WebsiteAuditPage() {
  const [url, setUrl] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<AuditResult | null>(null);
  const [history, setHistory] = React.useState<AuditResult[]>([]);

  React.useEffect(() => {
    apiFetch<{ audits: AuditResult[] }>("/api/website-audit").then((r) => setHistory(r.data?.audits ?? []));
  }, []);

  const runAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);
    const res = await apiFetch<{ audit: AuditResult }>("/api/website-audit", {
      method: "POST",
      body: JSON.stringify({ url }),
    });
    setLoading(false);
    if (res.error) { toast.error(res.error); return; }
    if (res.data?.audit) {
      setResult(res.data.audit);
      setHistory((h) => [res.data!.audit, ...h]);
      toast.success(`Audit complete: ${res.data.audit.audit_score}/100`);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Website Audit Generator"
        description="Safe, read-only public HTML & SEO inspection with SSRF protection. Honestly discloses unavailable checks."
        badge={<Badge variant="success"><ShieldCheck className="h-3 w-3" /> SSRF-Protected</Badge>}
      />

      <Card>
        <CardContent className="p-4">
          <form onSubmit={runAudit} className="flex flex-col sm:flex-row gap-2.5">
            <Input
              placeholder="Enter public prospect website (e.g. https://www.twopencils.design)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
              Run Audit
            </Button>
          </form>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>{result.final_url || result.url}</CardTitle>
              <CardDescription>{result.summary}</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={result.audit_score >= 75 ? "success" : result.audit_score >= 50 ? "warning" : "danger"} className="text-sm px-2.5 py-1">
                {result.audit_score}/100
              </Badge>
              <Button size="sm" variant="outline" onClick={() => exportWebsiteAuditPDF(result)}>
                <Download className="h-3.5 w-3.5" /> PDF
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {result.checks.map((c) => (
                <div key={c.name} className="rounded-lg border border-[var(--border)] p-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-[var(--muted-foreground)] mt-0.5">{c.evidence}</div>
                  </div>
                  <Badge variant={c.status === "pass" ? "success" : c.status === "fail" ? "danger" : c.status === "warning" ? "warning" : "outline"}>
                    {c.status}
                  </Badge>
                </div>
              ))}
            </div>
            {result.recommended_services.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold">Suggested Two Pencils Services:</span>
                {result.recommended_services.map((s) => <Badge key={s} variant="default">{s}</Badge>)}
              </div>
            )}
            {result.unavailable_checks.length > 0 && (
              <div className="rounded-lg bg-[var(--surface)] border border-dashed border-[var(--border)] p-3 text-[11px] text-[var(--muted-foreground)]">
                <strong>Unavailable Checks (not fabricated):</strong> {result.unavailable_checks.join(" · ")}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!result && history.length === 0 && (
        <EmptyState icon={Globe} title="No audits run yet" description="Enter a prospect's public website URL above to generate a client-facing PDF audit report." />
      )}
    </div>
  );
}
