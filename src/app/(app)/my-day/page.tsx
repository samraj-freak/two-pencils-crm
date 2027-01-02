"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CheckSquare,
  CalendarClock,
  CalendarDays,
  Flame,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatDateTimeIN, formatINR } from "@/lib/utils";
import { PageHeader, Skeleton } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface MyDayResponse {
  myDay: {
    tasksDue: Array<{ id: string; title: string; priority: string; status: string; due_date: string | null }>;
    followUpsDue: Array<{ id: string; title: string; due_at: string; urgency: string; channel: string }>;
    meetingsToday: Array<{ id: string; title: string; attendee_name: string | null; start_at: string }>;
    priorityLeads: Array<{ id: string; business_name: string; lead_score: number; estimated_value: number; city: string | null }>;
  };
}

export default function MyDayPage() {
  const [data, setData] = React.useState<MyDayResponse["myDay"] | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    const res = await apiFetch<MyDayResponse>("/api/dashboard?range=today");
    setData(res.data?.myDay ?? null);
    setLoading(false);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const completeTask = async (id: string) => {
    const res = await apiFetch("/api/tasks", { method: "PATCH", body: JSON.stringify({ id, status: "done" }) });
    if (res.error) return toast.error(res.error);
    toast.success("Task marked completed.");
    load();
  };

  const completeFollowUp = async (id: string) => {
    const res = await apiFetch("/api/follow-ups", { method: "PATCH", body: JSON.stringify({ id, status: "completed" }) });
    if (res.error) return toast.error(res.error);
    toast.success("Follow-up completed.");
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Day Workspace"
        description="Your personal daily execution view: assigned tasks, follow-ups due, today's meetings, and hot prospects."
        actions={
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-[#FF5C35]" /> Tasks ({data?.tasksDue.length ?? 0})
                </CardTitle>
                <Link href="/tasks" className="text-xs text-[#FF5C35] hover:underline flex items-center gap-1">
                  All Tasks <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <CardDescription>Assigned or open tasks needing action</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(data?.tasksDue ?? []).length === 0 ? (
                <p className="text-[var(--muted-foreground)] py-4">No pending tasks assigned.</p>
              ) : (
                data!.tasksDue.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5">
                    <div>
                      <div className="font-medium">{t.title}</div>
                      <div className="text-[10px] text-[var(--muted-foreground)]">Due: {formatDateIN(t.due_date)}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={t.priority === "urgent" ? "danger" : "secondary"}>{t.priority}</Badge>
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => completeTask(t.id)}>
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Done
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-amber-500" /> Follow-ups Due ({data?.followUpsDue.length ?? 0})
                </CardTitle>
                <Link href="/follow-ups" className="text-xs text-[#FF5C35] hover:underline flex items-center gap-1">
                  All Follow-ups <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <CardDescription>Overdue &amp; today&apos;s prospect follow-ups</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(data?.followUpsDue ?? []).length === 0 ? (
                <p className="text-[var(--muted-foreground)] py-4">No follow-ups due today.</p>
              ) : (
                data!.followUpsDue.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5">
                    <div>
                      <div className="font-medium">{f.title}</div>
                      <div className="text-[10px] text-[var(--muted-foreground)]">
                        {f.channel} · Due: {formatDateTimeIN(f.due_at)}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => completeFollowUp(f.id)}>
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Complete
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-blue-500" /> Today&apos;s Meetings ({data?.meetingsToday.length ?? 0})
                </CardTitle>
                <Link href="/meetings" className="text-xs text-[#FF5C35] hover:underline flex items-center gap-1">
                  Meetings <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <CardDescription>Scheduled calls for today</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(data?.meetingsToday ?? []).length === 0 ? (
                <p className="text-[var(--muted-foreground)] py-4">No meetings scheduled today.</p>
              ) : (
                data!.meetingsToday.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5">
                    <div>
                      <div className="font-medium">{m.title}</div>
                      <div className="text-[10px] text-[var(--muted-foreground)]">{m.attendee_name || "Prospect"}</div>
                    </div>
                    <Badge variant="outline">{formatDateTimeIN(m.start_at)}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#FF5C35]" /> High-Priority Prospects ({data?.priorityLeads.length ?? 0})
                </CardTitle>
                <Link href="/leads?score_tier=hot" className="text-xs text-[#FF5C35] hover:underline flex items-center gap-1">
                  Hot Leads <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <CardDescription>Hot or urgent leads to contact</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(data?.priorityLeads ?? []).length === 0 ? (
                <p className="text-[var(--muted-foreground)] py-4">No urgent prospects right now.</p>
              ) : (
                data!.priorityLeads.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5">
                    <div>
                      <div className="font-medium">{l.business_name}</div>
                      <div className="text-[10px] text-[var(--muted-foreground)]">
                        {l.city || "—"} · Est: {formatINR(l.estimated_value || 0)}
                      </div>
                    </div>
                    <Badge variant="default">Score {l.lead_score}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
