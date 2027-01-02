"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/fetcher";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import type { DuplicateMatch } from "@/lib/domain";
type Row = {
  id: string;
  business_name: string;
  lead_code: string;
  action: string;
  blocked: boolean;
  lead_score: number;
  status: string;
  duplicates: DuplicateMatch[];
};
type Entry = { at: string; title: string; type: string; detail?: string };
export default function Sales() {
  const [leads, set] = useState<Row[]>([]),
    [id, select] = useState(""),
    [filter, search] = useState(""),
    [mode, view] = useState("All"),
    [events, show] = useState<Entry[]>([]),
    [busy, wait] = useState(false),
    [loading, load] = useState(true);
  async function refresh() {
    const r = await apiFetch<{ leads: Row[] }>("/api/studio/timeline");
    if (r.error) toast.error(r.error);
    set(r.data?.leads || []);
    load(false);
  }
  useEffect(() => {
    void refresh();
  }, []);
  const rows = leads.filter(
    (l) =>
      (l.business_name + " " + l.lead_code)
        .toLowerCase()
        .includes(filter.toLowerCase()) &&
      (mode === "Duplicates"
        ? l.duplicates.length
        : mode === "On hold"
          ? l.blocked
          : mode === "Actionable"
            ? !l.blocked && !["lost", "won"].includes(l.status)
            : true),
  );
  const current = rows.find((x) => x.id === id) || rows[0],
    active = current?.id;
  useEffect(() => {
    let valid = true;
    show([]);
    if (active)
      apiFetch<{ events: Entry[] }>("/api/studio/timeline?id=" + active).then(
        (r) => {
          if (valid) {
            if (r.error) toast.error(r.error);
            show(r.data?.events || []);
          }
        },
      );
    return () => {
      valid = false;
    };
  }, [active, leads]);
  async function submit(url: string, body: object) {
    wait(true);
    const r = await apiFetch(url, {
      method: "POST",
      body: JSON.stringify(body),
    });
    wait(false);
    if (r.error) {
      toast.error(r.error);
      return false;
    }
    toast.success("Saved");
    await refresh();
    return true;
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales workspace"
        description="Review the next step, log conversations and resolve duplicate records. Nothing here sends a message."
      />
      <div className="flex flex-wrap items-center gap-2">
        {["All", "Actionable", "On hold", "Duplicates"].map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mode === m ? "default" : "outline"}
            onClick={() => view(m)}
          >
            {m}
          </Button>
        ))}
        <span className="text-xs">{rows.length} leads</span>
        <div className="ml-auto">
          <Input
            placeholder="Find a business or lead ID"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[310px_1fr]">
        <Card className="max-h-72 overflow-auto lg:max-h-[72vh]">
          {rows.map((l) => (
            <button
              key={l.id}
              onClick={() => select(l.id)}
              className={
                "block w-full border-b p-4 text-left text-sm hover:bg-orange-500/10 " +
                (active === l.id ? "bg-orange-500/10" : "")
              }
            >
              <span className="float-right font-mono text-xs">
                {l.lead_score}/100
              </span>
              <strong>{l.business_name}</strong>
              <div className="mt-1 text-xs opacity-70">
                {l.status.replaceAll("_", " ")} ·{" "}
                {l.blocked ? "On hold" : l.lead_code}
              </div>
            </button>
          ))}
          {!rows.length && (
            <p className="p-5 text-sm">
              {loading ? "Loading leads…" : "No matching leads"}
            </p>
          )}
        </Card>
        {current && (
          <Card>
            <CardContent className="space-y-5 p-5">
              <h2 className="text-xl font-semibold">{current.business_name}</h2>
              <div className="rounded-lg bg-orange-500/10 p-4 text-sm">
                {current.action}
              </div>
              {current.duplicates.map((d) => (
                <div
                  key={d.existing.id}
                  className="space-y-2 border-b pb-3 text-sm"
                >
                  Possible duplicate · {d.existing.business_name} (
                  {d.matchedBy.join(", ")})
                  <div>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Keep " +
                              current.business_name +
                              " and archive " +
                              d.existing.business_name +
                              " after moving linked records?",
                          )
                        )
                          void submit("/api/leads/merge", {
                            primaryId: active,
                            duplicateId: d.existing.id,
                          });
                      }}
                    >
                      Merge into this lead
                    </Button>
                  </div>
                </div>
              ))}
              <form
                key={active}
                className="flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  if (
                    await submit("/api/studio/timeline", {
                      id: active,
                      ...Object.fromEntries(new FormData(form)),
                    })
                  )
                    form.reset();
                }}
              >
                <div>
                  <NativeSelect aria-label="Interaction type" name="type">
                    <option value="note">Note</option>
                    <option value="call">Call</option>
                    <option value="whatsapp">WhatsApp</option>
                  </NativeSelect>
                </div>
                <div className="min-w-36 flex-1">
                  <Input
                    name="text"
                    required
                    placeholder="What happened?"
                    maxLength={2000}
                  />
                </div>
                <Button disabled={busy}>Log activity</Button>
              </form>
              <h3 className="font-semibold">Timeline</h3>
              {events.map((e, i) => (
                <div
                  key={i}
                  className="border-l-2 border-orange-400 pl-4 text-sm"
                >
                  <p className="text-xs opacity-65">
                    {new Date(e.at).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}{" "}
                    IST · {e.type}
                  </p>
                  <p className="my-1 font-semibold">{e.title}</p>
                  <p className="break-words">{e.detail}</p>
                </div>
              ))}
              {!events.length && (
                <p className="text-sm">No activities to display.</p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
