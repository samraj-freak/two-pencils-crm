"use client";

import * as React from "react";
import { Sparkles, Send, ShieldCheck, Copy, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/fetcher";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface SuggestedDraft {
  lead_id?: string | null;
  business_name?: string;
  to_email?: string;
  subject: string;
  body: string;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  mode?: string;
  suggestedDraft?: SuggestedDraft | null;
}

const QUICK_PROMPTS = [
  "Daily business briefing",
  "Today's highest-priority prospects",
  "Suggest a reply for approval",
  "Draft a proposal & quotation",
  "Monthly revenue forecast",
  "Lost-deal analysis",
  "Compare city and industry conversion",
  "Website audit sales recommendations",
  "Which quotations are pending?",
  "Which clients have outstanding payments?",
];

export default function JarvisPage() {
  const [messages, setMessages] = React.useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Hello! I'm **Jarvis**, connected directly to your authorised Two Pencils OS CRM data. Ask for your daily briefing, top prospects, reply drafts (approval required), proposal drafts, revenue forecast, lost-deal analysis, or audit recommendations.",
      mode: "rule_based",
    },
  ]);
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const ask = async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setMessages((m) => [...m, { role: "user", content: trimmed }]);
    setInput("");
    setLoading(true);
    const res = await apiFetch<{ reply: string; mode: string; suggestedDraft?: SuggestedDraft | null }>("/api/jarvis", {
      method: "POST",
      body: JSON.stringify({ prompt: trimmed }),
    });
    setLoading(false);
    setMessages((m) => [
      ...m,
      {
        role: "assistant",
        content: res.data?.reply || res.error || "Unable to reach CRM data right now.",
        mode: res.data?.mode || "rule_based",
        suggestedDraft: res.data?.suggestedDraft ?? null,
      },
    ]);
  };

  const saveDraftToCRM = async (draft: SuggestedDraft) => {
    const res = await apiFetch("/api/emails", {
      method: "POST",
      body: JSON.stringify({
        lead_id: draft.lead_id || null,
        to_email: draft.to_email || "pending@recipient.local",
        subject: draft.subject,
        body_text: draft.body,
        campaign_type: "follow_up",
        status: "draft",
      }),
    });
    if (res.error) return toast.error(res.error);
    toast.success("Saved as Draft in Cold Emails (not sent).");
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="Jarvis AI Assistant"
        description="Queries live authorised CRM records without inventing data. Outbound drafts always require explicit approval."
        badge={<Badge variant="success"><ShieldCheck className="h-3 w-3" /> Approval-Gated &amp; Permission-Aware</Badge>}
      />

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((q) => (
          <Button key={q} size="sm" variant="outline" className="text-[11px] h-7" onClick={() => ask(q)} disabled={loading}>
            {q}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-4 space-y-3 min-h-[380px] max-h-[55vh] overflow-y-auto">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[#FF5C35] text-white"
                    : "bg-[var(--muted)] text-[var(--foreground)]"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#FF5C35] mb-1">
                    <Sparkles className="h-3 w-3" /> Jarvis ({m.mode === "ai_api" ? "AI API" : "Rule-based CRM"})
                  </div>
                )}
                {m.content}
                {m.suggestedDraft && (
                  <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        navigator.clipboard.writeText(`Subject: ${m.suggestedDraft!.subject}\n\n${m.suggestedDraft!.body}`);
                        toast.success("Draft copied to clipboard.");
                      }}
                    >
                      <Copy className="h-3 w-3 mr-1" /> Copy Draft
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 text-[11px]"
                      onClick={() => saveDraftToCRM(m.suggestedDraft!)}
                    >
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Approve &amp; Save as CRM Draft
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && <div className="text-xs text-[var(--muted-foreground)]">Querying live CRM records...</div>}
        </CardContent>
        <form
          onSubmit={(e) => { e.preventDefault(); ask(input); }}
          className="flex gap-2 border-t border-[var(--border)] p-3"
        >
          <Input
            placeholder="Ask Jarvis about daily briefing, top prospects, reply drafts, forecast, lost deals..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <Button type="submit" disabled={loading || !input.trim()}>
            <Send className="h-3.5 w-3.5" /> Ask
          </Button>
        </form>
      </Card>
    </div>
  );
}
