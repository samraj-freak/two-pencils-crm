"use client";

import * as React from "react";
import { Bell, CheckCheck } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateTimeIN } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface NotifRow { id: string; type: string; title: string; body: string | null; is_read: boolean; created_at: string }

export default function NotificationsPage() {
  const [items, setItems] = React.useState<NotifRow[]>([]);
  const load = React.useCallback(async () => {
    const res = await apiFetch<{ notifications: NotifRow[] }>("/api/notifications");
    setItems(res.data?.notifications ?? []);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const markAll = async () => {
    await apiFetch("/api/notifications", { method: "PATCH", body: JSON.stringify({ markAll: true }) });
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Notifications" description="Alerts for replies, overdue follow-ups, meetings, invoices, and automation status." actions={<Button size="sm" variant="outline" onClick={markAll}><CheckCheck className="h-3.5 w-3.5" /> Mark all read</Button>} />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title="You're all caught up" description="No unread notifications right now." />
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <Card key={n.id}>
              <CardContent className="p-3.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold flex items-center gap-2">{n.title} {!n.is_read && <Badge variant="default">New</Badge>}</div>
                  {n.body && <p className="text-[var(--muted-foreground)] mt-0.5">{n.body}</p>}
                </div>
                <span className="text-[10px] text-[var(--muted-foreground)] shrink-0">{formatDateTimeIN(n.created_at)}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
