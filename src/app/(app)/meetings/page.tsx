"use client";

import * as React from "react";
import { toast } from "sonner";
import { CalendarDays, Plus, Video } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateTimeIN } from "@/lib/utils";
import type { Lead } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

interface MeetingRow {
  id: string;
  lead_id: string | null;
  google_event_id: string | null;
  title: string;
  attendee_name: string | null;
  attendee_email: string | null;
  meeting_link: string | null;
  start_at: string;
  end_at: string;
  status: string;
  leads?: { business_name?: string; city?: string } | null;
}

export default function MeetingsPage() {
  const [meetings, setMeetings] = React.useState<MeetingRow[]>([]);
  const [leads, setLeads] = React.useState<Lead[]>([]);
  const [open, setOpen] = React.useState(false);
  const [editing, edit] = React.useState("");
  const local = (time: number) =>
    new Date(time - new Date(time).getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  const initial = () => ({
    title: "",
    lead_id: "",
    attendee_name: "",
    attendee_email: "",
    meeting_link: "",
    start_at: local(Date.now() + 86400000),
    end_at: local(Date.now() + 88200000),
  });
  const [form, setForm] = React.useState(initial);

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ meetings: MeetingRow[] }>("/api/meetings");
    setMeetings(res.data?.meetings ?? []);
  }, []);

  React.useEffect(() => {
    load();
    apiFetch<{ leads: Lead[] }>("/api/leads").then((r) =>
      setLeads(r.data?.leads ?? []),
    );
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.end_at <= form.start_at) {
      toast.error("End must be after start.");
      return;
    }
    const res = await apiFetch("/api/meetings", {
      method: editing ? "PATCH" : "POST",
      body: JSON.stringify({
        ...form,
        id: editing || undefined,
        lead_id: form.lead_id || null,
        start_at: new Date(form.start_at).toISOString(),
        end_at: new Date(form.end_at).toISOString(),
      }),
    });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Saved. Private calendar sync runs in the background.");
    setOpen(false);
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Meetings"
        description="Track discovery calls and client meetings. Optional Google Calendar sync when OAuth is connected."
        actions={
          <Button
            size="sm"
            onClick={() => {
              edit("");
              setForm(initial());
              setOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Book Meeting
          </Button>
        }
      />

      {meetings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No meetings scheduled"
          description="Book discovery calls here or connect n8n webhooks to record incoming bookings automatically."
        />
      ) : (
        <div className="space-y-2.5">
          {meetings.map((m) => (
            <Card key={m.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{m.title}</span>
                    <Badge
                      variant={
                        m.status === "completed"
                          ? "success"
                          : m.status === "cancelled"
                            ? "danger"
                            : "info"
                      }
                    >
                      {m.status}
                    </Badge>
                  </div>
                  <div className="text-[var(--muted-foreground)]">
                    {formatDateTimeIN(m.start_at)} ·{" "}
                    {m.attendee_name || m.leads?.business_name || "—"}{" "}
                    {m.attendee_email ? `(${m.attendee_email})` : ""}
                  </div>
                </div>
                {m.status !== "cancelled" && (
                  <div className="flex items-center gap-2">
                    <span>
                      {m.google_event_id ? "Calendar linked" : "Pending sync"}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        edit(m.id);
                        setForm({
                          title: m.title,
                          lead_id: m.lead_id || "",
                          attendee_name: m.attendee_name || "",
                          attendee_email: m.attendee_email || "",
                          meeting_link: m.meeting_link || "",
                          start_at: local(Date.parse(m.start_at)),
                          end_at: local(Date.parse(m.end_at)),
                        });
                        setOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        if (
                          !confirm(
                            "Cancel this meeting and its linked private event?",
                          )
                        )
                          return;
                        const r = await apiFetch("/api/meetings", {
                          method: "PATCH",
                          body: JSON.stringify({
                            id: m.id,
                            status: "cancelled",
                          }),
                        });
                        if (r.error) toast.error(r.error);
                        else await load();
                      }}
                    >
                      Cancel meeting
                    </Button>
                  </div>
                )}
                {m.meeting_link && m.status !== "cancelled" && (
                  <a href={m.meeting_link} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline">
                      <Video className="h-3.5 w-3.5" /> Join Link
                    </Button>
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit meeting" : "Book meeting"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div>
              <Label>Title *</Label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Discovery call — Website Redesign"
              />
            </div>
            <div>
              <Label>Link Lead (optional)</Label>
              <NativeSelect
                value={form.lead_id}
                onChange={(e) => setForm({ ...form, lead_id: e.target.value })}
              >
                <option value="">None</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.business_name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Attendee Name</Label>
                <Input
                  value={form.attendee_name}
                  onChange={(e) =>
                    setForm({ ...form, attendee_name: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Attendee Email</Label>
                <Input
                  type="email"
                  value={form.attendee_email}
                  onChange={(e) =>
                    setForm({ ...form, attendee_email: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Start *</Label>
                <Input
                  type="datetime-local"
                  required
                  value={form.start_at}
                  onChange={(e) =>
                    setForm({ ...form, start_at: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>End *</Label>
                <Input
                  type="datetime-local"
                  required
                  value={form.end_at}
                  onChange={(e) => setForm({ ...form, end_at: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>Meeting Link</Label>
              <Input
                value={form.meeting_link}
                onChange={(e) =>
                  setForm({ ...form, meeting_link: e.target.value })
                }
                placeholder="https://meet.google.com/..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Meeting</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
