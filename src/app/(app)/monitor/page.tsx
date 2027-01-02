"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useStudio } from "@/components/studio-data";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiFetch, syncGmailPages } from "@/lib/fetcher";
const jobs = {
  growth: "Founder report & follow-ups",
  discovery: "Social discovery",
  sheets: "Google Sheets",
  gmail: "Gmail",
  calendar: "Calendar",
  scoring: "Lead scoring",
  billing: "Billing & renewals",
  website: "Website",
  rankings: "Search Console",
};
const time = (x?: string) =>
  x
    ? new Date(x).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    : "Never";
const origin = "https://www.twopencils.design";
export default function Monitor() {
  const { data, error, load } = useStudio(),
    [busy, wait] = useState("");
  if (!data) return <p>{error || "Loading checks…"}</p>;
  const site = data.rows.find((x) => x.key === "site"),
    rank = data.rows.find((x) => x.key === "ranking");
  async function run(job: string) {
    wait(job);
    const r =
      job === "gmail"
        ? await syncGmailPages()
        : await apiFetch("/api/studio/jobs?job=" + job, { method: "POST" });
    if (r.error) toast.error(r.error);
    else toast.success("Run completed");
    await load();
    wait("");
  }
  async function connect() {
    const r = await apiFetch<{ authUrl: string }>(
      "/api/integrations/google/auth?rankings=1",
    );
    if (r.data) location.assign(r.data.authUrl);
    else toast.error(r.error);
  }
  return (
    <div className="space-y-6 text-sm">
      <PageHeader
        title="Site & sync health"
        description="Last recorded runs in IST. Pending includes unmatched records, upcoming renewals and site issues."
        actions={
          <Button variant="outline" onClick={load}>
            Refresh
          </Button>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Object.entries(jobs).map(([job, label]) => {
          const runs = data.runs.filter(
              (r) =>
                r.automation_name ===
                (job === "gmail" ? "Gmail Reconciliation Sync" : job),
            ),
            last = runs[0],
            saved = data.rows.find((r) => r.key === "health." + job);
          const status =
            last?.status ||
            (saved?.error
              ? "failed"
              : saved?.lastSuccess
                ? "success"
                : "No runs");
          return (
            <Card key={job}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <strong>{label}</strong>
                  <span
                    className={
                      "text-xs " +
                      (status === "success"
                        ? "text-emerald-600"
                        : status === "failed"
                          ? "text-red-600"
                          : "opacity-65")
                    }
                  >
                    {status}
                  </span>
                </div>
                <p className="text-xs opacity-75">
                  Last success ·{" "}
                  {time(
                    saved?.lastSuccess ||
                      runs.find((r) => r.status === "success")?.completed_at,
                  )}
                </p>
                <p>
                  {last?.records_processed ?? 0} processed ·{" "}
                  {last?.records_pending ?? saved?.pending ?? 0} pending
                </p>
                {(last?.error_message || saved?.error) && (
                  <p className="text-xs text-red-600">
                    {last?.error_message || saved?.error}
                  </p>
                )}
                <Button
                  size="sm"
                  disabled={!!busy}
                  variant="outline"
                  onClick={() => run(job)}
                >
                  {busy === job ? "Running…" : "Run now"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="text-xs opacity-75">
        Sheets imports the official sender queue and Reply CRM. Calendar creates
        private events without inviting guests. Gmail reviews the past 14 days.
        Billing creates drafts only.
      </p>
      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="text-xl font-semibold">twopencils.design</h2>
          <p>
            Page availability, SEO markup and contact controls ·{" "}
            {time(site?.checked)}
          </p>
          <p className="text-xs opacity-70">
            Checks do not submit forms or verify final email delivery.
          </p>
          {!site && <p>Run Website to capture a baseline.</p>}
          {site?.checks?.map((c) => (
            <div key={c.path} className="flex flex-wrap gap-3 border-t pt-3">
              <a
                target="_blank"
                rel="noreferrer"
                className="mr-auto break-all underline"
                href={origin + c.path}
              >
                {c.path}
              </a>
              <span>
                {c.status || "Offline"} · {c.ms} ms
              </span>
              <span
                className={
                  c.issues.length ? "text-red-600" : "text-emerald-600"
                }
              >
                {c.issues.join(", ") || "Passed"}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="text-lg font-semibold">Blog publishing</h2>
          <div className="flex flex-wrap gap-4">
            <a
              className="underline"
              target="_blank"
              rel="noreferrer"
              href={origin + "/admin/index.html"}
            >
              Open publishing CMS ↗
            </a>
            <a className="underline" href={origin + "/blog"}>
              Live blog ↗
            </a>
          </div>
          <p>
            {site?.posts?.length ?? "—"} linked posts ·{" "}
            {site?.missing?.length ?? "—"} absent from sitemap · Last newly
            detected {site?.published || "No change recorded"}
          </p>
          {site?.posts?.map((slug) => (
            <a
              key={slug}
              className="block border-t pt-2"
              href={origin + "/blog/" + slug}
              target="_blank"
              rel="noreferrer"
            >
              {slug.replaceAll("-", " ")}{" "}
              {site.added?.includes(slug) && " · Newly detected"}{" "}
              {site.missing?.includes(slug) && " · Check sitemap"}
            </a>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Google search rankings</h2>
          <p>
            {rank
              ? rank.start +
                " to " +
                rank.end +
                " · Average position compared with the previous 28 days"
              : "Connect a verified Search Console property for twopencils.design, then run Search Console."}
          </p>
          <Button variant="outline" onClick={connect}>
            Authorise ranking access
          </Button>
          {rank?.keywords?.map((k) => (
            <div key={k.term} className="flex flex-wrap gap-4 border-t pt-3">
              <strong className="mr-auto">{k.term}</strong>
              <span>
                Position {k.position.toFixed(1)} · Previously{" "}
                {k.prior?.toFixed(1) ?? "—"}
              </span>
              <span>
                {k.clicks} clicks · {k.impressions} impressions
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
      <h2 className="font-semibold">Recent activity</h2>
      {data.runs.slice(0, 12).map((r, i) => (
        <div className="flex flex-wrap gap-2 border-b pb-2 text-xs" key={i}>
          <span className="mr-auto">{r.automation_name}</span>
          {time(r.started_at)} · {r.status} {r.error_message}
        </div>
      ))}
    </div>
  );
}
