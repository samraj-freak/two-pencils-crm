"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
  Plus, Upload, Download, Search, Archive, RotateCcw,
  MessageCircle, ExternalLink, Trash2, Users,
} from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { OPPORTUNITY_FLAGS, PIPELINE_STAGES } from "@/lib/constants";
import { buildWhatsAppLink, calculateLeadScore } from "@/lib/domain";
import { formatDateIN, formatINR, safeCsvCell } from "@/lib/utils";
import type { Lead } from "@/lib/types";
import { PageHeader, EmptyState, Skeleton } from "@/components/ui/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LeadImportDialog } from "@/components/leads/import-dialog";

const EMPTY_FORM = {
  business_name: "", contact_person: "", designation: "", business_email: "",
  phone: "", whatsapp: "", website: "", instagram: "", linkedin: "", gbp_link: "",
  industry: "", city: "Chennai", state: "Tamil Nadu", country: "India", area: "",
  lead_source: "Manual Research", source_url: "", service_requirement: "",
  estimated_value: "0", priority: "medium", status: "new_lead",
  is_white_label: false, notes: "", tags: "", opportunities: [] as string[],
};

function LeadsContent() {
  const searchParams = useSearchParams();
  const [leads, setLeads] = React.useState<Lead[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [q, setQ] = React.useState(() => searchParams.get("q") || "");
  const [statusFilter, setStatusFilter] = React.useState(() => searchParams.get("status") || "all");
  const [cityFilter, setCityFilter] = React.useState(() => searchParams.get("city") || "all");
  const [tierFilter, setTierFilter] = React.useState(() => searchParams.get("score_tier") || "all");
  const [sortBy, setSortBy] = React.useState(() => searchParams.get("sort") || "created_at");
  const [sortDir, setSortDir] = React.useState(() => searchParams.get("dir") || "desc");
  const [archived, setArchived] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [createOpen, setCreateOpen] = React.useState(() => searchParams.get("new") === "1");
  const [importOpen, setImportOpen] = React.useState(() => searchParams.get("import") === "1");
  const [detailLead, setDetailLead] = React.useState<Lead | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);
  const [scoringRules, setScoringRules] = React.useState<Record<string, number> | undefined>(undefined);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(100);
  const [totalCount, setTotalCount] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);

  React.useEffect(() => {
    const paramQ = searchParams.get("q");
    const paramStatus = searchParams.get("status");
    const paramNew = searchParams.get("new");
    const paramImport = searchParams.get("import");
    const paramSort = searchParams.get("sort");
    const paramDir = searchParams.get("dir");
    if (paramQ !== null) setQ(paramQ);
    if (paramStatus) setStatusFilter(paramStatus);
    if (paramSort) setSortBy(paramSort);
    if (paramDir) setSortDir(paramDir);
    if (paramNew === "1") setCreateOpen(true);
    if (paramImport === "1") setImportOpen(true);
  }, [searchParams]);

  React.useEffect(() => {
    apiFetch<{ settings: { lead_scoring_rules?: Record<string, number> } }>("/api/settings").then((r) => {
      if (r.data?.settings?.lead_scoring_rules) setScoringRules(r.data.settings.lead_scoring_rules);
    });
  }, []);

  const load = React.useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (statusFilter !== "all") sp.set("status", statusFilter);
    if (cityFilter !== "all") sp.set("city", cityFilter);
    if (tierFilter !== "all") sp.set("score_tier", tierFilter);
    if (sortBy) sp.set("sort", sortBy);
    if (sortDir) sp.set("dir", sortDir);
    if (archived) sp.set("archived", "true");
    sp.set("page", String(page));
    sp.set("pageSize", String(pageSize));
    const res = await apiFetch<{
      leads: Lead[];
      totalCount?: number;
      page?: number;
      totalPages?: number;
    }>(`/api/leads?${sp.toString()}`);
    if (res.data) {
      setLeads(res.data.leads);
      setTotalCount(res.data.totalCount ?? res.data.leads.length);
      setTotalPages(res.data.totalPages ?? 1);
    } else {
      setLeads([]);
      setTotalCount(0);
      setTotalPages(1);
    }
    setLoading(false);
  }, [q, statusFilter, cityFilter, tierFilter, sortBy, sortDir, archived, page, pageSize]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await apiFetch<{ lead: Lead }>("/api/leads", {
      method: "POST",
      body: JSON.stringify({
        ...form,
        estimated_value: Number(form.estimated_value || 0),
        tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    });
    setSaving(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Lead ${res.data?.lead.lead_code} created.`);
    setCreateOpen(false);
    setForm(EMPTY_FORM);
    load();
  };

  const handleBulk = async (action: string, value?: string) => {
    if (selectedIds.length === 0) return;
    const res = await apiFetch("/api/leads/bulk", {
      method: "POST",
      body: JSON.stringify({ action, ids: selectedIds, value }),
    });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Updated ${selectedIds.length} lead(s).`);
    setSelectedIds([]);
    load();
  };

  const exportCSV = () => {
    const cols = ["lead_code", "business_name", "contact_person", "business_email", "phone", "city", "industry", "service_requirement", "estimated_value", "lead_score", "status", "priority", "lead_source"];
    const lines = [
      cols.join(","),
      ...leads.map((l) => cols.map((c) => safeCsvCell((l as unknown as Record<string, unknown>)[c])).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `two-pencils-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = () => {
    const ws = XLSX.utils.json_to_sheet(leads.map((l) => ({
      "Lead ID": l.lead_code,
      "Business Name": l.business_name,
      "Contact Person": l.contact_person ?? "",
      "Email": l.business_email ?? "",
      "Phone": l.phone ?? "",
      "WhatsApp": l.whatsapp ?? "",
      "Website": l.website ?? "",
      "City": l.city ?? "",
      "Industry": l.industry ?? "",
      "Service": l.service_requirement ?? "",
      "Estimated Value (INR)": l.estimated_value,
      "Score": l.lead_score,
      "Status": l.status,
      "Source": l.lead_source ?? "",
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Leads");
    XLSX.writeFile(wb, `two-pencils-leads-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const scorePreview = detailLead
    ? calculateLeadScore({
        service_requirement: detailLead.service_requirement,
        opportunities: detailLead.opportunities,
        contact_person: detailLead.contact_person,
        designation: detailLead.designation,
        business_email: detailLead.business_email,
        email_verification_status: detailLead.email_verification_status,
        notes: detailLead.notes,
        estimated_value: detailLead.estimated_value,
        industry: detailLead.industry,
        status: detailLead.status,
      }, scoringRules as Parameters<typeof calculateLeadScore>[1])
    : null;

  const cities = Array.from(new Set(leads.map((l) => l.city).filter(Boolean))) as string[];

  return (
    <div className="space-y-5">
      <PageHeader
        title={archived ? "Archived Leads" : "All Leads"}
        description="Complete lead management with duplicate detection, scoring transparency, Excel/CSV import, and bulk actions."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setArchived(!archived)}>
              {archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
              {archived ? "Show Active" : "Archived"}
            </Button>
            <Button variant="outline" size="sm" onClick={exportCSV} disabled={leads.length === 0}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportExcel} disabled={leads.length === 0}>
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-3.5 w-3.5" /> Import Excel
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Lead
            </Button>
          </>
        }
      />

      {/* Filter Bar */}
      <Card>
        <CardContent className="p-3.5 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[var(--muted-foreground)]" />
            <Input
              placeholder="Search business, contact, email, city, lead ID..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>
          <NativeSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-[150px] h-8 text-xs">
            <option value="all">All Stages</option>
            {PIPELINE_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </NativeSelect>
          <NativeSelect value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="w-[130px] h-8 text-xs">
            <option value="all">All Cities</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </NativeSelect>
          <NativeSelect value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="w-[140px] h-8 text-xs">
            <option value="all">All Scores</option>
            <option value="hot">Hot (80–100)</option>
            <option value="warm">Warm (60–79)</option>
            <option value="potential">Potential (40–59)</option>
            <option value="low_priority">Low Priority (0–39)</option>
          </NativeSelect>
        </CardContent>
      </Card>

      {/* Bulk Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FF5C35]/40 bg-[#FF5C35]/5 px-4 py-2 text-xs">
          <span className="font-medium">{selectedIds.length} lead(s) selected</span>
          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" variant="outline" onClick={() => handleBulk("status", "qualified")}>Mark Qualified</Button>
            <Button size="sm" variant="outline" onClick={() => handleBulk("status", "contacted")}>Mark Contacted</Button>
            <Button size="sm" variant="outline" onClick={() => handleBulk("priority", "high")}>Set High Priority</Button>
            {archived ? (
              <Button size="sm" variant="outline" onClick={() => handleBulk("restore")}>Restore</Button>
            ) : (
              <Button size="sm" variant="destructive" onClick={() => handleBulk("archive")}><Trash2 className="h-3 w-3" /> Archive</Button>
            )}
          </div>
        </div>
      )}

      {/* Table */}
      <Card>
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-4 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : leads.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Users}
                title="No leads yet"
                description="Add a lead manually or import your existing Two_Pencils_Day1.xlsx spreadsheet with full duplicate detection."
                action={
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-3.5 w-3.5" /> Import Excel</Button>
                    <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> Add Lead</Button>
                  </div>
                }
              />
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]">
                <tr>
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === leads.length && leads.length > 0}
                      onChange={(e) => setSelectedIds(e.target.checked ? leads.map((l) => l.id) : [])}
                    />
                  </th>
                  <th className="p-3 font-medium">ID / Business</th>
                  <th className="p-3 font-medium">Contact</th>
                  <th className="p-3 font-medium">City / Industry</th>
                  <th className="p-3 font-medium">Stage</th>
                  <th className="p-3 font-medium">Score</th>
                  <th className="p-3 font-medium text-right">Est. Value</th>
                  <th className="p-3 font-medium">Follow-up</th>
                  <th className="p-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {leads.map((l) => {
                  const stage = PIPELINE_STAGES.find((s) => s.key === l.status);
                  return (
                    <tr key={l.id} className="hover:bg-[var(--surface)]/70">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(l.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, l.id] : prev.filter((id) => id !== l.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-3">
                        <button type="button" onClick={() => setDetailLead(l)} className="text-left hover:text-[#FF5C35] cursor-pointer">
                          <div className="font-semibold text-[var(--foreground)]">{l.business_name}</div>
                          <div className="text-[10px] text-[var(--muted-foreground)]">{l.lead_code}{l.is_white_label ? " · White-Label" : ""}</div>
                          {l.do_not_contact && <Badge variant="warning">{l.tags?.includes("Outreach hold") ? "Outreach on hold" : "Do not contact"}</Badge>}
                        </button>
                      </td>
                      <td className="p-3">
                        <div>{l.contact_person || "—"}</div>
                        <div className="text-[10px] text-[var(--muted-foreground)]">{l.business_email || l.phone || "—"}</div>
                      </td>
                      <td className="p-3">
                        <div>{l.city || "—"}</div>
                        <div className="text-[10px] text-[var(--muted-foreground)]">{l.industry || "—"}</div>
                      </td>
                      <td className="p-3">
                        <Badge variant={l.status === "won" ? "success" : l.status === "lost" ? "danger" : "secondary"}>
                          {stage?.label || l.status}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Badge variant={l.lead_score >= 80 ? "default" : l.lead_score >= 60 ? "warning" : "outline"}>
                          {l.lead_score}/100
                        </Badge>
                      </td>
                      <td className="p-3 text-right tabular-nums font-medium">{formatINR(l.estimated_value)}</td>
                      <td className="p-3">{formatDateIN(l.next_follow_up_at)}</td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {!l.do_not_contact && (l.whatsapp || l.phone) && (
                            <a
                              href={buildWhatsAppLink(l.whatsapp || l.phone, `Hello ${l.business_name} team, this is Two Pencils Design Studio.`)}
                              target="_blank"
                              rel="noreferrer"
                              title="Open WhatsApp click-to-chat"
                            >
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-emerald-600"><MessageCircle className="h-3.5 w-3.5" /></Button>
                            </a>
                          )}
                          {l.website && (
                            <a href={l.website.startsWith("http") ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer">
                              <Button variant="ghost" size="icon" className="h-7 w-7"><ExternalLink className="h-3.5 w-3.5" /></Button>
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {totalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-2.5 text-xs text-[var(--muted-foreground)]">
            <div>
              Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} total leads)
            </div>
            <div className="flex items-center gap-2">
              <NativeSelect
                value={String(pageSize)}
                onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                className="h-7 text-xs w-24"
              >
                <option value="50">50 / page</option>
                <option value="100">100 / page</option>
                <option value="250">250 / page</option>
              </NativeSelect>
              <Button size="sm" variant="outline" className="h-7 text-xs" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Add Lead Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent maxWidth="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add New Lead</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>Business Name *</Label><Input required value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></div>
              <div><Label>Contact Person</Label><Input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} /></div>
              <div><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
              <div><Label>Business Email</Label><Input type="email" value={form.business_email} onChange={(e) => setForm({ ...form, business_email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><Label>WhatsApp</Label><Input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} /></div>
              <div><Label>Website</Label><Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
              <div><Label>Industry</Label><Input placeholder="e.g. Dental clinics" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} /></div>
              <div><Label>City</Label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
              <div><Label>Estimated Value (INR)</Label><Input type="number" min="0" value={form.estimated_value} onChange={(e) => setForm({ ...form, estimated_value: e.target.value })} /></div>
              <div><Label>Service Requirement</Label><Input placeholder="e.g. Business Website, SEO" value={form.service_requirement} onChange={(e) => setForm({ ...form, service_requirement: e.target.value })} /></div>
              <div>
                <Label>Priority</Label>
                <NativeSelect value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
                </NativeSelect>
              </div>
              <div><Label>Source URL</Label><Input value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} /></div>
              <div><Label>Tags (comma separated)</Label><Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></div>
            </div>
            <div>
              <Label className="mb-1.5 block">Observed Opportunities (evidenced only)</Label>
              <div className="flex flex-wrap gap-1.5">
                {OPPORTUNITY_FLAGS.map((flag) => {
                  const active = form.opportunities.includes(flag);
                  return (
                    <button
                      type="button"
                      key={flag}
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          opportunities: active ? p.opportunities.filter((x) => x !== flag) : [...p.opportunities, flag],
                        }))
                      }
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
              Mark as White-Label Agency Target
            </label>
            <div><Label>Notes</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Lead"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lead Detail Modal with Transparent Score Breakdown */}
      <Dialog open={Boolean(detailLead)} onOpenChange={(o) => !o && setDetailLead(null)}>
        <DialogContent maxWidth="max-w-xl">
          {detailLead && (
            <>
              <DialogHeader>
                <DialogTitle>{detailLead.business_name}</DialogTitle>
                <div className="text-xs text-[var(--muted-foreground)]">
                  {detailLead.lead_code} · {detailLead.city || "—"} · {detailLead.industry || "—"}
                </div>
              </DialogHeader>
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border)] p-3">
                  <div><strong>Contact:</strong> {detailLead.contact_person || "—"}</div>
                  <div><strong>Email:</strong> {detailLead.business_email || "—"}</div>
                  <div><strong>Phone:</strong> {detailLead.phone || "—"}</div>
                  <div><strong>Est. Value:</strong> {formatINR(detailLead.estimated_value)}</div>
                </div>
                {scorePreview && (
                  <div className="rounded-lg border border-[var(--border)] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Rule-Based Score Breakdown</span>
                      <Badge variant="default">{scorePreview.totalScore}/100 · {scorePreview.tierLabel}</Badge>
                    </div>
                    <p className="text-[10px] text-[var(--muted-foreground)]">{scorePreview.disclaimer}</p>
                    <div className="space-y-1.5">
                      {scorePreview.breakdown.map((b) => (
                        <div key={b.key} className="flex items-start justify-between gap-2 text-[11px]">
                          <div>
                            <div className="font-medium">{b.criterion}</div>
                            <div className="text-[var(--muted-foreground)]">{b.reason}</div>
                          </div>
                          <span className="font-semibold tabular-nums shrink-0">{b.points}/{b.maxPoints}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter>
                {!detailLead.do_not_contact && (detailLead.whatsapp || detailLead.phone) && (
                  <a
                    href={buildWhatsAppLink(detailLead.whatsapp || detailLead.phone, `Hello ${detailLead.business_name} team, following up from Two Pencils Design Studio.`)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Button variant="outline"><MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> WhatsApp</Button>
                  </a>
                )}
                <Button onClick={() => setDetailLead(null)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <LeadImportDialog open={importOpen} onOpenChange={setImportOpen} onImported={load} />
    </div>
  );
}

export default function LeadsPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-xs text-[var(--muted-foreground)]">Loading leads...</div>}>
      <LeadsContent />
    </React.Suspense>
  );
}
