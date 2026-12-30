import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { resolveAndValidateAuditUrl, checkRateLimit, getClientIp } from "@/lib/security";

async function safeFetchPublicUrl(initialUrl: URL, timeoutMs = 8000, maxBytes = 300_000) {
  let current = initialUrl;
  for (let hop = 0; hop < 5; hop++) {
    const resolved = await resolveAndValidateAuditUrl(current.toString());
    if (!resolved.ok || !resolved.url) {
      throw new Error(resolved.error || "Blocked redirect destination.");
    }
    const res = await fetch(resolved.url.toString(), {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": "TwoPencilsOS-AuditBot/1.0 (+https://www.twopencils.design)" },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("Redirect missing Location header.");
      current = new URL(loc, resolved.url);
      continue;
    }
    const text = (await res.text()).slice(0, maxBytes);
    return { status: res.status, ok: res.ok, finalUrl: resolved.url.toString(), text };
  }
  throw new Error("Too many redirects.");
}

export const dynamic = "force-dynamic";

interface AuditCheck {
  name: string;
  status: "pass" | "warning" | "fail" | "unavailable";
  evidence: string;
  impact?: string;
}

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const { data } = await supabase
    .from("website_audits")
    .select("*")
    .eq("organisation_id", organisationId)
    .order("audited_at", { ascending: false })
    .limit(50);
  return NextResponse.json({ audits: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["super_admin", "founder", "manager", "sales_executive", "developer"]);
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;

  const rl = checkRateLimit(`audit:${getClientIp(req.headers)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Audit rate limit reached. Try again in a minute." }, { status: 429 });
  }

  const body = await req.json();
  const check = await resolveAndValidateAuditUrl(String(body.url || ""));
  if (!check.ok || !check.url) {
    return NextResponse.json({ error: check.error || "Invalid URL." }, { status: 400 });
  }
  const target = check.url;

  const checks: AuditCheck[] = [];
  const unavailableChecks: string[] = [];
  const recommendedServices = new Set<string>();
  let httpStatus: number | null = null;
  let finalUrl = target.toString();
  let html = "";
  let loadMs = 0;

  try {
    const start = Date.now();
    const fetched = await safeFetchPublicUrl(target, 8000, 300_000);
    loadMs = Date.now() - start;
    httpStatus = fetched.status;
    finalUrl = fetched.finalUrl;
    html = fetched.text;
  } catch (err) {
    return NextResponse.json(
      { error: `Could not reach website: ${err instanceof Error ? err.message : "Network error"}` },
      { status: 502 }
    );
  }

  const isHttps = finalUrl.startsWith("https://");
  checks.push({
    name: "HTTPS Security",
    status: isHttps ? "pass" : "fail",
    evidence: isHttps ? "Site resolves over HTTPS." : "Site is not enforcing HTTPS.",
    impact: "Missing HTTPS lowers trust and search rankings.",
  });
  if (!isHttps) recommendedServices.add("Website Development");

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const titleText = titleMatch?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  checks.push({
    name: "Page Title",
    status: titleText.length >= 10 && titleText.length <= 70 ? "pass" : titleText ? "warning" : "fail",
    evidence: titleText ? `"${titleText}" (${titleText.length} chars)` : "No <title> tag detected.",
  });
  if (!titleText) recommendedServices.add("SEO");

  const metaDesc = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1]?.trim() ?? "";
  checks.push({
    name: "Meta Description",
    status: metaDesc.length >= 50 && metaDesc.length <= 165 ? "pass" : metaDesc ? "warning" : "fail",
    evidence: metaDesc ? `${metaDesc.length} characters found.` : "No meta description found.",
  });
  if (!metaDesc) recommendedServices.add("SEO");

  const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length;
  checks.push({
    name: "Heading Structure (H1)",
    status: h1Count === 1 ? "pass" : "warning",
    evidence: `${h1Count} <h1> tag(s) detected on the homepage.`,
  });

  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const imgsWithoutAlt = imgs.filter((img) => !/\balt\s*=\s*["'][^"']+["']/i.test(img)).length;
  checks.push({
    name: "Image Alt Text",
    status: imgs.length === 0 ? "unavailable" : imgsWithoutAlt === 0 ? "pass" : "warning",
    evidence: imgs.length === 0 ? "No <img> tags found in initial HTML." : `${imgsWithoutAlt} of ${imgs.length} images missing descriptive alt text.`,
  });
  if (imgsWithoutAlt > 0) recommendedServices.add("SEO");

  const hasCanonical = /<link[^>]*rel=["']canonical["']/i.test(html);
  checks.push({
    name: "Canonical Tag",
    status: hasCanonical ? "pass" : "warning",
    evidence: hasCanonical ? "Canonical link tag present." : "No canonical tag found.",
  });

  const hasViewport = /<meta[^>]*name=["']viewport["']/i.test(html);
  checks.push({
    name: "Mobile Viewport Meta",
    status: hasViewport ? "pass" : "fail",
    evidence: hasViewport ? "Responsive viewport meta tag detected." : "Missing mobile viewport meta tag.",
  });
  if (!hasViewport) recommendedServices.add("Website Development");

  const hasJsonLd = /application\/ld\+json/i.test(html);
  checks.push({
    name: "Structured Data (Schema)",
    status: hasJsonLd ? "pass" : "warning",
    evidence: hasJsonLd ? "JSON-LD structured data detected." : "No JSON-LD schema markup found.",
  });
  if (!hasJsonLd) recommendedServices.add("SEO");

  const hasForm = /<form\b/i.test(html);
  checks.push({
    name: "Contact / Enquiry Form",
    status: hasForm ? "pass" : "warning",
    evidence: hasForm ? "<form> element present on page." : "No HTML <form> detected in initial markup.",
  });
  if (!hasForm) recommendedServices.add("AI Automation");

  const hasWhatsApp = /wa\.me|api\.whatsapp\.com|whatsapp/i.test(html);
  checks.push({
    name: "WhatsApp Integration",
    status: hasWhatsApp ? "pass" : "warning",
    evidence: hasWhatsApp ? "WhatsApp link/widget reference detected." : "No WhatsApp link detected on homepage.",
  });
  if (!hasWhatsApp) recommendedServices.add("Website Development");

  const hasSocial = /instagram\.com|linkedin\.com|facebook\.com|youtube\.com/i.test(html);
  checks.push({
    name: "Social Media Links",
    status: hasSocial ? "pass" : "warning",
    evidence: hasSocial ? "Social profile links found." : "No major social links detected.",
  });
  if (!hasSocial) recommendedServices.add("Social Media Management");

  checks.push({
    name: "Initial Server Response",
    status: loadMs < 1500 ? "pass" : loadMs < 3500 ? "warning" : "fail",
    evidence: `HTML responded in ${loadMs} ms (HTTP ${httpStatus}).`,
  });

  // Check robots.txt & sitemap.xml safely
  const origin = new URL(finalUrl).origin;
  for (const [label, path] of [
    ["Robots.txt", "/robots.txt"],
    ["Sitemap.xml", "/sitemap.xml"],
  ] as const) {
    try {
      const r = await safeFetchPublicUrl(new URL(`${origin}${path}`), 4000, 50_000);
      checks.push({
        name: label,
        status: r.ok ? "pass" : "warning",
        evidence: r.ok ? `Accessible at ${origin}${path} (HTTP ${r.status}).` : `Returned HTTP ${r.status}.`,
      });
      if (!r.ok) recommendedServices.add("SEO");
    } catch {
      unavailableChecks.push(`${label} fetch timed out or blocked`);
    }
  }

  unavailableChecks.push("Client-side JS rendering & visual mobile layout check (not executed without headless browser)");
  unavailableChecks.push(
    process.env.PAGESPEED_API_KEY
      ? "Core Web Vitals field data requires sufficient CrUX traffic"
      : "Google PageSpeed Insights Lighthouse score (PAGESPEED_API_KEY not configured)"
  );

  const scoredChecks = checks.filter((c) => c.status !== "unavailable");
  const rawPoints = scoredChecks.reduce((s, c) => s + (c.status === "pass" ? 1 : c.status === "warning" ? 0.5 : 0), 0);
  const auditScore = scoredChecks.length > 0 ? Math.round((rawPoints / scoredChecks.length) * 100) : 0;
  const issues = checks.filter((c) => c.status === "fail" || c.status === "warning");
  const summary = `Audited ${finalUrl} (HTTP ${httpStatus}, ${loadMs} ms). Found ${issues.length} issue(s)/warning(s) across ${scoredChecks.length} measurable checks. Score: ${auditScore}/100.`;

  const { data: saved } = await supabase
    .from("website_audits")
    .insert({
      organisation_id: organisationId,
      lead_id: body.lead_id || null,
      client_id: body.client_id || null,
      url: target.toString(),
      final_url: finalUrl,
      http_status: httpStatus,
      audit_score: auditScore,
      checks,
      issues,
      unavailable_checks: unavailableChecks,
      recommended_services: Array.from(recommendedServices),
      summary,
      raw_metrics: { loadMs },
      audited_by: userId,
    })
    .select("*")
    .single();

  return NextResponse.json({
    audit: saved ?? {
      url: target.toString(),
      final_url: finalUrl,
      http_status: httpStatus,
      audit_score: auditScore,
      checks,
      issues,
      unavailable_checks: unavailableChecks,
      recommended_services: Array.from(recommendedServices),
      summary,
      audited_at: new Date().toISOString(),
    },
  });
}
