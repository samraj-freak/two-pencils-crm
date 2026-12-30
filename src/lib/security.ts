import crypto from "crypto";

// Encrypt / decrypt OAuth refresh tokens stored in Supabase
export function encryptSecret(plaintext: string): string {
  const rawKey = process.env.ENCRYPTION_KEY;
  if (!rawKey) {
    throw new Error("ENCRYPTION_KEY is not configured in environment variables.");
  }
  const key = crypto.createHash("sha256").update(rawKey).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(payload: string): string {
  const rawKey = process.env.ENCRYPTION_KEY;
  if (!rawKey) {
    throw new Error("ENCRYPTION_KEY is not configured in environment variables.");
  }
  const [ivB64, tagB64, dataB64] = payload.split(":");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted secret format.");
  }
  const key = crypto.createHash("sha256").update(rawKey).digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function readJson<T = Record<string, unknown>>(
  req: Request
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const data = (await req.json()) as T;
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, error: "Request body must be a JSON object." };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Invalid JSON request body." };
  }
}

export function pickAllowed(
  obj: Record<string, unknown>,
  allowedKeys: readonly string[]
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined) {
      out[key] = obj[key];
    }
  }
  return out;
}

export function verifyWebhookRequest(headers: Headers, rawBody: string): { ok: boolean; reason?: string } {
  const expectedSecret = process.env.WEBHOOK_SECRET;
  const hmacSecret = process.env.WEBHOOK_HMAC_SECRET;

  if (!expectedSecret && !hmacSecret) {
    return { ok: false, reason: "Webhook secrets are not configured on the server." };
  }

  const providedSecret =
    headers.get("x-twopencils-webhook-secret") ??
    headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";

  if (expectedSecret) {
    if (!providedSecret || !timingSafeEqualStr(providedSecret, expectedSecret)) {
      return { ok: false, reason: "Invalid webhook authentication secret." };
    }
  }

  if (hmacSecret) {
    const sig = headers.get("x-signature-256") ?? "";
    const expectedSig =
      "sha256=" + crypto.createHmac("sha256", hmacSecret).update(rawBody).digest("hex");
    if (!sig || !timingSafeEqualStr(sig, expectedSig)) {
      return { ok: false, reason: "Invalid HMAC signature." };
    }
  }

  return { ok: true };
}

import dns from "dns/promises";
import net from "net";

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIPv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split("%")[0];
  if (ip === "::1" || ip === "::") return true;

  // Handle IPv4-mapped IPv6 in both dotted (::ffff:127.0.0.1) and hex (::ffff:7f00:1) forms
  if (ip.startsWith("::ffff:")) {
    const tail = ip.slice(7);
    if (net.isIPv4(tail)) return isPrivateIPv4(tail);
    const hexMatch = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateIPv4(dotted);
    }
    return true;
  }

  const firstGroup = ip.split(":")[0] || "0";
  const firstWord = parseInt(firstGroup, 16);
  if (!Number.isNaN(firstWord)) {
    // fc00::/7 (ULA), fe80::/10 (link-local), ff00::/8 (multicast)
    if ((firstWord & 0xfe00) === 0xfc00) return true;
    if ((firstWord & 0xffc0) === 0xfe80) return true;
    if ((firstWord & 0xff00) === 0xff00) return true;
  }
  return false;
}

export function isPrivateIp(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isPrivateIPv4(ip);
  if (kind === 6) return isPrivateIPv6(ip);
  return true;
}

// SSRF protection for Website Audit tool
export function isPrivateOrRestrictedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim().replace(/^\[|\]$/g, "");
  if (
    !h ||
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "metadata.google.internal"
  ) {
    return true;
  }

  if (net.isIP(h)) {
    return isPrivateIp(h);
  }
  return false;
}

export function validateAuditUrl(inputUrl: string): { ok: boolean; url?: URL; error?: string } {
  let candidate = inputUrl.trim();
  if (!candidate) return { ok: false, error: "URL is required." };
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: "Only HTTP and HTTPS URLs are permitted." };
    }
    if (isPrivateOrRestrictedHost(parsed.hostname)) {
      return { ok: false, error: "Private, internal, or restricted network addresses are blocked." };
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, error: "Invalid URL format." };
  }
}

export async function resolveAndValidateAuditUrl(inputUrl: string): Promise<{ ok: boolean; url?: URL; error?: string }> {
  const base = validateAuditUrl(inputUrl);
  if (!base.ok || !base.url) return base;

  const host = base.url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    return isPrivateIp(host)
      ? { ok: false, error: "Private or restricted IP address is blocked." }
      : base;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      return { ok: false, error: "Domain could not be resolved." };
    }
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        return { ok: false, error: "Domain resolves to a private or restricted IP address." };
      }
    }
    return base;
  } catch {
    return { ok: false, error: "DNS lookup failed for target domain." };
  }
}

// Lightweight sliding-window in-memory rate limiter (single-instance / edge-friendly)
const buckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const timestamps = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    buckets.set(key, timestamps);
    return { allowed: false, remaining: 0 };
  }
  timestamps.push(now);
  buckets.set(key, timestamps);
  if (buckets.size > 5000) {
    const firstKey = buckets.keys().next().value;
    if (firstKey) buckets.delete(firstKey);
  }
  return { allowed: true, remaining: Math.max(0, maxRequests - timestamps.length) };
}

export function getClientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}
