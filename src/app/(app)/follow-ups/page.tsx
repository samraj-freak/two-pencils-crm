"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, Clock, MessageCircle, Plus } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { buildWhatsAppLink } from "@/lib/domain";
import { formatDateIN } from "@/lib/utils";
import type { FollowUp, Lead } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

function FollowUpsContent() {
  const searchParams = useSearchParams();
  const [view, setView] = React.useState(() => searchParams.get("view") || "today");
  React.useEffect(() => {
    const v = searchParams.get("view");
    if (v) setView(v);
  }, [searchParams]);
  const [items, setItems] = React.useState<Array<FollowUp & { leads?: Lead }>>([]);
  const [leads, setLeads] = React.useState<Lead[]>([]);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    lead_id: "",
    title: "Follow-up #1 (3-day reminder)",
    channel: "email",
    due_at: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
    urgency: "normal",
    whatsapp_message: "Hello team, just following up gently on my earlier email from Two Pencils Design Studio.",
  });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ followUps: Array<FollowUp & { leads?: Lead }> }>(`/api/follow-ups?view=${view}`);
    setItems(res.data?.followUps ?? []);
  }, [view]);

  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => {
    apiFetch<{ leads: Lead[] }>("/api/leads").then((r) => setLeads(r.data?.leads ?? []));
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/follow-ups", {
      method: "POST",
      body: JSON.stringify({ ...form, due_at: new Date(form.due_at).toISOString() }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Follow-up scheduled.");
    setOpen(false);
    load();
  };

  const updateStatus = async (id: string, patch: Record<string, unknown>) => {
    const res = await apiFetch("/api/follow-ups", { method: "PATCH", body: JSON.stringify({ id, ...patch }) });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Follow-up updated.");
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Follow-ups"
        description="Default sequence: 3 days → 7 days → 14 days. Auto-stops on reply, bounce, opt-out, or won/lost."
        actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Schedule Follow-up</Button>}
      />

      <Tabs value={view} onValueChange={setView}>
        <TabsList>
          <TabsTrigger value="today">Due Today</TabsTrigger>
          <TabsTrigger value="overdue">Overdue</TabsTrigger>
          <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
          <TabsTrigger value="snoozed">Snoozed</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
      </Tabs>

      {items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={`No ${view} follow-ups`}
          description="Reminders scheduled from outreach or leads will appear here. WhatsApp links open click-to-chat only — no automatic sending."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((f) => {
            const lead = f.leads;
            return (
              <Card key={f.id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm">{f.title}</span>
                      <Badge variant={f.urgency === "critical" ? "danger" : f.urgency === "high" ? "warning" : "secondary"}>{f.urgency}</Badge>
                      <Badge variant="outline">{f.channel}</Badge>
                      <Badge variant={f.status === "completed" ? "success" : f.status === "stopped" ? "danger" : "info"}>{f.status}</Badge>
                    </div>
                    <div className="text-[var(--muted-foreground)]">
                      {lead?.business_name || "Lead"} · Due: {formatDateIN(f.due_at)}
                      {f.stopped_reason ? ` · Stopped: ${f.stopped_reason}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {!lead?.do_not_contact && !f.title.startsWith("Internal review") && ["pending","snoozed"].includes(f.status) && (lead?.whatsapp || lead?.phone) && (
                      <a
                        href={buildWhatsAppLink(
                          lead.whatsapp || lead.phone,
                          f.whatsapp_message || `Hello ${lead.business_name} team, following up from Two Pencils Design Studio.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm" variant="outline"><MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> WhatsApp</Button>
                      </a>
                    )}
                    {["pending","snoozed"].includes(f.status) && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => updateStatus(f.id, { snoozed_until: new Date(Date.now() + 2 * 86400000).toISOString() })}
                        >
                          <Clock className="h-3.5 w-3.5" /> +2d
                        </Button>
                        <Button size="sm" onClick={() => updateStatus(f.id, { status: "completed" })}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Done
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Schedule Follow-up</DialogTitle></DialogHeader>
          <form onSubmit={create} className="space-y-3 text-xs">
            <div>
              <Label>Lead *</Label>
              <NativeSelect required value={form.lead_id} onChange={(e) => setForm({ ...form, lead_id: e.target.value })}>
                <option value="">Select lead...</option>
                {leads.filter(l => !l.do_not_contact).map((l) => <option key={l.id} value={l.id}>{l.business_name} ({l.city || "—"})</option>)}
              </NativeSelect>
            </div>
            <div><Label>Title *</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Channel</Label>
                <NativeSelect value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                  <option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="call">Call</option><option value="linkedin">LinkedIn</option>
                </NativeSelect>
              </div>
              <div>
                <Label>Urgency</Label>
                <NativeSelect value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}>
                  <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option>
                </NativeSelect>
              </div>
            </div>
            <div><Label>Due Date &amp; Time *</Label><Input type="datetime-local" required value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} /></div>
            <div><Label>Prefilled WhatsApp Message (click-to-chat only)</Label><Textarea value={form.whatsapp_message} onChange={(e) => setForm({ ...form, whatsapp_message: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Reminder</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function FollowUpsPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-xs text-[var(--muted-foreground)]">Loading follow-ups...</div>}>
      <FollowUpsContent />
    </React.Suspense>
  );
}
