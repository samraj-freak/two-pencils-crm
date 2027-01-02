"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Mail, ShieldAlert, Plus, RefreshCw, Ban } from "lucide-react";
import { apiFetch, syncGmailPages } from "@/lib/fetcher";
import { formatDateTimeIN } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";

interface EmailPayload {
  messages: Array<{ id: string; direction: string; lead_id: string | null; leads?: {business_name:string}; to_email: string; from_email: string; subject: string; status: string; campaign_type: string; verification_source: string; classification_reason?: string | null; is_excluded_from_metrics?: boolean; sent_at: string | null; created_at: string }>;
  countsByType?: Record<string, number>;
  suppressionList: Array<{ id: string; email: string; reason: string; source: string; created_at: string }>;
  sendingControl: { tracking_only_mode: boolean; crm_sending_enabled: boolean; external_automation_confirmed_off: boolean; kill_switch: boolean; daily_limit_direct: number; daily_limit_white_label: number; min_interval_minutes: number; intended_sender: string };
}

interface ReconcileSummary {
  dryRun: boolean;
  totalAudited: number;
  changesCount: number;
  beforeCounts: Record<string, number>;
  afterCounts: Record<string, number>;
  excludedCount: number;
  unclassifiedCount: number;
  backupSavedAt?: string;
}

const CAMPAIGN_TYPE_OPTIONS = [
  { value: "direct_cold", label: "Direct Cold" },
  { value: "white_label", label: "White-Label" },
  { value: "follow_up", label: "Follow-up" },
  { value: "re_engagement", label: "Re-engagement" },
  { value: "warm_up", label: "Warm-up (Excluded)" },
  { value: "client_communication", label: "Client Comm (Excluded)" },
  { value: "internal_communication", label: "Internal (Excluded)" },
  { value: "transactional", label: "Transactional (Excluded)" },
  { value: "unclassified", label: "Unclassified Review" },
];

