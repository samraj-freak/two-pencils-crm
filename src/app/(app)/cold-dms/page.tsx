"use client";

import * as React from "react";
import { toast } from "sonner";
import SocialPanel from "./social-panel";
import {
  MessageCircle,
  Instagram,
  Plus,
  Search,
  ExternalLink,
  Trash2,
  Pencil,
  Webhook,
  Users,
  Sparkles,
} from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { buildWhatsAppLink } from "@/lib/domain";
import { formatDateTimeIN } from "@/lib/utils";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

interface ColdDmRow {
  id: string;
  lead_id: string | null;
  channel: "instagram" | "whatsapp";
  lead_name: string;
  business_name: string | null;
  phone: string | null;
  instagram_handle: string | null;
  industry: string | null;
  city: string | null;
  status: string;
  message_text: string | null;
  source: "manual" | "lead_autofill" | "webhook";
  sent_at: string | null;
  replied_at: string | null;
  notes: string | null;
  created_at: string;
  leads?: { id: string; lead_code: string; business_name: string } | null;
}

interface LeadOption {
  id: string;
  lead_code: string;
  business_name: string;
  contact_person: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  industry: string | null;
  city: string | null;
  status: string;
}

interface ColdDmsResponse {
  dms: ColdDmRow[];
  summary: {
    total: number;
    today: number;
    instagram: number;
    whatsapp: number;
    positive: number;
  };
  leads: LeadOption[];
}

const DM_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "replied", label: "Replied" },
  { value: "positive_reply", label: "Positive Reply" },
  { value: "interested", label: "Interested" },
  { value: "meeting_booked", label: "Meeting Booked" },
  { value: "converted", label: "Converted" },
  { value: "negative_reply", label: "Negative Reply" },
  { value: "no_reply", label: "No Reply" },
];

const EMPTY_FORM = {
  lead_id: "",
  channel: "whatsapp" as "whatsapp" | "instagram",
  lead_name: "",
  business_name: "",
  phone: "",
  instagram_handle: "",
  industry: "",
  city: "",
  status: "sent",
  message_text: "",
  notes: "",
  source: "manual" as "manual" | "lead_autofill",
  sync_to_leads: true,
};

