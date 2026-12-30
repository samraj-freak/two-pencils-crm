"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, RefreshCw, ArrowLeft, Database, Mail, Webhook, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface HealthPayload {
  status: string;
  timestamp: string;
  services: {
    supabase: { configured: boolean; connected: boolean; message: string };
    googleOAuth: { configured: boolean; message: string };
    webhooks: { configured: boolean; message: string };
    aiProvider: { configured: boolean; provider: string; message: string };
  };
}

export default function SetupPage() {
  const [data, setData] = React.useState<HealthPayload | null>(null);
  const [loading, setLoading] = React.useState(true);

  const check = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    check();
  }, [check]);

  const rows = data
    ? [
        { icon: Database, label: "Supabase PostgreSQL & Auth", ok: data.services.supabase.configured && data.services.supabase.connected, desc: data.services.supabase.message },
        { icon: Mail, label: "Google OAuth (Gmail / Calendar / Sheets)", ok: data.services.googleOAuth.configured, desc: data.services.googleOAuth.message },
        { icon: Webhook, label: "Webhook Authentication (n8n / Sync)", ok: data.services.webhooks.configured, desc: data.services.webhooks.message },
        { icon: Sparkles, label: "AI Provider (Optional for Jarvis)", ok: data.services.aiProvider.configured, desc: data.services.aiProvider.message },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[var(--surface)] py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo />
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={check} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Re-check
            </Button>
            <Link href="/dashboard">
              <Button size="sm">
                <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
              </Button>
            </Link>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Two Pencils OS — Live Environment & Connection Diagnostics</CardTitle>
            <CardDescription>
              Honest live check of configured environment variables and database reachability. Missing credentials remain in a clear disconnected state.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {rows.map((r) => {
              const Icon = r.icon;
              return (
                <div key={r.label} className="flex items-start justify-between gap-4 rounded-lg border border-[var(--border)] p-3.5">
                  <div className="flex items-start gap-3">
                    <Icon className="h-4 w-4 mt-0.5 text-[var(--muted-foreground)]" />
                    <div>
                      <div className="text-sm font-medium">{r.label}</div>
                      <p className="text-xs text-[var(--muted-foreground)] mt-0.5">{r.desc}</p>
                    </div>
                  </div>
                  <Badge variant={r.ok ? "success" : "warning"}>
                    {r.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    {r.ok ? "Ready" : "Disconnected"}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quick Setup Checklist</CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-2.5 text-[var(--muted-foreground)] leading-relaxed">
            <p><strong className="text-[var(--foreground)]">1. Copy environment template:</strong> Duplicate <code>.env.example</code> to <code>.env.local</code> and add your Supabase project URL, anon key, and service role key.</p>
            <p><strong className="text-[var(--foreground)]">2. Run SQL migrations in order:</strong> Execute <code>supabase/migrations/0001_core_schema.sql</code>, <code>0002_rls_and_storage.sql</code>, and <code>0003_seed_defaults.sql</code> in the Supabase SQL Editor.</p>
            <p><strong className="text-[var(--foreground)]">3. Bootstrap first Super Admin:</strong> Create Nithya / Samraj in Supabase Auth Users (no hardcoded passwords in code), then insert their matching row in <code>public.profiles</code> with role <code>super_admin</code> or <code>founder</code> (see <code>README.md</code>).</p>
            <p><strong className="text-[var(--foreground)]">4. Optional integrations:</strong> Add Google OAuth keys for Gmail/Calendar/Sheets, <code>WEBHOOK_SECRET</code> for n8n/external webhooks, and optional <code>AI_API_KEY</code> for Jarvis AI. Rule-based reporting, WhatsApp click-to-chat, PDF/DOCX/Excel exports all work without paid APIs.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
