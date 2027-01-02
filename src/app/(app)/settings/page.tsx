"use client";

import * as React from "react";
import { toast } from "sonner";
import { Save, ShieldAlert } from "lucide-react";
import { BUSINESS_INFO } from "@/lib/constants";
import { apiFetch } from "@/lib/fetcher";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export default function SettingsPage() {
  const [org, setOrg] = React.useState({
    name: BUSINESS_INFO.name as string,
    email: BUSINESS_INFO.email as string,
    phone: BUSINESS_INFO.phone as string,
    brand_color: BUSINESS_INFO.brandColor as string,
    bank_name: "",
    bank_account_name: "",
    bank_account_number: "",
    bank_ifsc: "",
    upi_id: "",
    gst_enabled: false,
    gstin: "",
    default_gst_rate: 18,
  });
  const [emailCtrl, setEmailCtrl] = React.useState({
    tracking_only_mode: true,
    crm_sending_enabled: false,
    external_automation_confirmed_off: false,
    kill_switch: false,
    daily_limit_direct: 20,
    daily_limit_white_label: 5,
    min_interval_minutes: 5,
    intended_sender: BUSINESS_INFO.email as string,
  });
  const [warmupRules, setWarmupRules] = React.useState({
    excludedEmails: "",
    excludedDomains: "",
    excludedLabels: "warm-up, warmup, lemwarm, instantly, smartlead, mailwarm, warmy",
    subjectPatterns: "[warm], | warm, warmup",
  });

  React.useEffect(() => {
    apiFetch<{
      organisation: typeof org | null;
      settings: {
        email_sending_control?: typeof emailCtrl;
        warmup_exclusion_rules?: {
          excludedEmails?: string[];
          excludedDomains?: string[];
          excludedLabels?: string[];
          subjectPatterns?: string[];
        };
      };
    }>("/api/settings").then((r) => {
      if (r.data?.organisation) setOrg((p) => ({ ...p, ...r.data!.organisation }));
      if (r.data?.settings?.email_sending_control) setEmailCtrl((p) => ({ ...p, ...r.data!.settings.email_sending_control }));
      const wr = r.data?.settings?.warmup_exclusion_rules;
      if (wr) {
        setWarmupRules({
          excludedEmails: (wr.excludedEmails ?? []).join(", "),
          excludedDomains: (wr.excludedDomains ?? []).join(", "),
          excludedLabels: (wr.excludedLabels ?? []).join(", "),
          subjectPatterns: (wr.subjectPatterns ?? []).join(", "),
        });
      }
    });
  }, []);

  const saveOrg = async () => {
    const res = await apiFetch("/api/settings", { method: "PATCH", body: JSON.stringify({ organisation: org }) });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Organisation & branding settings saved.");
  };

  const saveEmailCtrl = async () => {
    const res = await apiFetch("/api/settings", {
      method: "PATCH",
      body: JSON.stringify({ settingKey: "email_sending_control", settingValue: emailCtrl }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Outreach safety controls updated.");
  };

  const saveWarmupRules = async () => {
    const splitList = (s: string) =>
      s.split(/[,\n]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    const res = await apiFetch("/api/settings", {
      method: "PATCH",
      body: JSON.stringify({
        settingKey: "warmup_exclusion_rules",
        settingValue: {
          excludedEmails: splitList(warmupRules.excludedEmails),
          excludedDomains: splitList(warmupRules.excludedDomains),
          excludedLabels: splitList(warmupRules.excludedLabels),
          subjectPatterns: splitList(warmupRules.subjectPatterns),
        },
      }),
    });
    if (res.error) { toast.error(res.error); return; }
    toast.success("Warm-up exclusion rules saved.");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader title="Settings" description="Branding, bank/UPI details, optional GST (disabled by default), and cold-email safety kill switch." />

      <Card>
        <CardHeader><CardTitle>Organisation, Branding &amp; Payment Details</CardTitle><CardDescription>INR · Asia/Kolkata · DD/MM/YYYY</CardDescription></CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label>Business Name</Label><Input value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} /></div>
            <div><Label>Brand Accent Colour</Label><div className="flex gap-2"><Input type="color" className="w-12 h-9 p-1" value={org.brand_color} onChange={(e) => setOrg({ ...org, brand_color: e.target.value })} /><Input value={org.brand_color} onChange={(e) => setOrg({ ...org, brand_color: e.target.value })} /></div></div>
            <div><Label>Email</Label><Input value={org.email || ""} onChange={(e) => setOrg({ ...org, email: e.target.value })} /></div>
            <div><Label>Phone / WhatsApp</Label><Input value={org.phone || ""} onChange={(e) => setOrg({ ...org, phone: e.target.value })} /></div>
            <div><Label>Bank Name</Label><Input value={org.bank_name || ""} onChange={(e) => setOrg({ ...org, bank_name: e.target.value })} /></div>
            <div><Label>Account Number</Label><Input value={org.bank_account_number || ""} onChange={(e) => setOrg({ ...org, bank_account_number: e.target.value })} /></div>
            <div><Label>IFSC Code</Label><Input value={org.bank_ifsc || ""} onChange={(e) => setOrg({ ...org, bank_ifsc: e.target.value })} /></div>
            <div><Label>UPI ID (for invoice/quote QR)</Label><Input placeholder="business@upi" value={org.upi_id || ""} onChange={(e) => setOrg({ ...org, upi_id: e.target.value })} /></div>
          </div>
          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between">
            <div>
              <div className="font-semibold">Enable GST on Quotations &amp; Invoices</div>
              <div className="text-[var(--muted-foreground)]">Disabled by default — enable only after configuring GST registration.</div>
            </div>
            <Switch checked={Boolean(org.gst_enabled)} onCheckedChange={(c) => setOrg({ ...org, gst_enabled: c })} />
          </div>
          {org.gst_enabled && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label>GSTIN</Label><Input value={org.gstin || ""} onChange={(e) => setOrg({ ...org, gstin: e.target.value })} /></div>
              <div><Label>Default GST Rate (%)</Label><Input type="number" value={org.default_gst_rate} onChange={(e) => setOrg({ ...org, default_gst_rate: Number(e.target.value) })} /></div>
            </div>
          )}
          <Button size="sm" onClick={saveOrg}><Save className="h-3.5 w-3.5" /> Save Organisation Settings</Button>
        </CardContent>
      </Card>

      <Card className="border-amber-200 dark:border-amber-900/60">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-amber-600" /> Cold Email Safety &amp; Kill Switch</CardTitle>
          <CardDescription>Prevents duplicate outreach while the external ChatGPT scheduled automation is running.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex items-center justify-between"><span>Tracking-only mode (recommended while ChatGPT sends)</span><Switch checked={emailCtrl.tracking_only_mode} onCheckedChange={(c) => setEmailCtrl({ ...emailCtrl, tracking_only_mode: c })} /></div>
          <div className="flex items-center justify-between"><span>I confirm external sending automation has been disabled/coordinated</span><Switch checked={emailCtrl.external_automation_confirmed_off} onCheckedChange={(c) => setEmailCtrl({ ...emailCtrl, external_automation_confirmed_off: c })} /></div>
          <div className="flex items-center justify-between"><span>Emergency Kill Switch (blocks ALL CRM sends)</span><Switch checked={emailCtrl.kill_switch} onCheckedChange={(c) => setEmailCtrl({ ...emailCtrl, kill_switch: c })} /></div>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div><Label>Direct / day</Label><Input type="number" value={emailCtrl.daily_limit_direct} onChange={(e) => setEmailCtrl({ ...emailCtrl, daily_limit_direct: Number(e.target.value) })} /></div>
            <div><Label>White-label / day</Label><Input type="number" value={emailCtrl.daily_limit_white_label} onChange={(e) => setEmailCtrl({ ...emailCtrl, daily_limit_white_label: Number(e.target.value) })} /></div>
            <div><Label>Min spacing (min)</Label><Input type="number" value={emailCtrl.min_interval_minutes} onChange={(e) => setEmailCtrl({ ...emailCtrl, min_interval_minutes: Number(e.target.value) })} /></div>
          </div>
          <Button size="sm" onClick={saveEmailCtrl}><Save className="h-3.5 w-3.5" /> Save Safety Controls</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Warm-up Exclusion Rules</CardTitle>
          <CardDescription>Comma-separated email addresses, domains, Gmail labels, and subject patterns to automatically exclude from outreach metrics.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label>Excluded Email Addresses</Label><Input placeholder="warmup1@pool.com, ..." value={warmupRules.excludedEmails} onChange={(e) => setWarmupRules({ ...warmupRules, excludedEmails: e.target.value })} /></div>
            <div><Label>Excluded Domains</Label><Input placeholder="lemwarm.com, warmbox.ai" value={warmupRules.excludedDomains} onChange={(e) => setWarmupRules({ ...warmupRules, excludedDomains: e.target.value })} /></div>
            <div><Label>Gmail Labels</Label><Input value={warmupRules.excludedLabels} onChange={(e) => setWarmupRules({ ...warmupRules, excludedLabels: e.target.value })} /></div>
            <div><Label>Subject Patterns</Label><Input value={warmupRules.subjectPatterns} onChange={(e) => setWarmupRules({ ...warmupRules, subjectPatterns: e.target.value })} /></div>
          </div>
          <Button size="sm" onClick={saveWarmupRules}><Save className="h-3.5 w-3.5" /> Save Warm-up Rules</Button>
        </CardContent>
      </Card>
    </div>
  );
}