function ColdEmailsContent() {
  const searchParams = useSearchParams();
  const filterParam = searchParams.get("filter") || "all";
  const typeParam = searchParams.get("type") || "all";
  const defaultCampaignType = "direct_cold";
  const [data, setData] = React.useState<EmailPayload | null>(null);
  const [typeFilter, setTypeFilter] = React.useState(typeParam);
  const [logOpen, setLogOpen] = React.useState(false);
  const [suppOpen, setSuppOpen] = React.useState(false);
  const [reconcileOpen, setReconcileOpen] = React.useState(false);
  const [reconcileSummary, setReconcileSummary] = React.useState<ReconcileSummary | null>(null);
  const [reconciling, setReconciling] = React.useState(false);
  const [form, setForm] = React.useState({ to_email: "", subject: "", body_text: "", campaign_type: defaultCampaignType, status: "sent" });
  const [suppForm, setSuppForm] = React.useState({ email: "", reason: "unsubscribed" });

  React.useEffect(() => {
    setTypeFilter(typeParam);
  }, [typeParam]);

  const load = React.useCallback(async () => {
    const qs = new URLSearchParams();
    if (typeFilter !== "all") qs.set("type", typeFilter);
    if (filterParam !== "all") qs.set("filter", filterParam);
    const res = await apiFetch<EmailPayload>(`/api/emails?${qs.toString()}`);
    setData(res.data);
  }, [typeFilter, filterParam]);
  React.useEffect(() => { load(); }, [load]);

  const reclassifyType = async (id: string, campaign_type: string) => {
    const res = await apiFetch("/api/emails", {
      method: "POST",
      body: JSON.stringify({ action: "reclassify_type", id, campaign_type }),
    });
    if (res.error) return toast.error(res.error);
    toast.success("Email classification updated.");
    load();
  };

  const runReconcileDryRun = async () => {
    setReconciling(true);
    setReconcileOpen(true);
    const res = await apiFetch<ReconcileSummary>("/api/emails/reconcile");
    setReconciling(false);
    if (res.error) return toast.error(res.error);
    setReconcileSummary(res.data);
  };

  const applyReconciliation = async () => {
    setReconciling(true);
    const res = await apiFetch<ReconcileSummary>("/api/emails/reconcile", { method: "POST" });
    setReconciling(false);
    if (res.error) return toast.error(res.error);
    setReconcileSummary(res.data);
    toast.success(`Reclassified ${res.data?.changesCount ?? 0} historical emails (backup saved).`);
    load();
  };

  const [linkId, setLinkId] = React.useState("");
  const [choices, setChoices] = React.useState<{id:string;business_name:string;lead_code:string}[]>([]);
  const [selectedLead, setSelectedLead] = React.useState("");
  const chooseLead = async (id:string) => {
    const res = await apiFetch<{leads: typeof choices}>("/api/leads");
    if (!res.data) return toast.error(res.error || "Could not load leads.");
    setChoices(res.data.leads);
    setSelectedLead("");
    setLinkId(id);
  };
  const reconcile = async (id:string, status?:string) => {
    const res = await apiFetch("/api/emails", {method:"POST",body:JSON.stringify(
      status ? {action:"classify",id,status} : {action:"link",id,lead_id:selectedLead}
    )});
    if (res.error) return toast.error(res.error);
    setLinkId("");
    await load();
  };

  const syncGmail = async () => {
    const res = await syncGmailPages();
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Synced ${res.data?.synced ?? 0} message(s) from Gmail.`);
    load();
  };

  const logEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/emails", { method: "POST", body: JSON.stringify(form) });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Email tracked in CRM (no email sent externally).");
    setLogOpen(false);
    load();
  };

  const addSuppress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/emails", { method: "POST", body: JSON.stringify({ action: "suppress", ...suppForm }) });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Email added to suppression list.");
    setSuppOpen(false);
    setSuppForm({ email: "", reason: "unsubscribed" });
    load();
  };

  const ctrl = data?.sendingControl;
  const messages = (data?.messages ?? []).filter((m) =>
    filterParam === "positive" ? m.status === "positive_reply" : true
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cold Emails & Outreach Tracking"
        description="Daily targets: 20 direct (10 clinics, 7 manufacturers [max 2 Tiruppur, 2 Karur], 3 cafes) + 5 white-label = 25/day · 5-min spacing."
        badge={<Badge variant="warning"><ShieldAlert className="h-3 w-3" /> {ctrl?.tracking_only_mode !== false ? "Tracking-Only Safe Mode" : "CRM Send Active"}</Badge>}
        actions={
          <>
            <Button size="sm" variant="outline" onClick={runReconcileDryRun}>Reconcile &amp; Audit</Button>
            <Button size="sm" variant="outline" onClick={syncGmail}><RefreshCw className="h-3.5 w-3.5" /> Sync Gmail</Button>
            <Button size="sm" variant="outline" onClick={() => setSuppOpen(true)}><Ban className="h-3.5 w-3.5" /> Suppression ({data?.suppressionList.length ?? 0})</Button>
            <Button size="sm" onClick={() => setLogOpen(true)}><Plus className="h-3.5 w-3.5" /> Log Tracked Email</Button>
          </>
        }
      />

      <Card className="border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20">
        <CardContent className="p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <div className="font-semibold">Tracking-Only Safety Mode Active (No Duplicate Emails)</div>
          <p>
            Because a separate ChatGPT automation is already scheduled for outreach, CRM-controlled sending is locked OFF until an administrator explicitly disables/coordinates the external automation in Settings and flips the safety confirmation. Intended sender: <strong>contact@twopencils.design</strong>.
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Direct Daily Limit</div><div className="text-xl font-semibold mt-1">{ctrl?.daily_limit_direct ?? 20}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">White-Label Daily Limit</div><div className="text-xl font-semibold mt-1">{ctrl?.daily_limit_white_label ?? 5}</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Min Spacing</div><div className="text-xl font-semibold mt-1">{ctrl?.min_interval_minutes ?? 5} min</div></CardContent></Card>
        <Card><CardContent className="p-3.5"><div className="text-[var(--muted-foreground)]">Suppressed Emails</div><div className="text-xl font-semibold mt-1">{data?.suppressionList.length ?? 0}</div></CardContent></Card>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant={typeFilter === "all" ? "default" : "outline"} className="h-7 text-[11px]" onClick={() => setTypeFilter("all")}>All</Button>
        {CAMPAIGN_TYPE_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            size="sm"
            variant={typeFilter === opt.value ? "default" : "outline"}
            className="h-7 text-[11px]"
            onClick={() => setTypeFilter(opt.value)}
          >
            {opt.label} ({data?.countsByType?.[opt.value] ?? 0})
          </Button>
        ))}
      </div>

      {messages.length === 0 ? (
        <EmptyState icon={Mail} title="No outreach messages tracked yet" description="Connect Gmail OAuth in Integration Settings to reconcile confirmed sends/replies/bounces, or receive events via authenticated n8n webhooks." />
      ) : (
        <Card>
          <CardHeader><CardTitle>Tracked Messages</CardTitle><CardDescription>Source badge distinguishes Gmail-confirmed, webhook-reported, imported, and manual records. Delivered/Opened status is never fabricated.</CardDescription></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-y border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)]">
                <tr><th className="p-3">To / From</th><th className="p-3">Subject</th><th className="p-3">Campaign</th><th className="p-3">Status</th><th className="p-3">Evidence</th><th className="p-3">Date</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {messages.map((m) => (
                  <tr key={m.id}>
                    <td className="p-3 font-medium">{m.direction === "inbound" ? m.from_email : m.to_email}
                      <div className="mt-1 text-xs text-[var(--muted-foreground)]">
                        {m.leads?.business_name || (!m.lead_id && !["bounced","delayed"].includes(m.status) && (
                          linkId === m.id ? <div className="flex gap-1">
                            <NativeSelect aria-label="Lead to link" value={selectedLead} onChange={e => setSelectedLead(e.target.value)}>
                              <option value="">Choose lead</option>
                              {choices.map(l=><option key={l.id} value={l.id}>{l.business_name} · {l.lead_code}</option>)}
                            </NativeSelect>
                            <Button size="sm" disabled={!selectedLead} onClick={()=>reconcile(m.id)}>Link</Button>
                            <Button size="sm" variant="outline" onClick={()=>setLinkId("")}>Cancel</Button>
                          </div> : <button className="underline" onClick={()=>chooseLead(m.id)}>Link lead</button>
                        ))}
                      </div>
                    </td>
                    <td className="p-3">{m.subject}</td>
                    <td className="p-3">
                      <NativeSelect
                        aria-label="Campaign classification"
                        value={m.campaign_type || "unclassified"}
                        onChange={(e) => reclassifyType(m.id, e.target.value)}
                        className="h-7 text-[11px] w-40"
                      >
                        {CAMPAIGN_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </NativeSelect>
                      {m.classification_reason && (
                        <div className="text-[10px] text-[var(--muted-foreground)] mt-0.5">{m.classification_reason}</div>
                      )}
                    </td>
                    <td className="p-3"><Badge variant={m.status === "positive_reply" ? "success" : m.status === "bounced" ? "danger" : "secondary"}>{m.status.replaceAll("_", " ")}</Badge>
                      {m.lead_id && m.direction==="inbound" && ["replied","negative_reply","positive_reply"].includes(m.status) && (
                        <NativeSelect aria-label="Reply classification" value={m.status} onChange={e=>reconcile(m.id,e.target.value)}>
                          <option value="replied">Neutral</option><option value="positive_reply">Positive</option><option value="negative_reply">Negative</option>
                        </NativeSelect>
                      )}
                    </td>
                    <td className="p-3"><Badge variant={m.verification_source === "gmail_confirmed" ? "success" : "outline"}>{m.verification_source.replaceAll("_", " ")}</Badge></td>
                    <td className="p-3 text-[var(--muted-foreground)]">{formatDateTimeIN(m.sent_at || m.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Log Tracked Outreach Email</DialogTitle></DialogHeader>
          <form onSubmit={logEmail} className="space-y-3 text-xs">
            <div><Label>Recipient Email *</Label><Input required type="email" value={form.to_email} onChange={(e) => setForm({ ...form, to_email: e.target.value })} /></div>
            <div><Label>Subject *</Label><Input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Campaign</Label>
                <NativeSelect value={form.campaign_type} onChange={(e) => setForm({ ...form, campaign_type: e.target.value })}>
                  <option value="direct_cold">Direct Cold Outreach</option>
                  <option value="white_label">White-Label Outreach</option>
                  <option value="follow_up">Follow-up</option>
                  <option value="re_engagement">Re-engagement</option>
                </NativeSelect>
              </div>
              <div>
                <Label>Status</Label>
                <NativeSelect value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="draft">Draft</option><option value="sent">Sent (manual log)</option>
                  <option value="replied">Replied</option><option value="positive_reply">Positive Reply</option>
                  <option value="negative_reply">Negative Reply</option><option value="bounced">Bounced</option>
                </NativeSelect>
              </div>
            </div>
            <div><Label>Body (optional)</Label><Textarea value={form.body_text} onChange={(e) => setForm({ ...form, body_text: e.target.value })} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLogOpen(false)}>Cancel</Button>
              <Button type="submit">Log Email</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={reconcileOpen} onOpenChange={setReconcileOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Historical Email Audit &amp; Reconciliation</DialogTitle></DialogHeader>
          {reconciling ? (
            <div className="py-6 text-xs text-center text-[var(--muted-foreground)]">Auditing email records against leads, clients, Gmail labels, Google Sheets, and warm-up rules...</div>
          ) : reconcileSummary ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border)] p-3">
                <div>Total Audited: <strong>{reconcileSummary.totalAudited}</strong></div>
                <div>Changes Needed: <strong>{reconcileSummary.changesCount}</strong></div>
                <div>Excluded (Warm-up/Non-outreach): <strong>{reconcileSummary.excludedCount}</strong></div>
                <div>Unclassified Review: <strong>{reconcileSummary.unclassifiedCount}</strong></div>
              </div>
              <div className="space-y-1">
                <div className="font-semibold">Before vs After Classification</div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded bg-[var(--muted)]/50 p-2">
                    <div className="font-medium mb-1">Before</div>
                    {Object.entries(reconcileSummary.beforeCounts).map(([k, v]) => (
                      <div key={k} className="flex justify-between"><span>{k.replaceAll("_", " ")}</span><strong>{v}</strong></div>
                    ))}
                  </div>
                  <div className="rounded bg-[var(--muted)]/50 p-2">
                    <div className="font-medium mb-1">After</div>
                    {Object.entries(reconcileSummary.afterCounts).map(([k, v]) => (
                      <div key={k} className="flex justify-between"><span>{k.replaceAll("_", " ")}</span><strong>{v}</strong></div>
                    ))}
                  </div>
                </div>
              </div>
              {reconcileSummary.backupSavedAt && (
                <p className="text-emerald-600 font-medium">Backup saved &amp; reclassification applied at {formatDateTimeIN(reconcileSummary.backupSavedAt)}.</p>
              )}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReconcileOpen(false)}>Close</Button>
            {reconcileSummary?.dryRun && reconcileSummary.changesCount > 0 && (
              <Button onClick={applyReconciliation} disabled={reconciling}>Backup &amp; Apply Classification</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={suppOpen} onOpenChange={setSuppOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add to Opt-Out / Bounce Suppression List</DialogTitle></DialogHeader>
          <form onSubmit={addSuppress} className="space-y-3 text-xs">
            <div><Label>Email *</Label><Input required type="email" value={suppForm.email} onChange={(e) => setSuppForm({ ...suppForm, email: e.target.value })} /></div>
            <div>
              <Label>Reason</Label>
              <NativeSelect value={suppForm.reason} onChange={(e) => setSuppForm({ ...suppForm, reason: e.target.value })}>
                <option value="unsubscribed">Unsubscribed</option>
                <option value="bounced">Bounced</option>
                <option value="do_not_contact">Do Not Contact</option>
                <option value="manual">Manual</option>
              </NativeSelect>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSuppOpen(false)}>Cancel</Button>
              <Button type="submit">Suppress Email</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ColdEmailsPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-xs text-[var(--muted-foreground)]">Loading outreach...</div>}>
      <ColdEmailsContent />
    </React.Suspense>
  );
}
