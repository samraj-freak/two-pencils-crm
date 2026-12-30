"use client";

import * as React from "react";
import { History } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateTimeIN } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface LogRow { id: string; actor_email: string | null; action: string; entity_type: string; entity_id: string | null; created_at: string }

export default function ActivityLogsPage() {
  const [logs, setLogs] = React.useState<LogRow[]>([]);
  React.useEffect(() => {
    apiFetch<{ logs: LogRow[] }>("/api/activity-logs").then((r) => setLogs(r.data?.logs ?? []));
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader title="Activity & Audit Logs" description="Immutable security and operational audit trail for Two Pencils OS." />
      {logs.length === 0 ? (
        <EmptyState icon={History} title="No audit logs yet" description="Lead edits, imports, quotations, payments, backups, and settings changes are recorded automatically." />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]">
                <tr><th className="p-3">Time</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Entity</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-3 text-[var(--muted-foreground)]">{formatDateTimeIN(l.created_at)}</td>
                    <td className="p-3">{l.actor_email || "System"}</td>
                    <td className="p-3"><Badge variant="outline">{l.action}</Badge></td>
                    <td className="p-3">{l.entity_type} {l.entity_id ? `(${l.entity_id.slice(0, 8)})` : ""}</td>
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
