"use client";

import * as React from "react";
import { toast } from "sonner";
import { BadgeIndianRupee, Download, Pencil, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { amountToIndianWords } from "@/lib/domain";
import { exportReceiptPDF } from "@/lib/pdf";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { Organisation } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

interface PaymentRow {
  id: string;
  receipt_number: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference_number: string | null;
  notes?: string | null;
  invoices?: { invoice_number: string; recipient_name: string; recipient_company: string | null } | null;
}

export default function ReceiptsPage() {
  const [payments, setPayments] = React.useState<PaymentRow[]>([]);
  const [org, setOrg] = React.useState<Partial<Organisation> | undefined>(undefined);
  const [editing, setEditing] = React.useState<PaymentRow | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<PaymentRow | null>(null);
  const [editForm, setEditForm] = React.useState({
    amount: "",
    payment_date: "",
    payment_method: "upi",
    reference_number: "",
    notes: "",
  });

  const load = React.useCallback(async () => {
    const [r, o] = await Promise.all([
      apiFetch<{ payments: PaymentRow[] }>("/api/expenses"),
      apiFetch<{ organisation: Partial<Organisation> | null }>("/api/settings"),
    ]);
    setPayments(r.data?.payments ?? []);
    if (o.data?.organisation) setOrg(o.data.organisation);
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const openEdit = (p: PaymentRow) => {
    setEditing(p);
    setEditForm({
      amount: String(p.amount),
      payment_date: p.payment_date,
      payment_method: p.payment_method,
      reference_number: p.reference_number || "",
      notes: p.notes || "",
    });
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const res = await apiFetch(`/api/payments/${editing.id}`, {
      method: "PATCH",
      body: JSON.stringify({ ...editForm, amount: Number(editForm.amount) }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Receipt ${editing.receipt_number} updated & invoice balance recalculated.`);
    setEditing(null);
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await apiFetch(`/api/payments/${deleteTarget.id}`, { method: "DELETE" });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Deleted ${deleteTarget.receipt_number} & recalculated invoice balance.`);
    setDeleteTarget(null);
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Payment Receipts" description="Downloadable A4 PDF receipts generated automatically when invoice payments are recorded." />
      {payments.length === 0 ? (
        <EmptyState icon={BadgeIndianRupee} title="No payment receipts yet" description="Record a payment on an invoice to automatically generate an official Two Pencils receipt." />
      ) : (
        <div className="space-y-2.5">
          {payments.map((p) => (
            <Card key={p.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-sm">{p.receipt_number} — {formatINR(p.amount)}</div>
                  <div className="text-[var(--muted-foreground)]">
                    {p.invoices?.invoice_number} · {p.invoices?.recipient_company || p.invoices?.recipient_name || "Client"} · {formatDateIN(p.payment_date)} · {p.payment_method.toUpperCase()}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => exportReceiptPDF({
                      receipt_number: p.receipt_number,
                      invoice_number: p.invoices?.invoice_number || "—",
                      recipient_name: p.invoices?.recipient_company || p.invoices?.recipient_name || "Client",
                      amount: Number(p.amount),
                      amount_in_words: amountToIndianWords(Number(p.amount)),
                      payment_date: p.payment_date,
                      payment_method: p.payment_method,
                      reference_number: p.reference_number,
                    }, org)}
                  >
                    <Download className="h-3.5 w-3.5" /> Receipt PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => setDeleteTarget(p)} title="Delete receipt"><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Receipt — {editing?.receipt_number}</DialogTitle></DialogHeader>
          <form onSubmit={saveEdit} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Amount (INR) *</Label><Input required type="number" step="0.01" min="1" value={editForm.amount} onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })} /></div>
              <div><Label>Payment Date</Label><Input type="date" value={editForm.payment_date} onChange={(e) => setEditForm({ ...editForm, payment_date: e.target.value })} /></div>
              <div>
                <Label>Method</Label>
                <NativeSelect value={editForm.payment_method} onChange={(e) => setEditForm({ ...editForm, payment_method: e.target.value })}>
                  <option value="upi">UPI</option><option value="bank_transfer">Bank Transfer</option><option value="neft_rtgs">NEFT/RTGS</option><option value="imps">IMPS</option><option value="card">Card</option><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="other">Other</option>
                </NativeSelect>
              </div>
              <div><Label>Transaction Ref / UTR</Label><Input value={editForm.reference_number} onChange={(e) => setEditForm({ ...editForm, reference_number: e.target.value })} /></div>
            </div>
            <div><Label>Notes</Label><Textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit">Update Receipt</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Receipt {deleteTarget?.receipt_number}?</DialogTitle></DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)]">
            Deleting this payment receipt will automatically recalculate the parent invoice&apos;s balance due.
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
