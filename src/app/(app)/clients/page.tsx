"use client";

import * as React from "react";
import { toast } from "sonner";
import { Building2, Plus } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatINR } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

const LEAD_SOURCE_OPTIONS = [
  "Justdial",
  "WhatsApp",
  "Instagram",
  "Cold Email",
  "White Label",
  "Google Maps / Search",
  "Website",
  "Referral",
  "LinkedIn",
  "Other",
];

interface ClientRow {
  id: string; client_code: string; business_name: string; contact_person: string | null;
  email: string | null; phone: string | null; city: string | null; industry: string | null;
  lead_source: string | null; status: string;
  renewal_date: string | null; lifetime_revenue: number; project_count: number;
}

export default function ClientsPage() {
  const [clients, setClients] = React.useState<ClientRow[]>([]);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    business_name: "", contact_person: "", email: "", phone: "",
    city: "Chennai", industry: "", lead_source: "", custom_source: "", renewal_date: "",
  });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ clients: ClientRow[] }>("/api/clients");
    setClients(res.data?.clients ?? []);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSource = form.lead_source === "Other" ? form.custom_source.trim() : form.lead_source;
    const res = await apiFetch("/api/clients", {
      method: "POST",
      body: JSON.stringify({
        business_name: form.business_name,
        contact_person: form.contact_person,
        email: form.email,
        phone: form.phone,
        city: form.city,
        industry: form.industry,
        lead_source: resolvedSource || null,
        renewal_date: form.renewal_date,
      }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Client created.");
    setOpen(false);
    setForm({
      business_name: "", contact_person: "", email: "", phone: "",
      city: "Chennai", industry: "", lead_source: "", custom_source: "", renewal_date: "",
    });
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clients"
        description="Dedicated client profiles with lifetime revenue, onboarding checklists, projects, and renewal dates."
        actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add Client</Button>}
      />
      {clients.length === 0 ? (
        <EmptyState icon={Building2} title="No clients yet" description="Mark a deal Won in the Sales Pipeline to automatically create a client with an onboarding checklist, or add one directly." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {clients.map((c) => (
            <Card key={c.id}>
              <CardContent className="p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm">{c.business_name}</div>
                    <div className="text-[10px] text-[var(--muted-foreground)]">{c.client_code} · {c.city || "—"}</div>
                  </div>
                  <Badge variant={c.status === "active" ? "success" : "secondary"}>{c.status}</Badge>
                </div>
                <div className="text-[var(--muted-foreground)]">{c.contact_person || "—"} · {c.email || c.phone || "—"}</div>
                {c.lead_source && (
                  <div><Badge variant="outline" className="text-[10px]">Source: {c.lead_source}</Badge></div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                  <span>{c.project_count} project(s)</span>
                  <span className="font-semibold tabular-nums">LTV: {formatINR(c.lifetime_revenue)}</span>
                </div>
                {c.renewal_date && <div className="text-[10px] text-amber-700">Renewal: {formatDateIN(c.renewal_date)}</div>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Client</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div><Label>Business Name *</Label><Input required value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Contact Person</Label><Input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} /></div>
              <div><Label>City</Label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
              <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><Label>Industry</Label><Input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} /></div>
              <div>
                <Label>Lead Source</Label>
                <NativeSelect value={form.lead_source} onChange={(e) => setForm({ ...form, lead_source: e.target.value })}>
                  <option value="">Select source...</option>
                  {LEAD_SOURCE_OPTIONS.map((src) => (
                    <option key={src} value={src}>{src}</option>
                  ))}
                </NativeSelect>
              </div>
              {form.lead_source === "Other" && (
                <div className="col-span-2">
                  <Label>Custom Lead Source</Label>
                  <Input
                    value={form.custom_source}
                    onChange={(e) => setForm({ ...form, custom_source: e.target.value })}
                    placeholder="Enter custom source..."
                  />
                </div>
              )}
              <div><Label>Renewal Date</Label><Input type="date" value={form.renewal_date} onChange={(e) => setForm({ ...form, renewal_date: e.target.value })} /></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Client</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
