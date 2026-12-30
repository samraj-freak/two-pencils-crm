"use client";

import * as React from "react";
import { toast } from "sonner";
import { DatabaseBackup, Download } from "lucide-react";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function BackupPage() {
  const [downloading, setDownloading] = React.useState(false);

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

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader title="Backup and Export" description="Export a complete JSON snapshot of Two Pencils OS records (Super Admin & Founder only)." />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><DatabaseBackup className="h-4 w-4 text-[#FF5C35]" /> Full Organisation Export</CardTitle>
          <CardDescription>Includes leads, activities, emails, follow-ups, clients, projects, tasks, services, quotations, invoices, payments, expenses, letterheads, audits, and settings.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-[var(--muted-foreground)]">
          <p>For automated daily PostgreSQL backups, also configure Supabase Point-in-Time Recovery or scheduled <code>pg_dump</code> (instructions in <code>README.md</code>).</p>
          <Button size="sm" onClick={downloadBackup} disabled={downloading}>
            <Download className="h-3.5 w-3.5" /> {downloading ? "Exporting..." : "Download Full JSON Backup"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
