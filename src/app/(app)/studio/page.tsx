"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useStudio, type StudioRow } from "@/components/studio-data";
import { PageHeader } from "@/components/ui/common";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { formatINR as money } from "@/lib/utils";
import { profit, steps } from "@/lib/studio";
import { apiFetch } from "@/lib/fetcher";
const tabs = {
  design: "Design reviews",
  work: "Freelancers",
  profit: "Profitability",
  retainer: "Retainers",
  renewal: "Domains & hosting",
  share: "Client links",
  attach: "Link records",
};
export default function Studio() {
  const { data, error, load } = useStudio();
  const [kind, tab] = useState<keyof typeof tabs>("design"),
    [busy, wait] = useState(false),
    [link, share] = useState("");
  if (!data) return <p>{error || "Loading studio…"}</p>;
  const rows = data.rows.filter(
    (r) => r.key.startsWith("record.") && r.stage !== "Archived",
  );
  const items = rows
    .filter((r) => r.kind === kind)
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const project = kind === "design" || kind === "work";
  const input = !!(kind !== "profit" && kind !== "share" && kind !== "attach");
  async function save(body: object) {
    wait(true);
    const r = await apiFetch<{ path?: string }>("/api/studio", {
      method: "POST",
      body: JSON.stringify(body),
    });
    wait(false);
    if (r.error) {
      toast.error(r.error);
      return false;
    }
    share(r.data?.path ? location.origin + r.data.path : "");
    toast.success("Saved");
    await load();
    return true;
  }
  function change(r: StudioRow, action: string, fields: object = {}) {
    return save({ key: r.key, version: r.version, action, ...fields });
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Studio operations"
        description="From creative review to monthly billing. All figures in INR."
      />
      <div className="flex flex-wrap gap-2">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => (
          <Button
            key={k}
            size="sm"
            variant={k === kind ? "default" : "outline"}
            onClick={() => {
              tab(k);
              share("");
            }}
          >
            {tabs[k]}
          </Button>
        ))}
      </div>
      {input && (
        <Card>
          <CardContent className="p-5">
            <form
              key={kind}
              className="grid items-end gap-4 text-xs sm:grid-cols-2 xl:grid-cols-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const item: Record<string, unknown> = { kind };
                for (const [key, value] of new FormData(form))
                  item[key] = [
                    "limit",
                    "fee",
                    "rate",
                    "hours",
                    "amount",
                  ].includes(key)
                    ? Number(value)
                    : value;
                if (await save({ action: "create", item })) form.reset();
              }}
            >
              <label>
                {project ? "Project" : "Client"}
                <NativeSelect name={project ? "project" : "client"} required>
                  <option value="">
                    Choose {project ? "project" : "client"}
                  </option>
                  {project
                    ? data.projects
                        .filter((p) => kind !== "design" || p.client_id)
                        .map((p) => (
                          <option value={p.id} key={p.id}>
                            {p.name}
                          </option>
                        ))
                    : data.clients.map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.business_name}
                        </option>
                      ))}
                </NativeSelect>
              </label>
              <label>
                {
                  {
                    design: "Deliverable",
                    work: "Assignment",
                    retainer: "Monthly package",
                    renewal: "Domain or hosting account",
                    profit: "",
                    share: "",
                    attach: "",
                  }[kind]
                }
                <Input name="name" required maxLength={200} />
              </label>
              {kind === "design" && (
                <>
                  <label>
                    Design URL · HTTPS
                    <Input type="url" name="url" required />
                  </label>
                  <label>
                    Included revisions
                    <Input
                      type="number"
                      name="limit"
                      min={0}
                      defaultValue={2}
                      required
                    />
                  </label>
                  <label>
                    Extra revision fee
                    <Input
                      type="number"
                      name="fee"
                      min={0}
                      defaultValue={0}
                      required
                    />
                  </label>
                </>
              )}
              {kind === "work" && (
                <>
                  <label>
                    Freelancer
                    <Input name="worker" required />
                  </label>
                  <label>
                    Internal hours
                    <Input
                      name="hours"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      defaultValue={0}
                    />
                  </label>
                  <label>
                    Internal hourly cost
                    <Input
                      name="rate"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      defaultValue={0}
                    />
                  </label>
                </>
              )}
              {kind === "renewal" && (
                <label>
                  Service
                  <NativeSelect name="service">
                    <option>Domain</option>
                    <option>Hosting</option>
                  </NativeSelect>
                </label>
              )}
              {kind !== "design" && (
                <>
                  <label>
                    {kind === "work"
                      ? "Freelancer fee"
                      : kind === "retainer"
                        ? "Monthly charge"
                        : "Renewal cost"}
                    <Input
                      type="number"
                      name="amount"
                      step="0.01"
                      min={kind === "retainer" ? 1 : 0}
                      required
                    />
                  </label>
                  <label>
                    {kind === "work"
                      ? "Deadline"
                      : kind === "retainer"
                        ? "First invoice date"
                        : "Expiry date"}
                    <Input name="date" required type="date" />
                  </label>
                </>
              )}
              <Button disabled={busy}>
                Add {kind === "work" ? "assignment" : kind}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
      {kind === "design" && (
        <>
          <p className="text-sm">
            Designs require a project linked to a client. Use Client links to
            share after internal review.
          </p>
          <ol className="flex flex-wrap gap-3 text-xs">
            {steps.map((s, i) => (
              <li className="rounded-lg border p-3" key={s}>
                {i + 1}. {s} · {items.filter((x) => x.stage === s).length}
              </li>
            ))}
          </ol>
        </>
      )}
      {kind === "retainer" && (
        <p className="text-sm">
          The billing job creates monthly draft invoices due seven days after
          issue. Review taxes and send separately.
        </p>
      )}
      {kind === "work" && (
        <p>
          Outstanding fees ·{" "}
          {money(items.reduce((a, r) => a + r.amount - r.paid, 0))}
        </p>
      )}
      {input && !items.length && (
        <p className="text-sm opacity-70">
          No records yet. Start with the form above.
        </p>
      )}
      {items.map((r) => (
        <Card key={r.key}>
          <CardContent className="space-y-3 p-5 text-sm">
            <p className="text-xs opacity-70">
              {data.projects.find((p) => p.id === r.project)?.name ||
                data.clients.find((c) => c.id === r.client)?.business_name}{" "}
              · {r.service || r.worker || r.stage}
            </p>
            <h2 className="text-lg font-semibold">{r.name}</h2>
            {kind === "design" ? (
              <>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Review design ↗
                </a>
                <p>
                  {r.revisions} of {r.limit} included revisions used ·{" "}
                  {money(r.extra)} additional charges
                </p>
                {r.history.map((h, i) => (
                  <div className="border-l-2 border-orange-400 pl-3" key={i}>
                    {h.date} · {h.stage} {h.feedback && <p>{h.feedback}</p>}
                  </div>
                ))}
                {["Draft", "Internal review", "Approved"].includes(r.stage) && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      const url =
                        r.stage === "Draft"
                          ? prompt("Confirm the current design URL", r.url)
                          : r.url;
                      if (url) void change(r, "advance", { url });
                    }}
                  >
                    {r.stage === "Draft"
                      ? "Start internal review"
                      : r.stage === "Approved"
                        ? "Mark delivered"
                        : "Release for client review"}
                  </Button>
                )}
              </>
            ) : (
              <>
                <p>
                  {money(r.amount)} · {r.date}{" "}
                  {r.date <= data.today
                    ? "· Due"
                    : Date.parse(r.date) - Date.parse(data.today) <=
                        30 * 86400000
                      ? "· Within 30 days"
                      : ""}{" "}
                  {r.lastInvoice && "· " + r.lastInvoice}
                </p>
                {kind === "work" && (
                  <p>
                    {r.hours} internal hours × {money(r.rate)} · Balance{" "}
                    {money(r.amount - r.paid)}
                  </p>
                )}
                {kind === "work" && r.paid < r.amount && (
                  <Button
                    disabled={busy}
                    size="sm"
                    onClick={() => {
                      if (
                        confirm(
                          "Record payment already made? No funds will be transferred.",
                        )
                      )
                        void change(r, "pay");
                    }}
                  >
                    Record paid
                  </Button>
                )}
                {kind === "renewal" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const date = prompt("New expiry date (YYYY-MM-DD)");
                      if (date) void change(r, "renew", { date });
                    }}
                  >
                    Renew
                  </Button>
                )}
              </>
            )}
            {kind !== "work" && (
              <Button
                className="ml-2"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm("Archive this record and stop future processing?")
                  )
                    void change(r, "archive");
                }}
              >
                Archive
              </Button>
            )}
          </CardContent>
        </Card>
      ))}
      {kind === "profit" && (
        <>
          <p className="text-sm">
            Collected payments less project expenses, freelancer fees and
            internal time. Record each cost once. Freelancer fees entered here
            should be excluded from project expenses.
          </p>
          {!data.projects.length && <p>No projects yet.</p>}
          {data.projects.map((p) => {
            const work = rows.filter(
                (r) => r.kind === "work" && r.project === p.id,
              ),
              fees = work.reduce((a, r) => a + r.amount, 0),
              time = work.reduce((a, r) => a + r.rate * r.hours, 0);
            return (
              <Card key={p.id}>
                <CardContent className="p-5">
                  <h3 className="font-bold">{p.name}</h3>
                  <p className="my-3 text-2xl">
                    {money(profit(p.collected, p.expenses, fees, time, 1))}
                  </p>
                  <p className="text-xs">
                    Collected {money(p.collected)} · Expenses{" "}
                    {money(p.expenses)} · Fees {money(fees)} · Time{" "}
                    {money(time)}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </>
      )}
      {kind === "attach" && (
        <div className="space-y-3 text-sm">
          <p>
            Link a project to its client first. Issued invoices become available
            to anyone with the corresponding client link.
          </p>
          {[
            ...data.projects
              .filter((x) => !x.client_id)
              .map((x) => ({
                id: x.id,
                label: x.name,
                table: "projects",
                client: "",
                project: "",
              })),
            ...data.invoices
              .filter((x) => !x.project_id || !x.client_id)
              .map((x) => ({
                id: x.id,
                label:
                  x.invoice_number +
                  " · " +
                  (x.recipient_company || x.recipient_name),
                table: "invoices",
                client: x.client_id,
                project: x.project_id,
              })),
            ...data.expenses
              .filter((x) => !x.project_id)
              .map((x) => ({
                id: x.id,
                label: x.title,
                table: "expenses",
                client: "",
                project: "",
              })),
          ].map((r) => (
            <form
              className="grid items-center gap-3 rounded-lg border p-4 md:grid-cols-4"
              key={r.id}
              onSubmit={(e) => {
                e.preventDefault();
                if (confirm("Confirm the selected records belong together?"))
                  void save({
                    action: "attach",
                    table: r.table,
                    id: r.id,
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                  });
              }}
            >
              <span>
                {r.table} · {r.label}
              </span>
              {r.table !== "expenses" && !r.client && (
                <NativeSelect name="client" required aria-label="Client">
                  <option value="">Choose client</option>
                  {data.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.business_name}
                    </option>
                  ))}
                </NativeSelect>
              )}
              {r.table !== "projects" && !r.project && (
                <NativeSelect
                  name="project"
                  required={r.table === "expenses" || !!r.client}
                  aria-label="Project"
                >
                  <option value="">Choose project</option>
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
              )}
              <Button disabled={busy}>Link records</Button>
            </form>
          ))}
        </div>
      )}
      {kind === "share" && (
        <div className="space-y-3 text-sm">
          <p>
            Links expire after seven days. Anyone with a client link can review
            shared designs and download issued invoices for that client.
            Creating a new link invalidates the old one.
          </p>
          {link && (
            <div className="flex gap-2">
              <Input readOnly value={link} onFocus={(e) => e.target.select()} />
              <Button
                onClick={async () => {
                  await navigator.clipboard.writeText(link);
                  toast.success("Copied");
                }}
              >
                Copy
              </Button>
            </div>
          )}
          {[
            ...data.clients.map((c) => ({
              id: c.id,
              name: c.business_name,
              type: "client",
            })),
            ...data.quotes.map((q) => ({
              id: q.id,
              name: q.quotation_number + " · " + q.title + " · " + q.status,
              type: "quote",
              status: q.status,
            })),
          ].map((r) => {
            const grant = data.rows.find(
              (x) => x.key === "access." + r.type + "." + r.id,
            );
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border p-4"
              >
                <span className="mr-auto">{r.name}</span>
                <Button
                  disabled={
                    busy ||
                    ("status" in r &&
                      !["sent", "viewed"].includes(String(r.status)))
                  }
                  onClick={() =>
                    save({ action: "share", kind: r.type, id: r.id })
                  }
                >
                  Create {r.type} link
                </Button>
                {grant?.expires && grant.expires > Date.now() && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      save({ action: "revoke", kind: r.type, id: r.id })
                    }
                  >
                    Revoke
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
