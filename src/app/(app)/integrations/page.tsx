"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plug, ExternalLink, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateTimeIN } from "@/lib/utils";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface IntRow {
  id: string;
  provider: string;
  display_name: string;
  status: string;
  account_email: string | null;
  last_synced_at: string | null;
  last_error: string | null;
}

function IntegrationsContent() {
  const searchParams = useSearchParams();
  const [integrations, setIntegrations] = React.useState<IntRow[]>([]);
  const [syncing, setSyncing] = React.useState(false);
  const [verifying, setVerifying] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ integrations: IntRow[] }>("/api/automation");
    setIntegrations(res.data?.integrations ?? []);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    const googleStatus = searchParams.get("google");
    if (googleStatus === "connected") {
      const email = searchParams.get("email");
      toast.success(`Google OAuth connected${email ? ` (${email})` : ""}. Gmail is in tracking-only safe mode.`);
    } else if (googleStatus === "error") {
      const reason = searchParams.get("reason") || "OAuth failed";
      toast.error(`Google OAuth error: ${reason}`);
    }
  }, [searchParams]);

  const connectGoogle = async () => {
    const res = await apiFetch<{ authUrl: string }>("/api/integrations/google/auth");
    if (res.error || !res.data?.authUrl) {
      toast.error(res.error || "Google OAuth environment variables are not configured.");
      return;
    }
    window.location.href = res.data.authUrl;
  };

  const syncGmail = async () => {
    setSyncing(true);
    const res = await apiFetch<{ fetched: number; synced: number; skipped: number }>("/api/integrations/google/sync", {
      method: "POST",
    });
    setSyncing(false);
    await load();
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Gmail synced: ${res.data?.synced ?? 0} new, ${res.data?.skipped ?? 0} already tracked.`);
  };

  const verifyProvider = async (provider: "ai_provider" | "whatsapp_business") => {
    setVerifying(provider);
    const res = await apiFetch<{ ok: boolean; message: string }>("/api/integrations/verify", {
      method: "POST",
      body: JSON.stringify({ provider }),
    });
    setVerifying(null);
    if (res.error) {
      toast.error(res.error);
      load();
      return;
    }
    if (res.data?.ok) {
      toast.success(res.data.message);
    } else {
      toast.error(res.data?.message || "Verification failed.");
    }
    load();
  };

  const googleIntegration = integrations.find((i) => i.provider === "gmail" && i.account_email);
  const isGoogleConnected = googleIntegration?.status === "connected" || googleIntegration?.status === "tracking_only";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Integration Settings"
        description="Connect Gmail, Google Calendar, Google Sheets, n8n webhooks, WhatsApp, and optional AI providers. Credentials remain strictly server-side."
        badge={
          isGoogleConnected ? (
            <Badge variant="success">Google Connected ({googleIntegration?.account_email})</Badge>
          ) : googleIntegration?.status === "error" ? <Badge variant="danger">Gmail sync failed</Badge> : undefined
        }
        actions={
          <div className="flex gap-2">
            <Link href="/setup"><Button variant="outline" size="sm">Environment Diagnostics</Button></Link>
            <Button
              size="sm"
              variant={isGoogleConnected ? "outline" : "default"}
              onClick={connectGoogle}
            >
              <Plug className="h-3.5 w-3.5" />
              {googleIntegration ? "Reconnect Google" : "Connect Google OAuth"}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(integrations.length > 0 ? integrations : [
          { id: "gmail", provider: "gmail", display_name: "Gmail API", status: "disconnected", account_email: null, last_synced_at: null, last_error: null },
          { id: "cal", provider: "google_calendar", display_name: "Google Calendar API", status: "disconnected", account_email: null, last_synced_at: null, last_error: null },
          { id: "sheets", provider: "google_sheets", display_name: "Google Sheets API", status: "disconnected", account_email: null, last_synced_at: null, last_error: null },
          { id: "n8n", provider: "n8n", display_name: "n8n Webhooks", status: "disconnected", account_email: null, last_synced_at: null, last_error: null },
          { id: "chatgpt", provider: "chatgpt_sync", display_name: "ChatGPT Outreach Sync", status: "tracking_only", account_email: null, last_synced_at: null, last_error: null },
          { id: "wa", provider: "whatsapp_business", display_name: "WhatsApp Click-to-Chat / Business API", status: "disconnected", account_email: null, last_synced_at: null, last_error: null },
          { id: "ai", provider: "ai_provider", display_name: "Optional AI Provider (Jarvis)", status: "disconnected", account_email: null, last_synced_at: null, last_error: null },
        ]).map((it) => (
          <Card key={it.id}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle>{it.display_name}</CardTitle>
                <CardDescription>{it.account_email ? `Account: ${it.account_email}` : "Not connected"}</CardDescription>
              </div>
              <Badge variant={it.status === "connected" ? "success" : it.status === "tracking_only" ? "warning" : it.status === "error" ? "danger" : "outline"}>
                {it.status.replaceAll("_", " ")}
              </Badge>
            </CardHeader>
            <CardContent className="text-xs text-[var(--muted-foreground)] space-y-2">
              {it.last_synced_at && <div>Last synced: {formatDateTimeIN(it.last_synced_at)}</div>}
              {it.last_error && <div className="text-red-600">{it.last_error}</div>}
              {it.provider === "gmail" && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={load}><RefreshCw className="h-3 w-3" /> Check Status</Button>
                  <Button size="sm" onClick={syncGmail} disabled={syncing}>
                    <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} /> Sync Gmail Now
                  </Button>
                </div>
              )}
              {it.provider === "whatsapp_business" && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => verifyProvider("whatsapp_business")}
                    disabled={verifying === "whatsapp_business"}
                  >
                    <RefreshCw className={`h-3 w-3 ${verifying === "whatsapp_business" ? "animate-spin" : ""}`} /> Verify API
                  </Button>
                  <a href="https://wa.me/919962276768" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#FF5C35] hover:underline">
                    Test click-to-chat (+91 9962276768) <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
              {it.provider === "ai_provider" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => verifyProvider("ai_provider")}
                  disabled={verifying === "ai_provider"}
                >
                  <RefreshCw className={`h-3 w-3 ${verifying === "ai_provider" ? "animate-spin" : ""}`} /> Verify AI Provider
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function IntegrationsPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-xs text-[var(--muted-foreground)]">Loading integrations...</div>}>
      <IntegrationsContent />
    </React.Suspense>
  );
}
