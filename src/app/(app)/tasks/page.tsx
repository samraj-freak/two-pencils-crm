"use client";

import * as React from "react";
import { toast } from "sonner";
import { CheckSquare, Plus, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

interface TeamMember {
  id: string;
  full_name: string | null;
  email: string;
}

interface TaskRow {
  id: string;
  title: string;
  priority: string;
  status: string;
  assigned_to: string | null;
  assignee?: TeamMember | null;
  due_date: string | null;
  projects?: { name: string } | null;
}

const TASK_STATUSES = [
  { key: "in_progress", label: "Ongoing", badgeVariant: "default" as const, dot: "bg-orange-500" },
  { key: "todo", label: "Not Started", badgeVariant: "secondary" as const, dot: "bg-zinc-400" },
  { key: "review", label: "Pending Review", badgeVariant: "warning" as const, dot: "bg-amber-500" },
  { key: "blocked", label: "Pending / On Hold", badgeVariant: "danger" as const, dot: "bg-red-500" },
  { key: "done", label: "Completed", badgeVariant: "success" as const, dot: "bg-emerald-500" },
];

const STATUS_MAP = Object.fromEntries(TASK_STATUSES.map((s) => [s.key, s]));

export default function TasksPage() {
  const [tasks, setTasks] = React.useState<TaskRow[]>([]);
  const [members, setMembers] = React.useState<TeamMember[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ title: "", priority: "medium", status: "todo", assigned_to: "", due_date: "" });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ tasks: TaskRow[]; members: TeamMember[] }>("/api/tasks");
    setTasks(res.data?.tasks ?? []);
    setMembers(res.data?.members ?? []);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        ...form,
        assigned_to: form.assigned_to || undefined,
      }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Task added.");
    setOpen(false);
    setForm({ title: "", priority: "medium", status: "todo", assigned_to: "", due_date: "" });
    load();
  };

  const updateTask = async (id: string, patch: Record<string, unknown>, msg?: string) => {
    const res = await apiFetch("/api/tasks", { method: "PATCH", body: JSON.stringify({ id, ...patch }) });
    if (res.error) { toast.error(res.error); return; }
    if (msg) toast.success(msg);
    load();
  };

  const updateStatus = async (id: string, status: string) => {
    await updateTask(id, { status }, `Moved to ${STATUS_MAP[status]?.label || status}.`);
  };

  const toggleDone = async (t: TaskRow) => {
    await updateStatus(t.id, t.status === "done" ? "todo" : "done");
  };

  const visibleSections = TASK_STATUSES.filter((s) =>
    statusFilter === "all" ? true : s.key === statusFilter
  );

  const renderTaskCard = (t: TaskRow) => {
    const meta = STATUS_MAP[t.status] || STATUS_MAP.todo;
    return (
      <Card key={t.id}>
        <CardContent className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => toggleDone(t)} className="cursor-pointer" title="Toggle Completed">
              <CheckCircle2 className={`h-4 w-4 ${t.status === "done" ? "text-emerald-600" : "text-[var(--muted-foreground)]"}`} />
            </button>
            <div>
              <div className={`font-medium ${t.status === "done" ? "line-through text-[var(--muted-foreground)]" : ""}`}>{t.title}</div>
              <div className="text-[10px] text-[var(--muted-foreground)]">
                {t.projects?.name || "General"} · Assigned: {t.assignee?.full_name || t.assignee?.email || "Unassigned"} · Due: {formatDateIN(t.due_date)}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
            <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
            <Badge variant={t.priority === "urgent" ? "danger" : t.priority === "high" ? "warning" : "secondary"}>
              {t.priority}
            </Badge>
            <NativeSelect
              value={t.assigned_to || ""}
              onChange={(e) => updateTask(t.id, { assigned_to: e.target.value || null }, "Assignee updated.")}
              className="h-7 text-xs w-36"
              aria-label="Assigned to"
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name || m.email}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              value={t.status}
              onChange={(e) => updateStatus(t.id, e.target.value)}
              className="h-7 text-xs w-36"
              aria-label="Task status"
            >
              {TASK_STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        description="Internal team tasks linked to client projects."
        actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add Task</Button>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={statusFilter === "all" ? "default" : "outline"}
          onClick={() => setStatusFilter("all")}
        >
          All ({tasks.length})
        </Button>
        {TASK_STATUSES.map((s) => {
          const count = tasks.filter((t) => t.status === s.key).length;
          return (
            <Button
              key={s.key}
              size="sm"
              variant={statusFilter === s.key ? "default" : "outline"}
              onClick={() => setStatusFilter(s.key)}
            >
              <span className={`h-2 w-2 rounded-full ${s.dot}`} />
              {s.label} ({count})
            </Button>
          );
        })}
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks yet"
          description="Create tasks to coordinate design, development, SEO, and outreach deliverables."
        />
      ) : (
        <div className="space-y-6">
          {visibleSections.map((section) => {
            const sectionTasks = tasks.filter((t) => t.status === section.key);
            if (statusFilter === "all" && sectionTasks.length === 0) return null;
            return (
              <section key={section.key} className="space-y-2.5">
                <div className="flex items-center gap-2.5 border-b border-[var(--border)] pb-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${section.dot}`} />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    {section.label}
                  </h2>
                  <Badge variant="outline" className="text-[10px]">
                    {sectionTasks.length}
                  </Badge>
                </div>
                {sectionTasks.length === 0 ? (
                  <p className="text-xs text-[var(--muted-foreground)] py-3">No tasks in {section.label}.</p>
                ) : (
                  <div className="space-y-2">{sectionTasks.map(renderTaskCard)}</div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Task</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div>
              <Label>Title *</Label>
              <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Status</Label>
                <NativeSelect value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {TASK_STATUSES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label>Priority</Label>
                <NativeSelect value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </NativeSelect>
              </div>
              <div>
                <Label>Assigned To</Label>
                <NativeSelect value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>
                  <option value="">Assign to me (Default)</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name || m.email}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label>Due Date</Label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
