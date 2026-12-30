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

interface TaskRow { id: string; title: string; priority: string; status: string; due_date: string | null; projects?: { name: string } | null }

export default function TasksPage() {
  const [tasks, setTasks] = React.useState<TaskRow[]>([]);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ title: "", priority: "medium", due_date: "" });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ tasks: TaskRow[] }>("/api/tasks");
    setTasks(res.data?.tasks ?? []);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/tasks", { method: "POST", body: JSON.stringify(form) });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Task added.");
    setOpen(false);
    setForm({ title: "", priority: "medium", due_date: "" });
    load();
  };

  const toggleDone = async (t: TaskRow) => {
    const res = await apiFetch("/api/tasks", { method: "PATCH", body: JSON.stringify({ id: t.id, status: t.status === "done" ? "todo" : "done" }) });
    if (res.error) { toast.error(res.error); return; }
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Tasks" description="Internal team tasks linked to client projects." actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add Task</Button>} />
      {tasks.length === 0 ? (
        <EmptyState icon={CheckSquare} title="No tasks yet" description="Create tasks to coordinate design, development, SEO, and outreach deliverables." />
      ) : (
        <div className="space-y-2">
          {tasks.map((t) => (
            <Card key={t.id}>
              <CardContent className="p-3.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => toggleDone(t)} className="cursor-pointer">
                    <CheckCircle2 className={`h-4 w-4 ${t.status === "done" ? "text-emerald-600" : "text-[var(--muted-foreground)]"}`} />
                  </button>
                  <div>
                    <div className={`font-medium ${t.status === "done" ? "line-through text-[var(--muted-foreground)]" : ""}`}>{t.title}</div>
                    <div className="text-[10px] text-[var(--muted-foreground)]">{t.projects?.name || "General"} · Due: {formatDateIN(t.due_date)}</div>
                  </div>
                </div>
                <Badge variant={t.priority === "urgent" ? "danger" : t.priority === "high" ? "warning" : "secondary"}>{t.priority}</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Task</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div><Label>Title *</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Priority</Label>
                <NativeSelect value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
                </NativeSelect>
              </div>
              <div><Label>Due Date</Label><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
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
