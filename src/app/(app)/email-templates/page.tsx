"use client";

import * as React from "react";
import { toast } from "sonner";
import { MailCheck, Copy } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { renderTemplate } from "@/lib/domain";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";

interface EmailTpl { id: string; key: string; name: string; category: string; subject: string; body: string; placeholders: string[] }

export default function EmailTemplatesPage() {
  const [templates, setTemplates] = React.useState<EmailTpl[]>([]);
  const [selected, setSelected] = React.useState<EmailTpl | null>(null);
  const [previewVars, setPreviewVars] = React.useState({
    business_name: "Example Clinic",
    contact_name: "Dr. Example",
    city: "Chennai",
    observed_problem: "[insert verified observation]",
    suggested_solution: "[insert relevant solution]",
    service: "Website Development",
    sender_name: "Nithya S",
  });

  React.useEffect(() => {
    apiFetch<{ templates: EmailTpl[] }>("/api/email-templates").then((r) => {
      const list = r.data?.templates ?? [];
      setTemplates(list);
      if (list.length > 0) setSelected(list[0]);
    });
  }, []);

  const copyRendered = () => {
    if (!selected) return;
    const text = `Subject: ${renderTemplate(selected.subject, previewVars)}\n\n${renderTemplate(selected.body, previewVars)}`;
    navigator.clipboard.writeText(text);
    toast.success("Rendered email copied to clipboard.");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Email Templates"
        description="16 editable Two Pencils outreach, follow-up, and client lifecycle templates with dynamic placeholder preview."
      />
      {templates.length === 0 ? (
        <EmptyState icon={MailCheck} title="No templates loaded" description="Run supabase/migrations/0003_seed_defaults.sql to seed all 16 default Two Pencils email templates." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="max-h-[75vh] overflow-y-auto">
            <CardHeader><CardTitle>Template Library ({templates.length})</CardTitle></CardHeader>
            <CardContent className="p-2 space-y-1">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelected(t)}
                  className={`w-full text-left rounded-lg px-3 py-2 text-xs transition-colors cursor-pointer ${selected?.id === t.id ? "bg-[#FF5C35]/10 text-[#d94320] font-semibold" : "hover:bg-[var(--muted)]"}`}
                >
                  <div>{t.name}</div>
                  <div className="text-[10px] text-[var(--muted-foreground)] font-normal">{t.category}</div>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            {selected && (
              <>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle>{selected.name}</CardTitle>
                    <CardDescription>Placeholders: {selected.placeholders.map((p) => `{{${p}}}`).join(", ")}</CardDescription>
                  </div>
                  <Button size="sm" variant="outline" onClick={copyRendered}><Copy className="h-3.5 w-3.5" /> Copy Rendered</Button>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div><Label>business_name</Label><Input className="h-8 text-xs" value={previewVars.business_name} onChange={(e) => setPreviewVars({ ...previewVars, business_name: e.target.value })} /></div>
                    <div><Label>city</Label><Input className="h-8 text-xs" value={previewVars.city} onChange={(e) => setPreviewVars({ ...previewVars, city: e.target.value })} /></div>
                    <div><Label>service</Label><Input className="h-8 text-xs" value={previewVars.service} onChange={(e) => setPreviewVars({ ...previewVars, service: e.target.value })} /></div>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
                    <div className="font-semibold text-sm border-b border-[var(--border)] pb-2">
                      Subject: {renderTemplate(selected.subject, previewVars)}
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--foreground)]">
                      {renderTemplate(selected.body, previewVars)}
                    </pre>
                  </div>
                  <Badge variant="outline">Always verify observations manually before sending — no free sample promises.</Badge>
                </CardContent>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
