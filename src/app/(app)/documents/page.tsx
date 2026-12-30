"use client";

import * as React from "react";
import { toast } from "sonner";
import { Files, Plus, Pencil, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";

interface DocRow {
  id: string;
  title: string;
  category: string;
  file_name: string | null;
  file_path: string | null;
  created_at: string;
  is_private: boolean;
}

const CATEGORIES = ["proposal", "quotation", "invoice", "receipt", "letterhead", "contract", "audit", "attachment", "other"] as const;

export default function DocumentsPage() {
  const [docs, setDocs] = React.useState<DocRow[]>([]);
  const [open, setOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<DocRow | null>(null);
  const [form, setForm] = React.useState({ title: "", category: "contract", file_name: "", is_private: true });

  const load = React.useCallback(async () => {
    const res = await apiFetch<{ documents: DocRow[] }>("/api/documents");
    setDocs(res.data?.documents ?? []);
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ title: "", category: "contract", file_name: "", is_private: true });
    setOpen(true);
  };

  const openEdit = (d: DocRow) => {
    setEditingId(d.id);
    setForm({
      title: d.title,
      category: d.category,
      file_name: d.file_name || "",
      is_private: d.is_private,
    });
    setOpen(true);
  };

  const saveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      const res = await apiFetch(`/api/documents/${editingId}`, { method: "PATCH", body: JSON.stringify(form) });
      if (res.error) { toast.error(res.error); return; }
      toast.success("Document updated.");
    } else {
      const res = await apiFetch("/api/documents", { method: "POST", body: JSON.stringify(form) });
      if (res.error) { toast.error(res.error); return; }
      toast.success("Document added.");
    }
    setOpen(false);
    setEditingId(null);
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await apiFetch(`/api/documents/${deleteTarget.id}`, { method: "DELETE" });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Deleted "${deleteTarget.title}".`);
    setDeleteTarget(null);
    load();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Document Library"
        description="Private, RLS-protected agency files and document records stored in Supabase."
        actions={<Button size="sm" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Add Document</Button>}
      />
      {docs.length === 0 ? (
        <EmptyState
          icon={Files}
          title="No documents added yet"
          description="Add contracts, proposals, attachments, or generated document records here."
          action={<Button size="sm" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Add Document</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {docs.map((d) => (
            <Card key={d.id}>
              <CardContent className="p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold truncate">{d.title}</span>
                  <Badge variant="outline">{d.category}</Badge>
                </div>
                <div className="text-[var(--muted-foreground)]">{d.file_name || "Document record"} · {formatDateIN(d.created_at)}</div>
                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--border)]">
                  <Button size="sm" variant="outline" onClick={() => openEdit(d)}><Pencil className="h-3 w-3" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => setDeleteTarget(d)} title="Delete document"><Trash2 className="h-3 w-3 text-red-500" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? "Edit Document" : "Add Document"}</DialogTitle></DialogHeader>
          <form onSubmit={saveDoc} className="space-y-3 text-xs">
            <div><Label>Title *</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div>
              <Label>Category</Label>
              <NativeSelect value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </NativeSelect>
            </div>
            <div><Label>File Name / Reference</Label><Input value={form.file_name} onChange={(e) => setForm({ ...form, file_name: e.target.value })} placeholder="e.g. NDA-Client-2026.pdf" /></div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.is_private} onChange={(e) => setForm({ ...form, is_private: e.target.checked })} />
              Private (restricted to organisation members)
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">{editingId ? "Update Document" : "Save Document"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Document?</DialogTitle></DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)]">This removes <strong>{deleteTarget?.title}</strong> from the Document Library.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
