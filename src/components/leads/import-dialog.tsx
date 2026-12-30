"use client";

import * as React from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Upload, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { LEAD_FIELD_TARGETS } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect, Label, Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface PreviewReport {
  totalRows: number;
  readyToImport: number;
  duplicateCount: number;
  invalidCount: number;
  duplicates: Array<{ rowIndex: number; business_name: string; matchedBy: string[]; existingName: string }>;
  invalid: Array<{ rowIndex: number; reason: string }>;
}

export function LeadImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const [rawRows, setRawRows] = React.useState<Array<Record<string, unknown>>>([]);
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [mapping, setMapping] = React.useState<Record<string, string>>({});
  const [sourceLabel, setSourceLabel] = React.useState("Excel Import (Day 1)");
  const [skipDuplicates, setSkipDuplicates] = React.useState(true);
  const [preview, setPreview] = React.useState<PreviewReport | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (rows.length === 0) {
        toast.error("The selected spreadsheet is empty.");
        return;
      }
      const cols = Object.keys(rows[0]);
      setRawRows(rows);
      setHeaders(cols);
      setSourceLabel(file.name.replace(/\.(xlsx|xls|csv)$/i, ""));
      setPreview(null);

      // Auto-guess column mapping
      const autoMap: Record<string, string> = {};
      for (const col of cols) {
        const lower = col.toLowerCase().replace(/[^a-z0-9]/g, "");
        const guess = LEAD_FIELD_TARGETS.find((f) => {
          const fk = f.key.replace(/_/g, "");
          return lower === fk || lower.includes(fk) || (f.key === "business_name" && (lower.includes("company") || lower.includes("clinic") || lower.includes("business") || lower === "name"));
        });
        if (guess && !Object.values(autoMap).includes(guess.key)) {
          autoMap[col] = guess.key;
        }
      }
      setMapping(autoMap);
      toast.success(`Loaded ${rows.length} rows from ${file.name}. Map columns and preview duplicates.`);
    } catch (err) {
      toast.error(`Failed to parse file: ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  };

  const buildMappedRows = () =>
    rawRows.map((r) => {
      const out: Record<string, unknown> = {};
      for (const [col, target] of Object.entries(mapping)) {
        if (target && target !== "__ignore__") {
          out[target] = r[col];
        }
      }
      return out;
    });

  const runPreview = async () => {
    const mapped = buildMappedRows();
    if (!Object.values(mapping).includes("business_name")) {
      toast.error("Please map at least one column to Business Name.");
      return;
    }
    setLoading(true);
    const res = await apiFetch<PreviewReport>("/api/leads/import", {
      method: "POST",
      body: JSON.stringify({ mode: "preview", rows: mapped, skipDuplicates, sourceLabel }),
    });
    setLoading(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setPreview(res.data);
  };

  const commitImport = async () => {
    const mapped = buildMappedRows();
    setLoading(true);
    const res = await apiFetch<{ imported: number; skippedDuplicates: number; invalidCount: number }>("/api/leads/import", {
      method: "POST",
      body: JSON.stringify({ mode: "commit", rows: mapped, skipDuplicates, sourceLabel }),
    });
    setLoading(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Imported ${res.data?.imported ?? 0} lead(s). Skipped ${res.data?.skippedDuplicates ?? 0} duplicate(s).`);
    onImported();
    onOpenChange(false);
    setRawRows([]);
    setHeaders([]);
    setPreview(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#FF5C35]" /> Import Leads (Excel / CSV)
          </DialogTitle>
          <DialogDescription>
            Supports <code>Two_Pencils_Day1.xlsx</code>, CSV, and XLS files. Maps columns, previews records, and detects duplicates via normalised email, phone, and website domain before saving.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Choose Spreadsheet (.xlsx, .xls, .csv)</Label>
              <Input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} />
            </div>
            <div className="space-y-1.5">
              <Label>Source Label</Label>
              <Input value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} />
            </div>
          </div>

          {headers.length > 0 && (
            <div className="rounded-lg border border-[var(--border)] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Column Mapping ({rawRows.length} rows detected)</span>
                <label className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} />
                  Skip detected duplicates
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {headers.map((h) => (
                  <div key={h} className="flex items-center gap-2 text-xs">
                    <span className="w-1/2 truncate font-medium" title={h}>{h}</span>
                    <NativeSelect
                      value={mapping[h] || "__ignore__"}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [h]: e.target.value }))}
                      className="h-8 text-xs w-1/2"
                    >
                      <option value="__ignore__">— Ignore —</option>
                      {LEAD_FIELD_TARGETS.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}{"required" in t && t.required ? " *" : ""}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                ))}
              </div>
            </div>
          )}

          {preview && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Total: {preview.totalRows}</Badge>
                <Badge variant="success"><CheckCircle2 className="h-3 w-3" /> Ready: {preview.readyToImport}</Badge>
                <Badge variant={preview.duplicateCount > 0 ? "warning" : "secondary"}>
                  <AlertTriangle className="h-3 w-3" /> Duplicates: {preview.duplicateCount}
                </Badge>
                <Badge variant={preview.invalidCount > 0 ? "danger" : "secondary"}>Invalid: {preview.invalidCount}</Badge>
              </div>
              {preview.duplicates.length > 0 && (
                <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-amber-800 dark:text-amber-200">
                  {preview.duplicates.map((d, i) => (
                    <div key={i}>
                      Row {d.rowIndex}: <strong>{d.business_name}</strong> matches <strong>{d.existingName}</strong> ({d.matchedBy.join(", ")})
                    </div>
                  ))}
                </div>
              )}
              {preview.invalid.length > 0 && (
                <div className="text-[11px] text-red-700 dark:text-red-300">
                  {preview.invalid.slice(0, 5).map((x, i) => <div key={i}>Row {x.rowIndex}: {x.reason}</div>)}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          {headers.length > 0 && !preview && (
            <Button onClick={runPreview} disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Preview &amp; Check Duplicates
            </Button>
          )}
          {preview && (
            <>
              <Button variant="outline" onClick={runPreview} disabled={loading}>Re-check</Button>
              <Button onClick={commitImport} disabled={loading || preview.readyToImport === 0}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Import {preview.readyToImport} Lead(s)
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
