// Meta WhatsApp Business Cloud API helper (read-only verification + explicit-confirmation send)

export async function verifyWhatsAppConnection(): Promise<{
  ok: boolean;
  displayPhone?: string;
  verifiedName?: string;
  message: string;
}> {
  const token = process.env.WHATSAPP_API_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneId) {
    return {
      ok: false,
      message:
        "Disconnected. Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env.local. Click-to-chat (wa.me/919486465877) works without API keys.",
    };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}?fields=display_phone_number,verified_name,quality_rating`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      display_phone_number?: string;
      verified_name?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      return {
        ok: false,
        message: data.error?.message || `Meta Graph API returned HTTP ${res.status}.`,
      };
    }
    return {
      ok: true,
      displayPhone: data.display_phone_number,
      verifiedName: data.verified_name,
      message: `Connected (${data.verified_name || "WhatsApp Business"} · ${data.display_phone_number || phoneId}).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Network error verifying WhatsApp Business API.",
    };
  }
}
