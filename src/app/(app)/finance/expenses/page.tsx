"use client";

import * as React from "react";
import { toast } from "sonner";
import { CreditCard, Plus } from "lucide-react";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatINR } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

interface ExpenseRow { id: string; title: string; category: string; vendor: string | null; amount: number; expense_date: string }

export default function ExpensesPage() {
  const [expenses, setExpenses] = React.useState<ExpenseRow[]>([]);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ title: "", category: "software", vendor: "", amount: "", expense_date: new Date().toISOString().slice(0, 10) });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ expenses: ExpenseRow[] }>("/api/expenses");
    setExpenses(res.data?.expenses ?? []);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/expenses", { method: "POST", body: JSON.stringify({ ...form, amount: Number(form.amount) }) });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Expense recorded.");
    setOpen(false);
    setForm({ title: "", category: "software", vendor: "", amount: "", expense_date: new Date().toISOString().slice(0, 10) });
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Expenses" description="Track freelancer payouts, software subscriptions, marketing spend, and project costs." actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add Expense</Button>} />
      {expenses.length === 0 ? (
        <EmptyState icon={CreditCard} title="No expenses recorded" description="Add operating expenses or project costs to calculate accurate gross and net profit." />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[var(--border)] bg-[var(--surface)]"><tr><th className="p-3">Title</th><th className="p-3">Category</th><th className="p-3">Vendor</th><th className="p-3">Date</th><th className="p-3 text-right">Amount</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="p-3 font-medium">{e.title}</td>
                    <td className="p-3"><Badge variant="outline">{e.category.replaceAll("_", " ")}</Badge></td>
                    <td className="p-3">{e.vendor || "—"}</td>
                    <td className="p-3">{formatDateIN(e.expense_date)}</td>
                    <td className="p-3 text-right font-semibold tabular-nums">{formatINR(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Expense</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div><Label>Title *</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <NativeSelect value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {EXPENSE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </NativeSelect>
              </div>
              <div><Label>Vendor</Label><Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></div>
              <div><Label>Amount (INR) *</Label><Input required type="number" step="0.01" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div><Label>Date</Label><Input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Expense</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