export default function ColdDmsPage() {
  const [data, setData] = React.useState<ColdDmsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [channelFilter, setChannelFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [q, setQ] = React.useState("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [webhookOpen, setWebhookOpen] = React.useState(false);
  const [form, setForm] = React.useState(EMPTY_FORM);

  const load = React.useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (channelFilter !== "all") qs.set("channel", channelFilter);
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (q.trim()) qs.set("q", q.trim());
    const res = await apiFetch<ColdDmsResponse>(`/api/cold-dms?${qs.toString()}`);
    if (res.data) setData(res.data);
    else if (res.error) toast.error(res.error);
    setLoading(false);
  }, [channelFilter, statusFilter, q]);

  React.useEffect(() => {
    load();
  }, [load]);

  const openNewModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (row: ColdDmRow) => {
    setEditingId(row.id);
    setForm({
      lead_id: row.lead_id || "",
      channel: row.channel,
      lead_name: row.lead_name,
      business_name: row.business_name || "",
      phone: row.phone || "",
      instagram_handle: row.instagram_handle || "",
      industry: row.industry || "",
      city: row.city || "",
      status: row.status,
      message_text: row.message_text || "",
      notes: row.notes || "",
      source: row.source === "lead_autofill" ? "lead_autofill" : "manual",
      sync_to_leads: false,
    });
    setModalOpen(true);
  };

  const handleSelectLead = (leadId: string) => {
    if (!leadId) {
      setForm((p) => ({ ...p, lead_id: "", source: "manual" }));
      return;
    }
    const lead = data?.leads.find((l) => l.id === leadId);
    if (!lead) return;
    setForm((p) => ({
      ...p,
      lead_id: lead.id,
      lead_name: lead.contact_person || lead.business_name,
      business_name: lead.business_name,
      phone: lead.whatsapp || lead.phone || "",
      instagram_handle: lead.instagram || "",
      industry: lead.industry || "",
      city: lead.city || "",
      source: "lead_autofill",
      sync_to_leads: false,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.lead_name.trim()) {
      toast.error("Lead name is required.");
      return;
    }

    if (editingId) {
      const res = await apiFetch(`/api/cold-dms`, {
        method: "PATCH",
        body: JSON.stringify({
          id: editingId,
          channel: form.channel,
          lead_name: form.lead_name,
          business_name: form.business_name || null,
          phone: form.phone || null,
          instagram_handle: form.instagram_handle || null,
          industry: form.industry || null,
          city: form.city || null,
          status: form.status,
          message_text: form.message_text || null,
          notes: form.notes || null,
        }),
      });
      if (res.error) return toast.error(res.error);
      toast.success("Cold DM updated.");
    } else {
      const res = await apiFetch(`/api/cold-dms`, {
        method: "POST",
        body: JSON.stringify({
          ...form,
          lead_id: form.lead_id || null,
        }),
      });
      if (res.error) return toast.error(res.error);
      toast.success("Cold DM logged.");
    }

    setModalOpen(false);
    load();
  };

  const quickUpdateStatus = async (id: string, status: string) => {
    const res = await apiFetch("/api/cold-dms", {
      method: "PATCH",
      body: JSON.stringify({ id, status }),
    });
    if (res.error) return toast.error(res.error);
    toast.success("Status updated.");
    load();
  };

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/cold-dms?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.error) return toast.error(res.error);
    toast.success("Cold DM deleted.");
    load();
  };

  const summary = data?.summary ?? { total: 0, today: 0, instagram: 0, whatsapp: 0, positive: 0 };
  const dms = data?.dms ?? [];

  const formatInstagramUrl = (handle: string) => {
    const clean = handle.trim().replace(/^@/, "");
    if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
    return `https://instagram.com/${encodeURIComponent(clean)}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Insta & WhatsApp Cold DMs"
        description="Track Instagram & WhatsApp cold DM outreach manually, auto-fill from CRM leads, or sync automatically via webhook."
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setWebhookOpen(true)}>
              <Webhook className="h-3.5 w-3.5" /> Auto Sync Webhook
            </Button>
            <Button size="sm" onClick={openNewModal}>
              <Plus className="h-3.5 w-3.5" /> Add Cold DM
            </Button>
          </>
        }
      />

      <SocialPanel />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatCard label="Total Cold DMs" value={summary.total} icon={MessageCircle} />
        <StatCard label="DMs Today" value={summary.today} icon={Sparkles} accent />
        <StatCard label="WhatsApp DMs" value={summary.whatsapp} icon={MessageCircle} />
        <StatCard label="Instagram DMs" value={summary.instagram} icon={Instagram} />
        <StatCard label="Positive / Interested" value={summary.positive} icon={Users} />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Cold DM Outreach Log</CardTitle>
              <CardDescription>
                Supports manual entry, 1-click lead auto-fill, and automatic webhook ingestion.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-zinc-400" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search name, phone, industry..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <NativeSelect
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="h-8 text-xs w-36"
              >
                <option value="all">All Channels</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
              </NativeSelect>
              <NativeSelect
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 text-xs w-40"
              >
                <option value="all">All Statuses</option>
                {DM_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-12 text-center text-sm text-zinc-500">Loading Cold DMs...</div>
          ) : dms.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title="No Cold DMs logged yet"
              description="Add an Instagram or WhatsApp DM manually, auto-fill from an existing lead, or connect an automation webhook."
              action={
                <Button size="sm" onClick={openNewModal}>
                  <Plus className="h-3.5 w-3.5" /> Add Cold DM
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-left text-xs text-zinc-500">
                    <th className="py-2 pr-3 font-medium">Channel</th>
                    <th className="py-2 pr-3 font-medium">Lead Name</th>
                    <th className="py-2 pr-3 font-medium">Phone / Handle</th>
                    <th className="py-2 pr-3 font-medium">Industry</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium">Source</th>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {dms.map((dm) => (
                    <tr key={dm.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                      <td className="py-2.5 pr-3">
                        <Badge variant={dm.channel === "whatsapp" ? "success" : "secondary"}>
                          {dm.channel === "whatsapp" ? "WhatsApp" : "Instagram"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">{dm.lead_name}</div>
                        {dm.business_name && dm.business_name !== dm.lead_name && (
                          <div className="text-xs text-zinc-500">{dm.business_name}</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-xs space-y-0.5">
                        {dm.phone && (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono">{dm.phone}</span>
                            <a
                              href={buildWhatsAppLink(dm.phone, dm.message_text || undefined)}
                              target="_blank"
                              rel="noreferrer"
                              title="Open in WhatsApp"
                              className="text-emerald-600 hover:underline inline-flex items-center gap-0.5"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                        {dm.instagram_handle && (
                          <div className="flex items-center gap-1.5">
                            <span>{dm.instagram_handle}</span>
                            <a
                              href={formatInstagramUrl(dm.instagram_handle)}
                              target="_blank"
                              rel="noreferrer"
                              title="Open Instagram"
                              className="text-pink-600 hover:underline inline-flex items-center gap-0.5"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-zinc-600 dark:text-zinc-300">
                        <div>{dm.industry || "—"}</div>
                        {dm.city && <div className="text-zinc-400">{dm.city}</div>}
                      </td>
                      <td className="py-2.5 pr-3">
                        <NativeSelect
                          value={dm.status}
                          onChange={(e) => quickUpdateStatus(dm.id, e.target.value)}
                          className="h-7 text-xs w-36"
                        >
                          {DM_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </NativeSelect>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className="text-[11px]">
                          {dm.source === "lead_autofill"
                            ? "Lead Auto-fill"
                            : dm.source === "webhook"
                            ? "Auto Webhook"
                            : "Manual"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-zinc-500 whitespace-nowrap">
                        {formatDateTimeIN(dm.sent_at || dm.created_at)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <Button size="icon" variant="ghost" onClick={() => openEditModal(dm)} title="Edit">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(dm.id)} title="Delete">
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Cold DM" : "Add Insta / WhatsApp Cold DM"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            {!editingId && (
              <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900 p-3 border border-zinc-200 dark:border-zinc-800">
                <Label className="text-xs">Auto-fill from Existing Lead (Optional)</Label>
                <NativeSelect
                  value={form.lead_id}
                  onChange={(e) => handleSelectLead(e.target.value)}
                  className="mt-1 text-xs"
                >
                  <option value="">-- Enter manually --</option>
                  {(data?.leads ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.business_name} {l.contact_person ? `(${l.contact_person})` : ""} — {l.phone || l.whatsapp || l.instagram || "No phone"}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Channel *</Label>
                <NativeSelect
                  value={form.channel}
                  onChange={(e) => setForm((p) => ({ ...p, channel: e.target.value as "whatsapp" | "instagram" }))}
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="instagram">Instagram</option>
                </NativeSelect>
              </div>
              <div>
                <Label>Status *</Label>
                <NativeSelect
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                >
                  {DM_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Lead Name *</Label>
                <Input
                  required
                  value={form.lead_name}
                  onChange={(e) => setForm((p) => ({ ...p, lead_name: e.target.value }))}
                  placeholder="e.g. Dr. Karthik / Smile Dental"
                />
              </div>
              <div>
                <Label>Phone / WhatsApp Number</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Instagram Handle</Label>
                <Input
                  value={form.instagram_handle}
                  onChange={(e) => setForm((p) => ({ ...p, instagram_handle: e.target.value }))}
                  placeholder="@brandname"
                />
              </div>
              <div>
                <Label>Industry</Label>
                <Input
                  value={form.industry}
                  onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}
                  placeholder="e.g. Dental Clinic, Manufacturer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Business Name</Label>
                <Input
                  value={form.business_name}
                  onChange={(e) => setForm((p) => ({ ...p, business_name: e.target.value }))}
                  placeholder="Optional if same as Lead Name"
                />
              </div>
              <div>
                <Label>City</Label>
                <Input
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                  placeholder="Chennai / Coimbatore"
                />
              </div>
            </div>

            <div>
              <Label>DM Message</Label>
              <Textarea
                rows={3}
                value={form.message_text}
                onChange={(e) => setForm((p) => ({ ...p, message_text: e.target.value }))}
                placeholder="Copy of the outreach message sent..."
              />
            </div>

            {!editingId && !form.lead_id && (
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sync_to_leads}
                  onChange={(e) => setForm((p) => ({ ...p, sync_to_leads: e.target.checked }))}
                />
                Automatically add this contact to All Leads CRM if not already present
              </label>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingId ? "Update DM" : "Save Cold DM"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={webhookOpen} onOpenChange={setWebhookOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Automatic Cold DM Sync (Webhook)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs text-zinc-600 dark:text-zinc-300">
            <p>
              Send automated Instagram or WhatsApp DM events from n8n, Make, or WhatsApp scripts to:
            </p>
            <pre className="rounded bg-zinc-900 text-zinc-100 p-3 overflow-x-auto font-mono text-[11px]">
{`POST /api/webhooks/cold-dm
Headers:
  X-TwoPencils-Webhook-Secret: <WEBHOOK_SECRET>
  Content-Type: application/json

Body:
{
  "channel": "whatsapp",
  "lead_name": "Smile Dental Care",
  "phone": "+91 98765 43210",
  "instagram_handle": "@smiledental",
  "industry": "Dental Clinic",
  "status": "sent",
  "message_text": "Hello Smile Dental team..."
}`}
            </pre>
            <p>
              Matching leads by normalised phone number are linked automatically.
            </p>
          </div>
          <DialogFooter>
            <Button onClick={() => setWebhookOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
