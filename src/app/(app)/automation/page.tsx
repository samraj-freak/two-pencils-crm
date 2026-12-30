"use client";

import * as React from "react";
import { toast } from "sonner";
import { Cpu, RefreshCw, ShieldAlert, Webhook } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateTimeIN } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AutomationPayload {
  integrations: Array<{ id: string; provider: string; display_name: string; status: string; account_email: string | null; last_synced_at: string | null; last_error: string | null }>;
  runs: Array<{ id: string; automation_name: string; connected_system: string; verification_level: string; status: string; records_processed: number; records_succeeded: number; records_failed: number; error_message: string | null; started_at: string }>;
  webhookEvents: Array<{ id: string; endpoint: string; status: string; signature_valid: boolean; error_message: string | null; created_at: string }>;
  reconciliationCounts: { gmail_confirmed: number; imported: number; webhook_reported: number; manual: number; unverified: number };
}

const WEBHOOK_ENDPOINTS = [
  "POST /api/webhooks/leads",
  "POST /api/webhooks/email-sent",
  "POST /api/webhooks/email-replied",
  "POST /api/webhooks/email-bounced",
  "POST /api/webhooks/meeting",
  "POST /api/webhooks/follow-up",
  "POST /api/webhooks/automation-status",
];

export default function AutomationCentrePage() {
  const [data, setData] = React.useState<AutomationPayload | null>(null);

  const load = React.useCallback(async () => {
    const res = await apiFetch<AutomationPayload>("/api/automation");
    setData(res.data);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const triggerGmailSync = async () => {
    const res = await apiFetch<{ fetched: number; synced: number }>("/api/integrations/google/sync", { method: "POST" });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Gmail reconciled: ${res.data?.synced ?? 0} message(s).`);
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Jarvis Automation Centre"
        description="Monitor connected integrations, Gmail reconciliation, authenticated webhooks, and ChatGPT Outreach Sync. Never fabricates successful runs."
        actions={<Button size="sm" variant="outline" onClick={load}><RefreshCw className="h-3.5 w-3.5" /> Refresh</Button>}
      />

      <Tabs defaultValue="chatgpt">
        <TabsList>
          <TabsTrigger value="chatgpt">ChatGPT Outreach Sync</TabsTrigger>
          <TabsTrigger value="runs">Automation Runs</TabsTrigger>
          <TabsTrigger value="webhooks">Webhook Endpoints &amp; Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="chatgpt" className="space-y-4">
          <Card className="border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20">
            <CardContent className="p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4" /> ChatGPT Scheduled Task Visibility Limitation</div>
              <p>
                OpenAI ChatGPT scheduled tasks are <strong>not directly readable via a public API</strong>. This CRM reconciles real outreach activity using <strong>Gmail API</strong>, shared Google Sheets / Excel imports, and authenticated webhooks. Internal ChatGPT execution status is never simulated.
              </p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Gmail Confirmed</div><div className="text-xl font-semibold text-emerald-600 mt-1">{data?.reconciliationCounts.gmail_confirmed ?? 0}</div></CardContent></Card>
            <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Webhook Reported</div><div className="text-xl font-semibold text-blue-600 mt-1">{data?.reconciliationCounts.webhook_reported ?? 0}</div></CardContent></Card>
            <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Imported</div><div className="text-xl font-semibold mt-1">{data?.reconciliationCounts.imported ?? 0}</div></CardContent></Card>
            <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Manual Logged</div><div className="text-xl font-semibold mt-1">{data?.reconciliationCounts.manual ?? 0}</div></CardContent></Card>
            <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Unverified</div><div className="text-xl font-semibold text-amber-600 mt-1">{data?.reconciliationCounts.unverified ?? 0}</div></CardContent></Card>
          </div>

          <Button size="sm" onClick={triggerGmailSync}><RefreshCw className="h-3.5 w-3.5" /> Run Gmail Reconciliation Now</Button>
        </TabsContent>

        <TabsContent value="runs">
          {(data?.runs ?? []).length === 0 ? (
            <EmptyState icon={Cpu} title="No automation runs recorded yet" description="Real sync runs from Gmail, Excel imports, or n8n webhooks will appear here with exact processed/succeeded/failed counts." />
          ) : (
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]">
                    <tr><th className="p-3">Automation</th><th className="p-3">System</th><th className="p-3">Verification</th><th className="p-3">Status</th><th className="p-3">Processed</th><th className="p-3">Started</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {data!.runs.map((r) => (
                      <tr key={r.id}>
                        <td className="p-3 font-medium">{r.automation_name}</td>
                        <td className="p-3">{r.connected_system}</td>
                        <td className="p-3"><Badge variant="outline">{r.verification_level}</Badge></td>
                        <td className="p-3"><Badge variant={r.status === "success" ? "success" : r.status === "failed" ? "danger" : "warning"}>{r.status}</Badge></td>
                        <td className="p-3 tabular-nums">{r.records_succeeded}/{r.records_processed} ({r.records_failed} fail)</td>
                        <td className="p-3 text-[var(--muted-foreground)]">{formatDateTimeIN(r.started_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="webhooks" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Webhook className="h-4 w-4 text-[#FF5C35]" /> Authenticated Webhook Endpoints</CardTitle>
              <CardDescription>Send header <code>X-TwoPencils-Webhook-Secret: &lt;WEBHOOK_SECRET&gt;</code> (plus optional <code>X-Signature-256</code> HMAC-SHA256).</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {WEBHOOK_ENDPOINTS.map((ep) => (
                <div key={ep} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[11px]">{ep}</div>
              ))}
            </CardContent>
          </Card>
          {(data?.webhookEvents ?? []).length === 0 ? (
            <EmptyState icon={Webhook} title="No webhook events received" description="Incoming n8n or external sync webhook deliveries are logged here with idempotency deduplication." />
          ) : (
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[var(--border)] bg-[var(--surface)]"><tr><th className="p-3">Endpoint</th><th className="p-3">Status</th><th className="p-3">Error</th><th className="p-3">Received</th></tr></thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {data!.webhookEvents.map((e) => (
                      <tr key={e.id}>
                        <td className="p-3 font-mono">{e.endpoint}</td>
                        <td className="p-3"><Badge variant={e.status === "processed" ? "success" : e.status === "failed" ? "danger" : "warning"}>{e.status}</Badge></td>
                        <td className="p-3 text-red-600">{e.error_message || "—"}</td>
                        <td className="p-3 text-[var(--muted-foreground)]">{formatDateTimeIN(e.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
