"use client";

import * as React from "react";
import { toast } from "sonner";
import { DatabaseBackup, Download, ShieldCheck, Upload } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateTimeIN } from "@/lib/utils";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface VerificationResult {
  verified_at: string;
  exported_at: string | null;
  organisation_match: boolean;
  total_records: number;
  missing_tables: string[];
  checksum: string;
  valid: boolean;
}

export default function BackupPage() {
  const [downloading, setDownloading] = React.useState(false);
  const [verifying, setVerifying] = React.useState(false);
  const [verification, setVerification] = React.useState<VerificationResult | null>(null);

  React.useEffect(() => {
    apiFetch<{ settings: { last_backup_verification?: VerificationResult } }>("/api/settings").then((r) => {
      if (r.data?.settings?.last_backup_verification) {
        setVerification(r.data.settings.last_backup_verification);
      }
    });
  }, []);

  const downloadBackup = async () => {
    setDownloading(true);
    try {
      const res = await fetch("/api/backup");
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        toast.error(j.error || "Backup failed. Ensure Supabase is configured and you are signed in as Super Admin or Founder.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `two-pencils-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Full JSON backup downloaded.");
    } finally {
      setDownloading(false);
    }
  };

  const verifyBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVerifying(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await apiFetch<{ verification: VerificationResult }>("/api/backup", {
        method: "POST",
        body: JSON.stringify(json),
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      if (res.data?.verification) {
        setVerification(res.data.verification);
        toast.success(`Backup verified (${res.data.verification.total_records} records, checksum ${res.data.verification.checksum}).`);
      }
    } catch {
      toast.error("Invalid JSON backup file.");
    } finally {
      setVerifying(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title="Backup and Export"
        description="Export a complete JSON snapshot and run restore verification checks (Super Admin & Founder only)."
      />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DatabaseBackup className="h-4 w-4 text-[#FF5C35]" /> Full Organisation Export
          </CardTitle>
          <CardDescription>
            Includes leads, activities, emails, cold DMs, follow-ups, clients, projects, tasks, services, quotations, invoices, payments, expenses, letterheads, audits, and settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-[var(--muted-foreground)]">
          <p>
            For automated daily PostgreSQL backups, configure Supabase Point-in-Time Recovery or scheduled <code>pg_dump</code> (instructions in <code>README.md</code>).
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={downloadBackup} disabled={downloading}>
              <Download className="h-3.5 w-3.5" /> {downloading ? "Exporting..." : "Download Full JSON Backup"}
            </Button>
            <label className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] cursor-pointer hover:bg-[var(--muted)]">
              <Upload className="h-3.5 w-3.5" />
              {verifying ? "Verifying..." : "Verify Backup File (Dry-Run)"}
              <input type="file" accept=".json,application/json" className="hidden" onChange={verifyBackupFile} disabled={verifying} />
            </label>
          </div>
        </CardContent>
      </Card>

      {verification && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Restore Verification Report
              <Badge variant={verification.valid ? "success" : "danger"}>
                {verification.valid ? "Verified" : "Issues Found"}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-[var(--muted-foreground)]">
            <div>Verified at: <strong>{formatDateTimeIN(verification.verified_at)}</strong></div>
            <div>Total records checked: <strong>{verification.total_records}</strong></div>
            <div>Organisation match: <strong>{verification.organisation_match ? "Yes" : "No"}</strong></div>
            <div>Integrity checksum: <code className="text-[11px]">{verification.checksum}</code></div>
            {verification.missing_tables.length > 0 && (
              <div>Missing tables: {verification.missing_tables.join(", ")}</div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
