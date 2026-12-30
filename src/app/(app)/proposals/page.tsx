"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { FileText, Plus, Pencil, Trash2, Download } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { exportQuotationPDF } from "@/lib/pdf";
import { formatDateIN, formatINR } from "@/lib/utils";
import type { Organisation, Quotation } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

export default function ProposalsPage() {
  const [proposals, setProposals] = React.useState<Quotation[]>([]);
  const [org, setOrg] = React.useState<Partial<Organisation> | undefined>(undefined);
  const [editing, setEditing] = React.useState<Quotation | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Quotation | null>(null);
  const [editForm, setEditForm] = React.useState({
    title: "",
    recipient_name: "",
    recipient_company: "",
    status: "draft",
    scope_of_work: "",
    description: "",
  });

  const load = React.useCallback(async () => {
    const [qRes, orgRes] = await Promise.all([
      apiFetch<{ quotations: Quotation[] }>("/api/quotations"),
      apiFetch<{ organisation: Partial<Organisation> | null }>("/api/settings"),
    ]);
    setProposals(
      (qRes.data?.quotations ?? []).filter((q) => q.template_style === "premium_creative" || q.scope_of_work)
    );
    if (orgRes.data?.organisation) setOrg(orgRes.data.organisation);
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const openEdit = (p: Quotation) => {
    setEditing(p);
    setEditForm({
      title: p.title,
      recipient_name: p.recipient_name,
      recipient_company: p.recipient_company || "",
      status: p.status,
      scope_of_work: p.scope_of_work || "",
      description: p.description || "",
    });
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const res = await apiFetch(`/api/quotations/${editing.id}`, {
      method: "PATCH",
      body: JSON.stringify(editForm),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Proposal ${editing.quotation_number} updated.`);
    setEditing(null);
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="Proposals"
        description="Scope-rich client proposals built on the Premium Creative quotation engine."
        actions={<Link href="/quotations"><Button size="sm"><Plus className="h-3.5 w-3.5" /> Create Proposal</Button></Link>}
      />
      {proposals.length === 0 ? (
        <EmptyState icon={FileText} title="No proposals yet" description="Create a quotation with Scope of Work or the Premium Creative template to manage it here." action={<Link href="/quotations"><Button size="sm">Open Quotations</Button></Link>} />
      ) : (
        <div className="space-y-2.5">
          {proposals.map((p) => (
            <Card key={p.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-sm">{p.quotation_number} — {p.title}</div>
                  <div className="text-[var(--muted-foreground)]">{p.recipient_company || p.recipient_name} · {formatDateIN(p.issue_date)}</div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary">{p.status}</Badge>
                  <span className="font-semibold tabular-nums mr-1">{formatINR(p.grand_total)}</span>
                  <Button size="sm" variant="outline" onClick={() => exportQuotationPDF(p, org)}><Download className="h-3.5 w-3.5" /> PDF</Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => setDeleteTarget(p)} title="Delete proposal"><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Proposal — {editing?.quotation_number}</DialogTitle></DialogHeader>
          <form onSubmit={saveEdit} className="space-y-3 text-xs">
            <div><Label>Title *</Label><Input required value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Recipient Name *</Label><Input required value={editForm.recipient_name} onChange={(e) => setEditForm({ ...editForm, recipient_name: e.target.value })} /></div>
              <div><Label>Company</Label><Input value={editForm.recipient_company} onChange={(e) => setEditForm({ ...editForm, recipient_company: e.target.value })} /></div>
            </div>
            <div>
              <Label>Status</Label>
              <NativeSelect value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                <option value="draft">Draft</option><option value="sent">Sent</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option>
              </NativeSelect>
            </div>
            <div><Label>Scope of Work</Label><Textarea value={editForm.scope_of_work} onChange={(e) => setEditForm({ ...editForm, scope_of_work: e.target.value })} /></div>
            <div><Label>Description</Label><Textarea value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit">Update Proposal</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Proposal {deleteTarget?.quotation_number}?</DialogTitle></DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)]">This removes <strong>{deleteTarget?.title}</strong> from active proposals.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
