"use client";

import * as React from "react";
import { Sparkles, Send, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface ChatMsg { role: "user" | "assistant"; content: string; mode?: string }

const QUICK_PROMPTS = [
  "Summarise today's business briefing",
  "How many emails did we send today?",
  "Who replied positively?",
  "Which leads should I follow up with?",
  "Which city converts best?",
  "Which industry generates the most revenue?",
  "Which quotations are pending?",
  "Which clients have outstanding payments?",
];

export default function JarvisPage() {
  const [messages, setMessages] = React.useState<ChatMsg[]>([
    {
      role: "assistant",
      content: "Hello! I'm **Jarvis**, connected directly to your authorised Two Pencils OS CRM data in free **rule-based reporting mode** (no paid AI API required). Ask any question below or type your own.",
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
    const res = await apiFetch<{ reply: string; mode: string }>("/api/jarvis", {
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
      },
    ]);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="Jarvis AI Assistant"
        description="Queries live authorised CRM records without inventing data. Free rule-based mode works with zero AI API keys."
        badge={<Badge variant="success"><ShieldCheck className="h-3 w-3" /> Permission-Aware</Badge>}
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
            placeholder="Ask Jarvis about leads, emails, follow-ups, revenue, quotations..."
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
