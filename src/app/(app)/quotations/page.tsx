"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { FileSpreadsheet, Plus, Download, Trash2, ArrowRightCircle, FolderPlus, Pencil } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { calculateDocumentTotals } from "@/lib/domain";
import { exportQuotationPDF } from "@/lib/pdf";
import { DEFAULT_TERMS_AND_CONDITIONS } from "@/lib/constants";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { Organisation, Quotation, ServiceItem } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

interface LineItemDraft {
  title: string;
  description: string;
  quantity: number;
  unit_label: string;
  unit_price: number;
}

const EMPTY_FORM = {
  lead_id: "",
  title: "",
  recipient_name: "",
  recipient_company: "",
  recipient_email: "",
  recipient_phone: "",
  recipient_address: "",
  template_style: "modern_agency" as "minimal_corporate" | "premium_creative" | "modern_agency",
  description: "",
  scope_of_work: "",
  deliverables: "",
  delivery_timeline: "2–3 weeks from advance payment",
  discount_type: "flat" as "flat" | "percent",
  discount_value: "0",
  gst_enabled: false,
  gst_rate: "18",
  include_upi_qr: false,
  terms_and_conditions: DEFAULT_TERMS_AND_CONDITIONS,
};

function QuotationsContent() {
  const searchParams = useSearchParams();
  const [quotations, setQuotations] = React.useState<Quotation[]>([]);
  const [services, setServices] = React.useState<ServiceItem[]>([]);
  const [org, setOrg] = React.useState<Partial<Organisation> | undefined>(undefined);
  const [open, setOpen] = React.useState(() => searchParams.get("new") === "1");
  const [statusFilter, setStatusFilter] = React.useState(() => searchParams.get("status") || "all");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Quotation | null>(null);
  const [leadChoices, setLeadChoices] = React.useState<{id:string;business_name:string;lead_code:string}[]>([]);
  React.useEffect(() => {
    if (!open) return;
    apiFetch<{leads: typeof leadChoices}>("/api/leads").then(r => {
      if (r.error) toast.error(r.error);
      else setLeadChoices(r.data?.leads ?? []);
    });
  }, [open]);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [items, setItems] = React.useState<LineItemDraft[]>([
    { title: "", description: "", quantity: 1, unit_label: "project", unit_price: 0 },
  ]);

  React.useEffect(() => {
    if (searchParams.get("new") === "1") setOpen(true);
    const st = searchParams.get("status");
    if (st) setStatusFilter(st);
  }, [searchParams]);

  const load = React.useCallback(async () => {
    const [qRes, sRes, orgRes] = await Promise.all([
      apiFetch<{ quotations: Quotation[] }>("/api/quotations"),
      apiFetch<{ services: ServiceItem[] }>("/api/services"),
      apiFetch<{ organisation: Partial<Organisation> | null }>("/api/settings"),
    ]);
    setQuotations(qRes.data?.quotations ?? []);
    setServices(sRes.data?.services ?? []);
    if (orgRes.data?.organisation) setOrg(orgRes.data.organisation);
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const totals = calculateDocumentTotals({
    items,
    discountType: form.discount_type,
    discountValue: Number(form.discount_value || 0),
    gstEnabled: form.gst_enabled,
    gstRate: Number(form.gst_rate || 18),
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setItems([{ title: "", description: "", quantity: 1, unit_label: "project", unit_price: 0 }]);
    setOpen(true);
  };

  const openEdit = (q: Quotation) => {
    setEditingId(q.id);
    setForm({
      lead_id: q.lead_id || "",
      title: q.title,
      recipient_name: q.recipient_name,
      recipient_company: q.recipient_company || "",
      recipient_email: q.recipient_email || "",
      recipient_phone: q.recipient_phone || "",
      recipient_address: q.recipient_address || "",
      template_style: q.template_style,
      description: q.description || "",
      scope_of_work: q.scope_of_work || "",
      deliverables: (q.deliverables ?? []).join("\n"),
      delivery_timeline: q.delivery_timeline || "",
      discount_type: q.discount_type || "flat",
      discount_value: String(q.discount_value ?? 0),
      gst_enabled: Boolean(q.gst_enabled),
      gst_rate: String(q.gst_rate ?? 18),
      include_upi_qr: Boolean(q.include_upi_qr),
      terms_and_conditions: q.terms_and_conditions || DEFAULT_TERMS_AND_CONDITIONS,
    });
    setItems(
      q.items && q.items.length > 0
        ? q.items.map((it) => ({
            title: it.title,
            description: it.description || "",
            quantity: Number(it.quantity || 1),
            unit_label: it.unit_label || "unit",
            unit_price: Number(it.unit_price || 0),
          }))
        : [{ title: "", description: "", quantity: 1, unit_label: "project", unit_price: 0 }]
    );
    setOpen(true);
  };

  const addServiceItem = (serviceId: string) => {
    const s = services.find((x) => x.id === serviceId);
    if (!s) return;
    setItems((prev) => [
      ...prev.filter((i) => i.title.trim() !== ""),
      { title: s.name, description: s.description || "", quantity: 1, unit_label: s.unit_label, unit_price: Number(s.default_price) },
    ]);
  };

  const saveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((i) => i.title.trim());
    if (validItems.length === 0) {
      toast.error("Add at least one line item.");
      return;
    }
    const payload = {
      ...form,
      lead_id: form.lead_id || null,
      deliverables: form.deliverables.split("\n").map((s) => s.trim()).filter(Boolean),
      discount_value: Number(form.discount_value || 0),
      gst_rate: Number(form.gst_rate || 18),
      items: validItems,
    };

    if (editingId) {
      const res = await apiFetch<{ quotation: Quotation }>(`/api/quotations/${editingId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if (res.error) { toast.error(res.error); return; }
      toast.success(`Quotation ${res.data?.quotation.quotation_number} updated.`);
    } else {
      const res = await apiFetch<{ quotation: Quotation }>("/api/quotations", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (res.error) { toast.error(res.error); return; }
      toast.success(`Quotation ${res.data?.quotation.quotation_number} created.`);
    }
    setOpen(false);
    setEditingId(null);
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await apiFetch(`/api/quotations/${deleteTarget.id}`, { method: "DELETE" });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Deleted ${deleteTarget.quotation_number}.`);
    setDeleteTarget(null);
    load();
  };

  const runAction = async (id: string, body: Record<string, unknown>, msg: string) => {
    const res = await apiFetch(`/api/quotations/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    if (res.error) { toast.error(res.error); return; }
    toast.success(msg);
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quotations"
        description="Auto-numbered INR quotations (TP-QTN-YYYY-XXXX) with 3 A4 PDF templates, Indian numbering in words, optional GST & UPI QR."
        actions={
          <div className="flex items-center gap-2">
            <NativeSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 w-[140px] text-xs">
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
            </NativeSelect>
            <Button size="sm" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> New Quotation</Button>
          </div>
        }
      />

      {quotations.filter((q) => statusFilter === "all" || q.status === statusFilter).length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No quotations created yet"
          description="Generate professional Two Pencils quotations with service catalogue autofill, live totals, and A4 PDF export."
          action={<Button size="sm" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> New Quotation</Button>}
        />
      ) : (
        <div className="space-y-2.5">
          {quotations
            .filter((q) => statusFilter === "all" || q.status === statusFilter)
            .map((q) => (
            <Card key={q.id}>
              <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{q.quotation_number}</span>
                    <span className="font-medium">{q.title}</span>
                    <Badge variant={q.status === "accepted" ? "success" : q.status === "rejected" ? "danger" : "secondary"}>{q.status}</Badge>
                    <Badge variant="outline">{q.template_style.replaceAll("_", " ")}</Badge>
                  </div>
                  <div className="text-[var(--muted-foreground)]">
                    {q.recipient_company || q.recipient_name} · Issued {formatDateIN(q.issue_date)} · Valid until {formatDateIN(q.valid_until)} · v{q.version_number}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold tabular-nums mr-2">{formatINR(q.grand_total)}</span>
                  <Button size="sm" variant="outline" onClick={() => exportQuotationPDF(q, org)}>
                    <Download className="h-3.5 w-3.5" /> PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(q)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setDeleteTarget(q)} title="Delete quotation">
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                  {q.status === "draft" && (
                    <Button size="sm" variant="outline" onClick={() => runAction(q.id, { status: "sent" }, "Marked sent")}>Mark Sent</Button>
                  )}
                  {q.status === "sent" && (
                    <Button size="sm" onClick={() => runAction(q.id, { status: "accepted" }, "Quotation accepted!")}>Accept</Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => runAction(q.id, { action: "convert_to_invoice", invoice_type: "advance" }, "50% advance invoice created")}>
                    <ArrowRightCircle className="h-3.5 w-3.5" /> → Invoice
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => runAction(q.id, { action: "convert_to_project" }, "Project created")}>
                    <FolderPlus className="h-3.5 w-3.5" /> → Project
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent maxWidth="max-w-3xl">
          <DialogHeader><DialogTitle>{editingId ? "Edit Quotation" : "Create Quotation"}</DialogTitle></DialogHeader>
          <form onSubmit={saveQuotation} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>Project Title *</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Business Website Redesign" /></div>
              <div>
                <Label>Template Style</Label>
                <NativeSelect value={form.template_style} onChange={(e) => setForm({ ...form, template_style: e.target.value as typeof form.template_style })}>
                  <option value="modern_agency">Modern Agency</option>
                  <option value="premium_creative">Premium Creative</option>
                  <option value="minimal_corporate">Minimal Corporate</option>
                </NativeSelect>
              </div>
              <label>Linked lead (optional)
                <select className="block w-full rounded-md border bg-transparent p-2" value={form.lead_id}
                  onChange={e => setForm({...form, lead_id:e.target.value})}>
                  <option value="">No linked lead</option>
                  {leadChoices.map(l => <option key={l.id} value={l.id}>{l.business_name} · {l.lead_code}</option>)}
                </select>
              </label>
              <div><Label>Recipient Name *</Label><Input required value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} /></div>
              <div><Label>Company Name</Label><Input value={form.recipient_company} onChange={(e) => setForm({ ...form, recipient_company: e.target.value })} /></div>
              <div><Label>Email</Label><Input type="email" value={form.recipient_email} onChange={(e) => setForm({ ...form, recipient_email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={form.recipient_phone} onChange={(e) => setForm({ ...form, recipient_phone: e.target.value })} /></div>
            </div>

            <div className="rounded-lg border border-[var(--border)] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">Line Items</span>
                <div className="flex gap-2">
                  {services.length > 0 && (
                    <NativeSelect defaultValue="" onChange={(e) => { addServiceItem(e.target.value); e.target.value = ""; }} className="h-8 text-xs w-[210px]">
                      <option value="">+ Add from catalogue...</option>
                      {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({formatINR(s.default_price)})</option>)}
                    </NativeSelect>
                  )}
                  <Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, { title: "", description: "", quantity: 1, unit_label: "unit", unit_price: 0 }])}>
                    <Plus className="h-3 w-3" /> Row
                  </Button>
                </div>
              </div>
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-5 h-8 text-xs" placeholder="Item title" value={it.title} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, title: e.target.value } : x))} />
                  <Input className="col-span-2 h-8 text-xs" type="number" min="1" value={it.quantity} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                  <Input className="col-span-3 h-8 text-xs" type="number" min="0" value={it.unit_price} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, unit_price: Number(e.target.value) } : x))} />
                  <Button type="button" variant="ghost" size="icon" className="col-span-2 h-8" onClick={() => setItems(items.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <Label>Discount Type</Label>
                <NativeSelect value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value as "flat" | "percent" })}>
                  <option value="flat">Flat (₹)</option><option value="percent">Percent (%)</option>
                </NativeSelect>
              </div>
              <div><Label>Discount Value</Label><Input type="number" min="0" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} /></div>
              <label className="flex items-center gap-2 pb-2">
                <input type="checkbox" checked={form.gst_enabled} onChange={(e) => setForm({ ...form, gst_enabled: e.target.checked })} />
                Apply GST ({form.gst_rate}%)
              </label>
            </div>

            <div className="rounded-lg bg-[var(--surface)] border border-[var(--border)] p-3 space-y-1 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(totals.subtotal)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>- {formatINR(totals.discountAmount)}</span></div>
              {form.gst_enabled && <div className="flex justify-between"><span>GST ({totals.gstRate}%)</span><span>{formatINR(totals.gstAmount)}</span></div>}
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-[var(--border)]">
                <span>Grand Total</span><span className="text-[#FF5C35]">{formatINR(totals.grandTotal)}</span>
              </div>
              <div className="text-[11px] italic text-[var(--muted-foreground)]">{totals.amountInWords}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>Scope of Work</Label><Textarea value={form.scope_of_work} onChange={(e) => setForm({ ...form, scope_of_work: e.target.value })} /></div>
              <div><Label>Deliverables (one per line)</Label><Textarea value={form.deliverables} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} /></div>
            </div>
            <div><Label>Terms &amp; Conditions</Label><Textarea className="min-h-[120px]" value={form.terms_and_conditions} onChange={(e) => setForm({ ...form, terms_and_conditions: e.target.value })} /></div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.include_upi_qr} onChange={(e) => setForm({ ...form, include_upi_qr: e.target.checked })} />
              Include UPI QR Code in PDF (when UPI ID is set in Settings)
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">{editingId ? "Update Quotation" : "Save Quotation"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Quotation {deleteTarget?.quotation_number}?</DialogTitle></DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)]">
            This removes <strong>{deleteTarget?.title}</strong> from active quotations.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function QuotationsPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-xs text-[var(--muted-foreground)]">Loading quotations...</div>}>
      <QuotationsContent />
    </React.Suspense>
  );
}
