"use client";

import * as React from "react";
import { toast } from "sonner";
import { Search, Plus, MapPin, ShieldCheck } from "lucide-react";
import { DEFAULT_INDUSTRIES, DEFAULT_LOCATIONS, OPPORTUNITY_FLAGS } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

export default function LeadFinderPage() {
  const [locations, setLocations] = React.useState<Array<{ id?: string; city: string; state: string; priority: string }>>([...DEFAULT_LOCATIONS]);
  const [newCity, setNewCity] = React.useState("");
  const [newState, setNewState] = React.useState("Tamil Nadu");
  const [form, setForm] = React.useState({
    business_name: "",
    city: "Chennai",
    industry: "Dental clinics",
    website: "",
    business_email: "",
    phone: "",
    source_url: "",
    service_requirement: "",
    notes: "",
    is_white_label: false,
    opportunities: [] as string[],
  });
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    apiFetch<{ locations: Array<{ id: string; city: string; state: string; priority: string }> }>("/api/market-intelligence").then((r) => {
      if (r.data?.locations?.length) setLocations(r.data.locations);
    });
  }, []);

  const addLocation = async () => {
    if (!newCity.trim()) return;
    const res = await apiFetch<{ location: { id: string; city: string; state: string; priority: string } }>("/api/market-intelligence", {
      method: "POST",
      body: JSON.stringify({ kind: "location", city: newCity.trim(), state: newState, priority: "secondary" }),
    });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    if (res.data?.location) setLocations((p) => [...p, res.data!.location]);
    setNewCity("");
    toast.success("Location added.");
  };

  const saveProspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await apiFetch("/api/leads", {
      method: "POST",
      body: JSON.stringify({
        ...form,
        lead_source: "Manual Research",
      }),
    });
    setSaving(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Verified prospect "${form.business_name}" saved to CRM.`);
    setForm({ ...form, business_name: "", website: "", business_email: "", phone: "", source_url: "", service_requirement: "", notes: "", opportunities: [] });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lead Finder & Research Workspace"
        description="Structured research workspace supporting manual verification, public listings, spreadsheets, and n8n webhooks. Never fabricates contact info."
        badge={<Badge variant="info"><ShieldCheck className="h-3 w-3" /> Evidence-Only Policy</Badge>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><MapPin className="h-4 w-4 text-[#FF5C35]" /> Target Locations</CardTitle>
              <CardDescription>Primary: Chennai &amp; Coimbatore · Test: Tiruppur &amp; Karur</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {locations.map((loc) => (
                  <Badge key={`${loc.city}-${loc.state}`} variant={loc.priority === "primary" ? "default" : loc.priority === "test" ? "warning" : "secondary"}>
                    {loc.city} ({loc.priority})
                  </Badge>
                ))}
              </div>
              <div className="flex gap-2">
                <Input placeholder="Add city (e.g. Madurai)" value={newCity} onChange={(e) => setNewCity(e.target.value)} className="h-8 text-xs" />
                <Input placeholder="State" value={newState} onChange={(e) => setNewState(e.target.value)} className="h-8 text-xs w-28" />
                <Button size="sm" onClick={addLocation}><Plus className="h-3.5 w-3.5" /></Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Target Industries</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <div className="font-semibold mb-1.5 text-[#FF5C35]">High Priority</div>
                <div className="flex flex-wrap gap-1">{DEFAULT_INDUSTRIES.high_priority.map((i) => <Badge key={i} variant="default">{i}</Badge>)}</div>
              </div>
              <div>
                <div className="font-semibold mb-1.5">Secondary Priority</div>
                <div className="flex flex-wrap gap-1">{DEFAULT_INDUSTRIES.secondary_priority.map((i) => <Badge key={i} variant="secondary">{i}</Badge>)}</div>
              </div>
              <div>
                <div className="font-semibold mb-1.5">White-Label Targets (2–50 emp)</div>
                <div className="flex flex-wrap gap-1">{DEFAULT_INDUSTRIES.white_label.map((i) => <Badge key={i} variant="info">{i}</Badge>)}</div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Search className="h-4 w-4 text-[#FF5C35]" /> Capture Verified Prospect</CardTitle>
            <CardDescription>Record real business details, source URL, and observed opportunities before saving into All Leads.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProspect} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><Label>Business Name *</Label><Input required value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></div>
                <div>
                  <Label>Location</Label>
                  <NativeSelect value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}>
                    {locations.map((l) => <option key={l.city} value={l.city}>{l.city}</option>)}
                  </NativeSelect>
                </div>
                <div>
                  <Label>Industry</Label>
                  <NativeSelect value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })}>
                    {[...DEFAULT_INDUSTRIES.high_priority, ...DEFAULT_INDUSTRIES.secondary_priority, ...DEFAULT_INDUSTRIES.white_label].map((i) => (
                      <option key={i} value={i}>{i}</option>
                    ))}
                  </NativeSelect>
                </div>
                <div><Label>Website</Label><Input placeholder="https://" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
                <div><Label>Verified Business Email</Label><Input type="email" value={form.business_email} onChange={(e) => setForm({ ...form, business_email: e.target.value })} /></div>
                <div><Label>Phone / WhatsApp</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                <div className="sm:col-span-2"><Label>Evidence / Source URL</Label><Input placeholder="https://maps.google.com/... or website URL" value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} /></div>
                <div className="sm:col-span-2"><Label>Suggested Service Opportunity</Label><Input placeholder="e.g. Business Website + Appointment Booking + Local SEO" value={form.service_requirement} onChange={(e) => setForm({ ...form, service_requirement: e.target.value })} /></div>
              </div>
              <div>
                <Label className="mb-1.5 block">Verified Opportunity Flags</Label>
                <div className="flex flex-wrap gap-1.5">
                  {OPPORTUNITY_FLAGS.map((flag) => {
                    const active = form.opportunities.includes(flag);
                    return (
                      <button
                        type="button"
                        key={flag}
                        onClick={() => setForm((p) => ({
                          ...p,
                          opportunities: active ? p.opportunities.filter((x) => x !== flag) : [...p.opportunities, flag],
                        }))}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] cursor-pointer ${active ? "border-[#FF5C35] bg-[#FF5C35]/10 text-[#d94320]" : "border-[var(--border)] text-[var(--muted-foreground)]"}`}
                      >
                        {flag}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.is_white_label} onChange={(e) => setForm({ ...form, is_white_label: e.target.checked })} />
                White-label agency target
              </label>
              <div><Label>Evidence Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Document verified observations only..." /></div>
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Verified Prospect"}</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
