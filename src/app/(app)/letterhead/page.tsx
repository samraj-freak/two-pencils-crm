"use client";

import * as React from "react";
import { toast } from "sonner";
import { FileSignature, Download, FileText, Save, Printer, Plus, Pencil, Trash2 } from "lucide-react";
import { BUSINESS_INFO, LETTERHEAD_TEMPLATES } from "@/lib/constants";
import { exportLetterheadDOCX, exportLetterheadPDF } from "@/lib/pdf";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN } from "@/lib/utils";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

function stripHtml(html: string): string {
  return html
    .replace(/<\/(p|li|h\d)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

interface SavedLetterhead {
  id: string;
  reference_number: string;
  template_type: string;
  title: string;
  recipient_name: string | null;
  recipient_company: string | null;
  recipient_address: string | null;
  issue_date: string;
  subject: string;
  body_html: string;
  signatory_name: string | null;
  signatory_title: string | null;
}

export default function LetterheadPage() {
  const [savedList, setSavedList] = React.useState<SavedLetterhead[]>([]);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<SavedLetterhead | null>(null);
  const [templateKey, setTemplateKey] = React.useState<string>(LETTERHEAD_TEMPLATES[0].key);
  const [form, setForm] = React.useState({
    reference_number: "",
    issue_date: new Date().toISOString().slice(0, 10),
    recipient_name: "",
    recipient_company: "",
    recipient_address: "",
    subject: LETTERHEAD_TEMPLATES[0].subject as string,
    body: stripHtml(LETTERHEAD_TEMPLATES[0].body),
    signatory_name: BUSINESS_INFO.founder as string,
    signatory_title: `Founder, ${BUSINESS_INFO.name}`,
  });

  const loadSaved = React.useCallback(async () => {
    const res = await apiFetch<{ letterheads: SavedLetterhead[] }>("/api/letterheads");
    setSavedList(res.data?.letterheads ?? []);
  }, []);

  React.useEffect(() => { loadSaved(); }, [loadSaved]);

  const resetNew = () => {
    setEditingId(null);
    setTemplateKey(LETTERHEAD_TEMPLATES[0].key);
    setForm({
      reference_number: "",
      issue_date: new Date().toISOString().slice(0, 10),
      recipient_name: "",
      recipient_company: "",
      recipient_address: "",
      subject: LETTERHEAD_TEMPLATES[0].subject,
      body: stripHtml(LETTERHEAD_TEMPLATES[0].body),
      signatory_name: BUSINESS_INFO.founder,
      signatory_title: `Founder, ${BUSINESS_INFO.name}`,
    });
  };

  const applyTemplate = (key: string) => {
    setTemplateKey(key);
    const tpl = LETTERHEAD_TEMPLATES.find((t) => t.key === key);
    if (tpl) {
      setForm((p) => ({ ...p, subject: tpl.subject, body: stripHtml(tpl.body) }));
    }
  };

  const loadIntoEditor = (lh: SavedLetterhead) => {
    setEditingId(lh.id);
    setTemplateKey(lh.template_type || LETTERHEAD_TEMPLATES[0].key);
    setForm({
      reference_number: lh.reference_number,
      issue_date: lh.issue_date,
      recipient_name: lh.recipient_name || "",
      recipient_company: lh.recipient_company || "",
      recipient_address: lh.recipient_address || "",
      subject: lh.subject,
      body: stripHtml(lh.body_html),
      signatory_name: lh.signatory_name || BUSINESS_INFO.founder,
      signatory_title: lh.signatory_title || `Founder, ${BUSINESS_INFO.name}`,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const saveRecord = async () => {
    const bodyHtml = form.body.split("\n").map((l) => `<p>${escapeHtml(l)}</p>`).join("");
    if (editingId) {
      const res = await apiFetch<{ letterhead: SavedLetterhead }>(`/api/letterheads/${editingId}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...form,
          template_type: templateKey,
          title: form.subject,
          body_html: bodyHtml,
        }),
      });
      if (res.error) { toast.error(res.error); return; }
      toast.success(`Letterhead ${res.data?.letterhead.reference_number} updated.`);
    } else {
      const res = await apiFetch<{ letterhead: SavedLetterhead }>("/api/letterheads", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          reference_number: form.reference_number.trim() || undefined,
          template_type: templateKey,
          body_html: bodyHtml,
        }),
      });
      if (res.error) { toast.error(res.error); return; }
      toast.success(`Letterhead ${res.data?.letterhead.reference_number} saved.`);
      if (res.data?.letterhead) {
        setEditingId(res.data.letterhead.id);
        setForm((p) => ({ ...p, reference_number: res.data!.letterhead.reference_number }));
      }
    }
    loadSaved();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await apiFetch(`/api/letterheads/${deleteTarget.id}`, { method: "DELETE" });
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Deleted ${deleteTarget.reference_number}.`);
    if (editingId === deleteTarget.id) resetNew();
    setDeleteTarget(null);
    loadSaved();
  };

  const displayRef = form.reference_number || "Auto-assigned on save";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Branded Letterhead Generator"
        description="9 prebuilt A4 templates with live preview, PDF export, DOCX export, print, and saved-letter editing."
        actions={
          <div className="flex gap-2 flex-wrap no-print">
            {editingId && (
              <Button size="sm" variant="outline" onClick={resetNew}><Plus className="h-3.5 w-3.5" /> New Letter</Button>
            )}
            <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</Button>
            <Button size="sm" variant="outline" onClick={() => exportLetterheadDOCX({ ...form, reference_number: displayRef, plainTextBody: form.body })}><FileText className="h-3.5 w-3.5" /> DOCX</Button>
            <Button size="sm" variant="outline" onClick={() => exportLetterheadPDF({ ...form, reference_number: displayRef, plainTextBody: form.body })}><Download className="h-3.5 w-3.5" /> PDF</Button>
            <Button size="sm" onClick={saveRecord}><Save className="h-3.5 w-3.5" /> {editingId ? "Update" : "Save"}</Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card className="no-print">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileSignature className="h-4 w-4 text-[#FF5C35]" /> {editingId ? "Editing Saved Letterhead" : "Letter Editor"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <Label>Template Preset</Label>
              <NativeSelect value={templateKey} onChange={(e) => applyTemplate(e.target.value)}>
                {LETTERHEAD_TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Reference Number (blank = auto)</Label><Input placeholder="Auto (TP-LTR-YYYY-XXXX)" value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} /></div>
              <div><Label>Issue Date</Label><Input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} /></div>
              <div><Label>Recipient Name</Label><Input value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} /></div>
              <div><Label>Recipient Company</Label><Input value={form.recipient_company} onChange={(e) => setForm({ ...form, recipient_company: e.target.value })} /></div>
            </div>
            <div><Label>Recipient Address</Label><Input value={form.recipient_address} onChange={(e) => setForm({ ...form, recipient_address: e.target.value })} /></div>
            <div><Label>Subject Line</Label><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
            <div><Label>Body Content</Label><Textarea className="min-h-[200px]" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Signatory Name</Label><Input value={form.signatory_name} onChange={(e) => setForm({ ...form, signatory_name: e.target.value })} /></div>
              <div><Label>Signatory Title</Label><Input value={form.signatory_title} onChange={(e) => setForm({ ...form, signatory_title: e.target.value })} /></div>
            </div>
          </CardContent>
        </Card>

        {/* Live A4 Preview */}
        <div className="rounded-xl border border-[var(--border)] bg-white text-zinc-900 shadow-sm overflow-hidden flex flex-col min-h-[680px]">
          <div className="h-2 bg-[#FF5C35]" />
          <div className="p-8 flex-1 flex flex-col justify-between space-y-6 text-xs">
            <div className="space-y-5">
              <div className="flex items-start justify-between border-b border-zinc-200 pb-4">
                <div>
                  <div className="text-lg font-bold tracking-tight">{BUSINESS_INFO.name}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {BUSINESS_INFO.email} · {BUSINESS_INFO.phone} · {BUSINESS_INFO.website}
                  </div>
                </div>
                <div className="text-right text-[11px] text-zinc-500">
                  <div><strong>Ref:</strong> {displayRef}</div>
                  <div><strong>Date:</strong> {formatDateIN(form.issue_date)}</div>
                </div>
              </div>

              {(form.recipient_name || form.recipient_company) && (
                <div className="text-xs leading-relaxed">
                  <div className="font-semibold">{form.recipient_name || form.recipient_company}</div>
                  {form.recipient_name && form.recipient_company && <div>{form.recipient_company}</div>}
                  {form.recipient_address && <div className="text-zinc-600">{form.recipient_address}</div>}
                </div>
              )}

              <div className="font-semibold text-sm">Subject: {form.subject}</div>
              <div className="whitespace-pre-line leading-relaxed text-zinc-700">{form.body}</div>
            </div>

            <div className="pt-8 space-y-1">
              <div className="font-semibold">{form.signatory_name}</div>
              <div className="text-[11px] text-zinc-500">{form.signatory_title}</div>
            </div>
          </div>
          <div className="border-t border-zinc-200 px-8 py-3 text-[10px] text-zinc-500 flex justify-between">
            <span>{BUSINESS_INFO.name} · Chennai, Tamil Nadu, India</span>
            <span className="text-[#FF5C35]">Page 1 of 1</span>
          </div>
        </div>
      </div>

      {/* Saved Letterheads List */}
      <Card className="no-print">
        <CardHeader><CardTitle>Saved Letterheads ({savedList.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-xs">
          {savedList.length === 0 ? (
            <p className="text-[var(--muted-foreground)]">No saved letterheads yet. Click Save above to store a letterhead.</p>
          ) : (
            savedList.map((lh) => (
              <div key={lh.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3">
                <div>
                  <div className="font-semibold">{lh.reference_number} — {lh.subject}</div>
                  <div className="text-[var(--muted-foreground)]">{lh.recipient_company || lh.recipient_name || "General"} · {formatDateIN(lh.issue_date)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => loadIntoEditor(lh)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => setDeleteTarget(lh)} title="Delete letterhead"><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Letterhead {deleteTarget?.reference_number}?</DialogTitle></DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)]">This removes <strong>{deleteTarget?.subject}</strong> from saved letterheads.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
