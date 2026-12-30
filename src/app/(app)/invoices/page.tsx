"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Receipt, Plus, Download, BadgeIndianRupee, Pencil, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { exportInvoicePDF, exportReceiptPDF } from "@/lib/pdf";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { Invoice, Organisation } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

interface InvItemDraft {
  title: string;
  quantity: number;
  unit_price: number;
}

const EMPTY_FORM = {
  recipient_name: "",
  recipient_company: "",
  recipient_email: "",
  invoice_type: "standard",
  due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  gst_enabled: false,
  gst_rate: "18",
  status: "draft",
};

function InvoicesContent() {
  const searchParams = useSearchParams();
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [org, setOrg] = React.useState<Partial<Organisation> | undefined>(undefined);
  const [createOpen, setCreateOpen] = React.useState(() => searchParams.get("new") === "1");

  React.useEffect(() => {
    if (searchParams.get("new") === "1") setCreateOpen(true);
  }, [searchParams]);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Invoice | null>(null);
  const [payInv, setPayInv] = React.useState<Invoice | null>(null);
  const [payForm, setPayForm] = React.useState({
    amount: "",
    payment_method: "upi",
    reference_number: "",
    payment_date: new Date().toISOString().slice(0, 10),
  });
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [items, setItems] = React.useState<InvItemDraft[]>([{ title: "", quantity: 1, unit_price: 0 }]);

  const load = React.useCallback(async () => {
    const [res, orgRes] = await Promise.all([
      apiFetch<{ invoices: Invoice[] }>("/api/invoices"),
      apiFetch<{ organisation: Partial<Organisation> | null }>("/api/settings"),
    ]);
    setInvoices(res.data?.invoices ?? []);
    if (orgRes.data?.organisation) setOrg(orgRes.data.organisation);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setItems([{ title: "", quantity: 1, unit_price: 0 }]);
    setCreateOpen(true);
  };

  const openEdit = (inv: Invoice) => {
    setEditingId(inv.id);
    setForm({
      recipient_name: inv.recipient_name,
      recipient_company: inv.recipient_company || "",
      recipient_email: inv.recipient_email || "",
      invoice_type: inv.invoice_type,
      due_date: inv.due_date,
      gst_enabled: Boolean(inv.gst_enabled),
      gst_rate: String(inv.gst_rate ?? 18),
      status: inv.status,
    });
    setItems(
      inv.items && inv.items.length > 0
        ? inv.items.map((it) => ({
            title: it.title,
            quantity: Number(it.quantity || 1),
            unit_price: Number(it.unit_price || 0),
          }))
        : [{ title: "", quantity: 1, unit_price: 0 }]
    );
    setCreateOpen(true);
  };

  const saveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((i) => i.title.trim());
    if (validItems.length === 0) {
      toast.error("Add at least one line item.");
      return;
    }
    const payload = {
      ...form,
      gst_rate: Number(form.gst_rate || 18),
      items: validItems,
    };

    if (editingId) {
      const res = await apiFetch(`/api/invoices/${editingId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if (res.error) { toast.error(res.error); return; }
      toast.success("Invoice updated.");
    } else {
      const res = await apiFetch("/api/invoices", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (res.error) { toast.error(res.error); return; }
      toast.success("Invoice created.");
    }
    setCreateOpen(false);
    setEditingId(null);
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await apiFetch(`/api/invoices/${deleteTarget.id}`, { method: "DELETE" });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Deleted ${deleteTarget.invoice_number}.`);
    setDeleteTarget(null);
    load();
  };

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInv) return;
    const res = await apiFetch<{
      payment: { receipt_number: string; amount: number; amount_in_words: string; payment_date: string; payment_method: string; reference_number?: string };
    }>(`/api/invoices/${payInv.id}/payments`, {
      method: "POST",
      body: JSON.stringify({ ...payForm, amount: Number(payForm.amount) }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Payment recorded — Receipt ${res.data?.payment.receipt_number}`);
    if (res.data?.payment) {
      exportReceiptPDF(
        {
          ...res.data.payment,
          invoice_number: payInv.invoice_number,
          recipient_name: payInv.recipient_company || payInv.recipient_name,
        },
        org
      );
    }
    setPayInv(null);
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        description="Advance, final, milestone, and recurring invoices with partial payment tracking & optional GST (disabled by default)."
        actions={<Button size="sm" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> New Invoice</Button>}
      />

      {invoices.length === 0 ? (
        <EmptyState icon={Receipt} title="No invoices yet" description="Convert an accepted quotation or create a direct invoice to track payments and receipts." />
      ) : (
        <div className="space-y-2.5">
          {invoices.map((inv) => (
            <Card key={inv.id}>
              <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{inv.invoice_number}</span>
                    <span>{inv.recipient_company || inv.recipient_name}</span>
                    <Badge variant={inv.status === "paid" ? "success" : inv.status === "overdue" ? "danger" : inv.status === "partially_paid" ? "warning" : "secondary"}>
                      {inv.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <div className="text-[var(--muted-foreground)]">
                    Issued {formatDateIN(inv.issue_date)} · Due {formatDateIN(inv.due_date)} · Paid {formatINR(inv.paid_amount)} · Balance {formatINR(inv.balance_due)}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm tabular-nums mr-2">{formatINR(inv.grand_total)}</span>
                  <Button size="sm" variant="outline" onClick={() => exportInvoicePDF(inv, org)}><Download className="h-3.5 w-3.5" /> PDF</Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(inv)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => setDeleteTarget(inv)} title="Delete invoice"><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
                  {inv.balance_due > 0 && inv.status !== "cancelled" && (
                    <Button size="sm" onClick={() => { setPayInv(inv); setPayForm({ ...payForm, amount: String(inv.balance_due) }); }}>
                      <BadgeIndianRupee className="h-3.5 w-3.5" /> Record Payment
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent maxWidth="max-w-xl">
          <DialogHeader><DialogTitle>{editingId ? "Edit Invoice" : "Create Invoice"}</DialogTitle></DialogHeader>
          <form onSubmit={saveInvoice} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label>Recipient Name *</Label><Input required value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} /></div>
              <div><Label>Company</Label><Input value={form.recipient_company} onChange={(e) => setForm({ ...form, recipient_company: e.target.value })} /></div>
              <div><Label>Email</Label><Input type="email" value={form.recipient_email} onChange={(e) => setForm({ ...form, recipient_email: e.target.value })} /></div>
              <div>
                <Label>Type</Label>
                <NativeSelect value={form.invoice_type} onChange={(e) => setForm({ ...form, invoice_type: e.target.value })}>
                  <option value="standard">Standard</option><option value="advance">Advance</option><option value="final">Final</option><option value="recurring">Recurring</option>
                </NativeSelect>
              </div>
              <div><Label>Due Date</Label><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
              {editingId && (
                <div>
                  <Label>Status</Label>
                  <NativeSelect value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="draft">Draft</option><option value="sent">Sent</option><option value="partially_paid">Partially Paid</option><option value="paid">Paid</option><option value="overdue">Overdue</option><option value="cancelled">Cancelled</option>
                  </NativeSelect>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[var(--border)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Line Items</span>
                <Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, { title: "", quantity: 1, unit_price: 0 }])}>
                  <Plus className="h-3 w-3" /> Row
                </Button>
              </div>
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-6 h-8 text-xs" placeholder="Item title" value={it.title} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, title: e.target.value } : x))} />
                  <Input className="col-span-2 h-8 text-xs" type="number" min="1" value={it.quantity} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                  <Input className="col-span-3 h-8 text-xs" type="number" min="0" value={it.unit_price} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, unit_price: Number(e.target.value) } : x))} />
                  <Button type="button" variant="ghost" size="icon" className="col-span-1 h-8" onClick={() => setItems(items.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.gst_enabled} onChange={(e) => setForm({ ...form, gst_enabled: e.target.checked })} />
              Apply GST (configurable in Settings — disabled by default)
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit">{editingId ? "Update Invoice" : "Create Invoice"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Invoice {deleteTarget?.invoice_number}?</DialogTitle></DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)]">
            This removes invoice <strong>{deleteTarget?.invoice_number}</strong> for <strong>{deleteTarget?.recipient_company || deleteTarget?.recipient_name}</strong>.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(payInv)} onOpenChange={(o) => !o && setPayInv(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Payment — {payInv?.invoice_number}</DialogTitle></DialogHeader>
          <form onSubmit={recordPayment} className="space-y-3 text-xs">
            <div><Label>Amount Received (INR) *</Label><Input required type="number" step="0.01" min="1" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Method</Label>
                <NativeSelect value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}>
                  <option value="upi">UPI</option><option value="bank_transfer">Bank Transfer</option><option value="neft_rtgs">NEFT/RTGS</option><option value="imps">IMPS</option><option value="card">Card</option><option value="cash">Cash</option>
                </NativeSelect>
              </div>
              <div><Label>Date</Label><Input type="date" value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} /></div>
            </div>
            <div><Label>Transaction Reference / UTR</Label><Input value={payForm.reference_number} onChange={(e) => setPayForm({ ...payForm, reference_number: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayInv(null)}>Cancel</Button>
              <Button type="submit">Save &amp; Download Receipt PDF</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-xs text-[var(--muted-foreground)]">Loading invoices...</div>}>
      <InvoicesContent />
    </React.Suspense>
  );
}
