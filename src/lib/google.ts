// Lightweight native-fetch Google OAuth2 + Gmail + Calendar + Sheets REST helpers
// Avoids installing the heavy ~100MB googleapis SDK (keeps builds fast on 8GB RAM laptops)

const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/spreadsheets",
];

export function getGoogleRedirectUri(requestOrigin?: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI;
  }
  const base =
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/api/integrations/google/callback`;
}

function googleCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the deployment environment and redeploy.");
  }
  return { clientId, clientSecret };
}

async function tokenError(res: Response) {
  const body = await res.json().catch(() => null);
  if (body?.error === "invalid_grant") {
    return new Error("Google rejected the authorization. Reconnect Google using the original account.");
  }
  if (body?.error === "invalid_client" || res.status === 401) {
    return new Error("Google rejected the OAuth client. Check that GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET match the original Google Cloud web client, then redeploy.");
  }
  return new Error(`Google token request failed (${res.status}).`);
}

export function buildGoogleAuthUrl(state: string, requestOrigin?: string, rankings = false): string {
  const { clientId } = googleCredentials();
  const redirectUri = getGoogleRedirectUri(requestOrigin);

  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: (rankings ? [...GOOGLE_SCOPES,"https://www.googleapis.com/auth/webmasters.readonly"] : GOOGLE_SCOPES).join(" "),
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(
  code: string,
  requestOrigin?: string
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
}> {
  const { clientId, clientSecret } = googleCredentials();
  const redirectUri = getGoogleRedirectUri(requestOrigin);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw await tokenError(res);
  }
  return res.json();
}

export async function refreshGoogleAccessToken(refreshToken: string): Promise<string> {
  const { clientId, clientSecret } = googleCredentials();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    throw await tokenError(res);
  }
  const data = (await res.json()) as { access_token: string };
  if (!data?.access_token) throw new Error("Google returned no access token.");
  return data.access_token;
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string | null> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { email?: string };
  return data.email ?? null;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  direction: "outbound" | "inbound";
  autoSubmitted:string;
  labelIds?: string[];
  isBounce: boolean;
  failedRecipient: string | null;
}

function getHeader(headers: Array<{ name: string; value: string }>, name: string): string {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

export function singleMailbox(value: string) {
  const addresses = value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
  return addresses?.length === 1 ? addresses[0].toLowerCase() : null;
}

export function deliveryReport(from: string, subject: string, failed: string) {
  const system = /^(mailer-daemon|postmaster)@/i.test(singleMailbox(from) ?? "");
  const delayed = /\b(delay(ed)?|warning|temporary)\b/i.test(subject);
  const isBounce = system && !delayed && /fail|undeliver|returned mail|rejected/i.test(subject);
  return { system, isBounce, failedRecipient: isBounce ? singleMailbox(failed) : null };
}

export async function syncGmailMessages(
  accessToken: string,
  expectedSender = "contact@twopencils.design",
  maxResults = 30,
  pageToken = "",
  includeAuto = false,
  known?: (ids:string[])=>Promise<Set<string>>,
) {
  const q = encodeURIComponent(`newer_than:14d -in:drafts -in:chats`);
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&pageToken=${encodeURIComponent(pageToken)}&q=${q}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listRes.ok) {
    throw new Error(`Gmail list messages failed (${listRes.status}).`);
  }
  const listData = (await listRes.json()) as { nextPageToken?: string; messages?: Array<{ id: string; threadId: string }> };
  const listed = listData.messages ?? [];
  const seen = known && listed.length ? await known(listed.map(m=>m.id)) : new Set<string>();
  const items = listed.filter(m=>!seen.has(m.id));
  const results: GmailMessageSummary[] = [];

  async function fetchMessage(item: {id: string}) {
    const request = () => fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=X-Failed-Recipients&metadataHeaders=Auto-Submitted`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    let msgRes=await request();
    for(let retry=0;!msgRes.ok;retry++){
      if(msgRes.status===404)return;
      const body=await msgRes.json().catch(()=>null);
      const reason=String(body?.error?.errors?.[0]?.reason || "unknown").replace(/[^a-zA-Z0-9_]/g,"").slice(0,50);
      if(retry>=2 || !(msgRes.status===429 || msgRes.status>=500 || /rateLimit|quota|backendError/i.test(reason)))
        throw new Error("Gmail metadata request failed ("+msgRes.status+", "+reason+").");
      await new Promise(resolve=>setTimeout(resolve,1500*2**retry));
      msgRes=await request();
    }
    const msg = (await msgRes.json()) as {
      id: string;
      threadId: string;
      internalDate: string;
      labelIds?: string[];
      snippet?: string;
      payload?: { headers?: Array<{ name: string; value: string }> };
    };
    const headers = msg.payload?.headers ?? [];
    const from = getHeader(headers, "From");
    const to = getHeader(headers, "To");
    const subject = getHeader(headers, "Subject");
    const date = new Date(Number(msg.internalDate)).toISOString();
    const isOutbound = singleMailbox(from) === expectedSender.trim().toLowerCase();
    const {system, isBounce, failedRecipient} = deliveryReport(from, subject, getHeader(headers, "X-Failed-Recipients"));
    if (system && !isBounce) return;
    if (!includeAuto && !isOutbound && /^auto-/i.test(getHeader(headers, "Auto-Submitted")) && !isBounce) return;
    results.push({
      id: msg.id,
      threadId: msg.threadId,
      from,
      to,
      subject,
      date,
      snippet: msg.snippet ?? "",
      direction: isOutbound ? "outbound" : "inbound",
      isBounce,
      autoSubmitted:getHeader(headers,"Auto-Submitted"),
      labelIds: msg.labelIds ?? [],
      failedRecipient,
    });
  }

  for (let i = 0; i < items.length; i += 5) {
    await Promise.all(items.slice(i, i + 5).map(fetchMessage));
  }
  return { messages: results.sort((a, b) => a.date.localeCompare(b.date)), nextPageToken: listData.nextPageToken, scanned: listed.length };
}

export async function readGoogleSheetRows(
  accessToken: string,
  spreadsheetId: string,
  range: string
): Promise<string[][]> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Sheets read failed (${res.status}).`);
  }
  const data = (await res.json()) as { values?: string[][] };
  return data.values ?? [];
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  event: {
    summary: string;
    description?: string;
    startIso: string;
    endIso: string;
    attendeeEmail?: string;
  }
): Promise<{ id: string; htmlLink?: string; hangoutLink?: string }> {
  const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      summary: event.summary,
      description: event.description ?? "",
      start: { dateTime: event.startIso, timeZone: "Asia/Kolkata" },
      end: { dateTime: event.endIso, timeZone: "Asia/Kolkata" },
      attendees: event.attendeeEmail ? [{ email: event.attendeeEmail }] : undefined,
    }),
  });
  if (!res.ok) {
    throw new Error(`Google Calendar event creation failed (${res.status}).`);
  }
  return res.json();
}
