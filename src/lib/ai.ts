// Lightweight native-fetch AI Provider adapter for Jarvis AI
// Supports: gemini (free-tier friendly), openai, anthropic

export type AIProviderType = "gemini" | "openai" | "anthropic" | "none";

export function getAIProviderConfig(): {
  provider: AIProviderType;
  apiKey: string;
  model: string;
} {
  const raw = (process.env.AI_PROVIDER || "none").toLowerCase();
  const provider: AIProviderType =
    raw === "gemini" || raw === "openai" || raw === "anthropic" ? raw : "none";
  const apiKey = process.env.AI_API_KEY || "";
  const defaultModel =
    provider === "gemini"
      ? "gemini-2.5-flash"
      : provider === "openai"
        ? "gpt-4o-mini"
        : provider === "anthropic"
          ? "claude-3-5-haiku-latest"
          : "";
  return {
    provider,
    apiKey,
    model: process.env.AI_MODEL || defaultModel,
  };
}

export async function callJarvisAI(params: {
  userPrompt: string;
  crmSnapshot: Record<string, unknown>;
  userRole: string;
}): Promise<{ ok: true; reply: string; model: string } | { ok: false; error: string }> {
  const cfg = getAIProviderConfig();
  if (cfg.provider === "none" || !cfg.apiKey) {
    return { ok: false, error: "AI provider is not configured." };
  }

  const systemPrompt =
    `You are Jarvis, the internal CRM assistant for Two Pencils Design Studio (currency INR, timezone Asia/Kolkata, date format DD/MM/YYYY). ` +
    `The signed-in user role is "${params.userRole}". ` +
    `STRICT RULES: Never invent leads, emails, phone numbers, client names, or financial figures. Use ONLY the verified CRM snapshot below. ` +
    `Require explicit user confirmation before sending messages or deleting records.\n\n` +
    `VERIFIED CRM SNAPSHOT:\n${JSON.stringify(params.crmSnapshot, null, 2)}`;

  try {
    if (cfg.provider === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": cfg.apiKey,
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 700 },
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `Gemini API returned HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return text ? { ok: true, reply: text, model: cfg.model } : { ok: false, error: "Empty Gemini response" };
    }

    if (cfg.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0.2,
          max_tokens: 700,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: params.userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `OpenAI API returned HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      return text ? { ok: true, reply: text, model: cfg.model } : { ok: false, error: "Empty OpenAI response" };
    }

    if (cfg.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: 700,
          system: systemPrompt,
          messages: [{ role: "user", content: params.userPrompt }],
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `Anthropic API returned HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        content?: Array<{ text?: string }>;
      };
      const text = data.content?.[0]?.text?.trim();
      return text ? { ok: true, reply: text, model: cfg.model } : { ok: false, error: "Empty Anthropic response" };
    }

    return { ok: false, error: "Unsupported AI provider." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "AI request failed" };
  }
}

export async function verifyAIProviderConnection(): Promise<{
  ok: boolean;
  provider: string;
  model?: string;
  message: string;
}> {
  const cfg = getAIProviderConfig();
  if (cfg.provider === "none" || !cfg.apiKey) {
    return {
      ok: false,
      provider: "none",
      message: "Disconnected. Set AI_PROVIDER (gemini | openai | anthropic) and AI_API_KEY in .env.local.",
    };
  }

  try {
    if (cfg.provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": cfg.apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "Reply OK" }] }],
            generationConfig: { maxOutputTokens: 4 },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return {
          ok: false,
          provider: cfg.provider,
          message: errJson.error?.message || `Gemini verification failed (HTTP ${res.status}).`,
        };
      }
      return { ok: true, provider: cfg.provider, model: cfg.model, message: `Connected to Gemini (${cfg.model}).` };
    }
    if (cfg.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${cfg.apiKey}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return { ok: false, provider: cfg.provider, message: `OpenAI verification failed (HTTP ${res.status}).` };
      return { ok: true, provider: cfg.provider, model: cfg.model, message: `Connected to OpenAI (${cfg.model}).` };
    }
    if (cfg.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/models", {
        headers: { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return { ok: false, provider: cfg.provider, message: `Anthropic verification failed (HTTP ${res.status}).` };
      return { ok: true, provider: cfg.provider, model: cfg.model, message: `Connected to Anthropic (${cfg.model}).` };
    }
    return { ok: false, provider: cfg.provider, message: "Unsupported AI_PROVIDER." };
  } catch (err) {
    return {
      ok: false,
      provider: cfg.provider,
      message: err instanceof Error ? err.message : "Network error verifying AI provider.",
    };
  }
}
