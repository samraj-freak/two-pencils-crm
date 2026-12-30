"use client";

import * as React from "react";
import { toast } from "sonner";
import { Package, Plus, Shield } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatINR } from "@/lib/utils";
import type { ServiceItem } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

export default function ServicesPage() {
  const [services, setServices] = React.useState<ServiceItem[]>([]);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    category: "Website Development",
    name: "",
    billing_type: "one_time",
    unit_label: "project",
    default_price: "0",
    description: "",
  });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ services: ServiceItem[] }>("/api/services");
    setServices(res.data?.services ?? []);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/services", {
      method: "POST",
      body: JSON.stringify({ ...form, default_price: Number(form.default_price || 0) }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Service added.");
    setOpen(false);
    setForm({ category: "Website Development", name: "", billing_type: "one_time", unit_label: "project", default_price: "0", description: "" });
    load();
  };

  const categories = Array.from(new Set(services.map((s) => s.category)));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Service & Pricing Catalogue"
        description="Editable internal pricing defaults in INR. Never published publicly without explicit approval."
        badge={<Badge variant="warning"><Shield className="h-3 w-3" /> Internal Only</Badge>}
        actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" /> Add Service</Button>}
      />

      {services.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No catalogue records loaded"
          description="Run supabase/migrations/0003_seed_defaults.sql to populate Two Pencils' default INR pricing catalogue (Landing Page ₹3,500 through Launch Pro ₹44,999)."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {categories.map((cat) => (
            <Card key={cat}>
              <CardHeader><CardTitle>{cat}</CardTitle></CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-[var(--border)]">
                    {services.filter((s) => s.category === cat).map((s) => (
                      <tr key={s.id} className="hover:bg-[var(--surface)]/60">
                        <td className="px-5 py-2.5">
                          <div className="font-medium">{s.name}</div>
                          <div className="text-[10px] text-[var(--muted-foreground)]">{s.code} · {s.billing_type.replaceAll("_", " ")}</div>
                        </td>
                        <td className="px-5 py-2.5 text-right font-semibold tabular-nums">
                          {formatINR(s.default_price)}
                          <span className="text-[10px] font-normal text-[var(--muted-foreground)]"> / {s.unit_label}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Custom Service</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3 text-xs">
            <div><Label>Category *</Label><Input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div><Label>Service Name *</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label>Billing</Label>
                <NativeSelect value={form.billing_type} onChange={(e) => setForm({ ...form, billing_type: e.target.value })}>
                  <option value="one_time">One-time</option><option value="monthly">Monthly</option><option value="per_unit">Per unit</option><option value="package">Package</option>
                </NativeSelect>
              </div>
              <div><Label>Unit Label</Label><Input value={form.unit_label} onChange={(e) => setForm({ ...form, unit_label: e.target.value })} /></div>
              <div><Label>Price (INR)</Label><Input type="number" min="0" value={form.default_price} onChange={(e) => setForm({ ...form, default_price: e.target.value })} /></div>
            </div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Service</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
