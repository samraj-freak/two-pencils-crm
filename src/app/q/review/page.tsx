"use client";
import { useState, useEffect } from "react";
import type { Invoice, Organisation, Quotation } from "@/lib/types";
import { formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
type Review = {
  name: string;
  stage: string;
  url: string;
  limit: number;
  fee: number;
  extra: number;
  revisions: number;
  key: string;
  version: string;
};
type Portal = {
  error?: string;
  done?: string;
  client?: { business_name: string };
  business?: Organisation;
  invoices?: Invoice[];
  designs?: Review[];
  quote?: Quotation & {
    quotation_items: { title: string; quantity: number; line_total: number }[];
  };
};
export default function ReviewPage() {
  const [data, set] = useState<Portal>({}),
    [busy, wait] = useState(false);
  async function send(fields: Record<string, unknown> = {}) {
    wait(true);
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, token: location.hash.slice(1) }),
      });
      set(await response.json());
    } catch {
      set({ error: "Connection interrupted. Reload to verify your response." });
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void send();
  }, []);
  const q = data.quote;
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-12 text-sm">
      <header className="border-b pb-6">
        <p className="mb-3 text-xs font-bold uppercase tracking-widest text-orange-600">
          Two Pencils Design Studio
        </p>
        <h1 className="text-3xl font-semibold">
          {data.client?.business_name || q?.quotation_number || "Client review"}
        </h1>
      </header>
      <div role="status">
        {busy
          ? "Please wait…"
          : data.error ||
            (data.done
              ? "Quotation " + data.done + ". Your response has been recorded."
              : "")}
      </div>
      {q && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">{q.title}</h2>
          <p>
            {q.recipient_company || q.recipient_name} · Valid through{" "}
            {q.valid_until}
          </p>
          <p className="whitespace-pre-wrap">{q.scope_of_work}</p>
          {q.quotation_items.map((i, n) => (
            <p key={n} className="flex justify-between gap-3 border-b pb-3">
              <span>
                {i.title} × {i.quantity}
              </span>
              {formatINR(i.line_total)}
            </p>
          ))}
          <p className="text-xl font-bold">Total {formatINR(q.grand_total)}</p>
          <p className="whitespace-pre-wrap">{q.terms_and_conditions}</p>
          {["accepted", "rejected"].map((action) => (
            <Button
              className="mr-2"
              key={action}
              disabled={busy}
              variant={action === "accepted" ? "default" : "outline"}
              onClick={() => {
                if (
                  confirm(
                    "Record this quotation as " +
                      action +
                      "? This closes the link.",
                  )
                )
                  void send({ action });
              }}
            >
              {action === "accepted" ? "Accept quotation" : "Reject quotation"}
            </Button>
          ))}
        </section>
      )}
      {data.designs?.map((d) => (
        <article className="space-y-3 rounded-xl border p-5" key={d.key}>
          <p>
            {d.stage} · {d.revisions} revisions · {d.limit} included ·{" "}
            {formatINR(d.extra)} extras
          </p>
          <h2 className="text-xl font-semibold">{d.name}</h2>
          <a
            className="underline"
            href={d.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open design ↗
          </a>
          {d.stage === "Client review" && (
            <form
              className="space-y-3"
              onSubmit={(ev) => {
                ev.preventDefault();
                const form = new FormData(ev.currentTarget);
                void send({
                  action: "revise",
                  key: d.key,
                  version: d.version,
                  feedback: form.get("feedback"),
                  acceptFee: form.has("fee"),
                });
              }}
            >
              <textarea
                required
                maxLength={2000}
                name="feedback"
                className="block w-full rounded border p-3"
                placeholder="Describe requested changes"
              />
              {d.revisions >= d.limit && (
                <label className="block">
                  <input name="fee" required type="checkbox" /> I accept{" "}
                  {formatINR(d.fee)} for this additional revision
                </label>
              )}
              <Button disabled={busy} variant="outline">
                Request revision
              </Button>{" "}
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (confirm("Approve this design?"))
                    void send({
                      action: "approve",
                      key: d.key,
                      version: d.version,
                    });
                }}
              >
                Approve design
              </Button>
            </form>
          )}
        </article>
      ))}
      {data.client && <h2 className="font-semibold">Invoices</h2>}
      {data.invoices?.map((i) => (
        <Button
          key={i.invoice_number}
          variant="outline"
          onClick={async () => {
            const { exportInvoicePDF } = await import("@/lib/pdf");
            await exportInvoicePDF(i, data.business);
          }}
        >
          Download {i.invoice_number} · {formatINR(i.grand_total)}
        </Button>
      ))}
      {data.client && !data.invoices?.length && <p>No invoices shared yet.</p>}
    </main>
  );
}
