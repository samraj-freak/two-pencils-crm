"use client";

import * as React from "react";
import { toast } from "sonner";
import { FolderKanban, Plus } from "lucide-react";
import { ONBOARDING_CHECKLISTS, PROJECT_STAGES } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatINR } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

interface ProjectRow {
  id: string; name: string; service_category: string; stage: string; budget: number;
  start_date: string | null; deadline: string | null; progress_pct: number; revision_count: number;
  clients?: { business_name: string } | null;
}

export default function ProjectsPage() {
  const [projects, setProjects] = React.useState<ProjectRow[]>([]);
  const [view, setView] = React.useState("kanban");
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", service_category: "Website Development", budget: "0", start_date: "", deadline: "" });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ projects: ProjectRow[] }>("/api/projects");
    setProjects(res.data?.projects ?? []);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/projects", { method: "POST", body: JSON.stringify({ ...form, budget: Number(form.budget || 0) }) });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Project created with onboarding checklist.");
    setOpen(false);
    setForm({ name: "", service_category: "Website Development", budget: "0", start_date: "", deadline: "" });
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Projects"
        description="Track client delivery across Kanban, List, Calendar, and Timeline views with built-in onboarding checklists."
        actions={
          <div className="flex items-center gap-2">
            <Tabs value={view} onValueChange={setView}>
              <TabsList>
                <TabsTrigger value="kanban">Kanban</TabsTrigger>
                <TabsTrigger value="list">List</TabsTrigger>
                <TabsTrigger value="timeline">Timeline</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> New Project</Button>
          </div>
        }
      />

      {projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No active projects" description="Create a project or convert an accepted quotation to populate delivery stages and checklists." />
      ) : view === "kanban" ? (
        <div className="overflow-x-auto pb-3">
          <div className="flex gap-3 min-w-max">
            {PROJECT_STAGES.slice(0, 6).map((st) => {
              const items = projects.filter((p) => p.stage === st.key);
              return (
                <div key={st.key} className="w-[260px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2">
                  <div className="flex items-center justify-between px-1 text-xs font-semibold">
                    <span>{st.label}</span>
                    <Badge variant="outline">{items.length}</Badge>
                  </div>
                  {items.map((p) => (
                    <Card key={p.id}>
                      <CardContent className="p-3 text-xs space-y-1.5">
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-[10px] text-[var(--muted-foreground)]">{p.clients?.business_name || p.service_category}</div>
                        <div className="flex justify-between pt-1 border-t border-[var(--border)]">
                          <span>{formatINR(p.budget)}</span>
                          <span>{p.deadline ? formatDateIN(p.deadline) : "No due"}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]">
                <tr><th className="p-3">Project</th><th className="p-3">Service</th><th className="p-3">Stage</th><th className="p-3">Budget</th><th className="p-3">Start</th><th className="p-3">Deadline</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="p-3 font-medium">{p.name}</td>
                    <td className="p-3">{p.service_category}</td>
                    <td className="p-3"><Badge variant="secondary">{p.stage.replaceAll("_", " ")}</Badge></td>
                    <td className="p-3 tabular-nums">{formatINR(p.budget)}</td>
                    <td className="p-3">{formatDateIN(p.start_date)}</td>
                    <td className="p-3">{formatDateIN(p.deadline)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Project</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div><Label>Project Name *</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div>
              <Label>Service Onboarding Template</Label>
              <NativeSelect value={form.service_category} onChange={(e) => setForm({ ...form, service_category: e.target.value })}>
                {Object.keys(ONBOARDING_CHECKLISTS).map((k) => <option key={k} value={k}>{k}</option>)}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Budget (₹)</Label><Input type="number" min="0" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></div>
              <div><Label>Start Date</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
              <div><Label>Deadline</Label><Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Project</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
