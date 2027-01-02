import { NextResponse } from "next/server";
import { z } from "zod";
import {
  manager,
  database,
  config,
  save,
  one,
  sign,
  failure,
  today,
} from "@/lib/studio-server";
import { advance } from "@/lib/studio";
import { randomUUID } from "node:crypto";
const uuid = z.string().uuid();
const text = z.string().trim().min(1).max(200);
const money = z.number().finite().nonnegative().max(1e9);
const date = z.string().date();
const base = z.object({ name: text });
const schema = z.discriminatedUnion("kind", [
  base.extend({
    kind: z.literal("design"),
    project: uuid,
    url: z.string().url().startsWith("https://"),
    limit: money.int(),
    fee: money,
  }),
  base.extend({
    kind: z.literal("work"),
    project: uuid,
    worker: text,
    date,
    hours: money,
    rate: money,
    amount: money,
  }),
  base.extend({
    kind: z.literal("retainer"),
    client: uuid,
    date,
    amount: money.positive(),
  }),
  base.extend({
    kind: z.literal("renewal"),
    client: uuid,
    date,
    amount: money,
    service: z.enum(["Domain", "Hosting"]),
  }),
]);
export async function GET() {
  try {
    const org = await manager(),
      db = database();
    const [
      clients,
      projects,
      quotes,
      items,
      invoices,
      payments,
      expenses,
      runs,
    ] = await Promise.all([
      db
        .from("clients")
        .select("id,business_name")
        .eq("organisation_id", org)
        .is("deleted_at", null),
      db
        .from("projects")
        .select("id,client_id,name,budget")
        .eq("organisation_id", org)
        .is("deleted_at", null),
      db
        .from("quotations")
        .select("id,quotation_number,title,status,valid_until")
        .eq("organisation_id", org)
        .is("deleted_at", null),
      db
        .from("settings")
        .select("key,value,updated_at")
        .eq("organisation_id", org)
        .like("key", "studio.%").not("key","like","studio.private.%"),
      db
        .from("invoices")
        .select(
          "id,invoice_number,recipient_company,recipient_name,client_id,project_id,status",
        )
        .eq("organisation_id", org)
        .is("deleted_at", null),
      db
        .from("payments")
        .select("invoice_id,amount")
        .eq("organisation_id", org),
      db
        .from("expenses")
        .select("id,title,project_id,amount")
        .eq("organisation_id", org)
        .is("deleted_at", null),
      db
        .from("automation_runs")
        .select(
          "automation_name,status,started_at,completed_at,records_processed,records_pending,error_message",
        )
        .eq("organisation_id", org)
        .order("started_at", { ascending: false })
        .limit(80),
    ]);
    if (
      [
        clients,
        projects,
        quotes,
        items,
        invoices,
        payments,
        expenses,
        runs,
      ].some((x) => x.error)
    )
      throw Error("Could not load all studio records");
    const rows = items.data!.map((r) => ({
      ...r.value,
      key: r.key.slice(7),
      version: r.updated_at,
    }));
    return NextResponse.json({
      invoices: invoices.data,
      expenses: expenses.data,
      clients: clients.data,
      quotes: quotes.data,
      rows,
      runs: runs.data,
      today: today(),
      projects: projects.data!.map((p) => {
        const ids = new Set(
          invoices
            .data!.filter(
              (i) => i.project_id === p.id && i.status !== "cancelled",
            )
            .map((i) => i.id),
        );
        return {
          ...p,
          collected: payments
            .data!.filter((x) => ids.has(x.invoice_id))
            .reduce((a, b) => a + Number(b.amount), 0),
          expenses: expenses
            .data!.filter((x) => x.project_id === p.id)
            .reduce((a, b) => a + Number(b.amount), 0),
        };
      }),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    const org = await manager(),
      b = await req.json();
    if (b.action === "attach") {
      const table = z.enum(["invoices", "projects", "expenses"]).parse(b.table);
      const target = await one(org, table, uuid.parse(b.id));
      const patch: Record<string, string> = {};
      if (table !== "expenses" && b.client) {
        const client = await one(org, "clients", uuid.parse(b.client));
        if (target.client_id && target.client_id !== client.id)
          throw Error("Already linked to a client");
        patch.client_id = client.id;
      }
      if (table !== "projects" && (b.project || target.project_id)) {
        const p = await one(
          org,
          "projects",
          uuid.parse(b.project || target.project_id),
        );
        if (target.project_id && target.project_id !== p.id)
          throw Error("Already linked to a project");
        if (
          table === "invoices" &&
          p.client_id !== (patch.client_id || target.client_id)
        )
          throw Error("Client must match the selected project");
        patch.project_id = p.id;
      }
      if (!Object.keys(patch).length) throw Error("Choose a matching record");
      await database()
        .from(table)
        .update(patch)
        .eq("organisation_id", org)
        .eq("id", target.id)
        .eq("updated_at", target.updated_at)
        .select("id")
        .single()
        .throwOnError();
    } else if (b.action === "create") {
      const item = schema.parse(b.item);
      const client =
        "client" in item
          ? item.client
          : (await one(org, "projects", item.project)).client_id;
      if (client) await one(org, "clients", client);
      if (item.kind === "design" && !client)
        throw Error("Link a client to this project first");
      await save(org, "record." + randomUUID(), {
        ...item,
        client,
        stage: item.kind === "design" ? "Draft" : "Active",
        history: [],
        revisions: 0,
        extra: 0,
        paid: 0,
      });
    } else if (b.action === "share" || b.action === "revoke") {
      const kind = z.enum(["client", "quote"]).parse(b.kind),
        id = uuid.parse(b.id);
      const target = await one(
        org,
        kind === "quote" ? "quotations" : "clients",
        id,
      );
      const key = "access." + kind + "." + id;
      if (b.action === "revoke") {
        await save(org, key, { disabled: true });
        return NextResponse.json({ ok: true });
      }
      if (
        kind === "quote" &&
        (!["sent", "viewed"].includes(target.status) ||
          (target.valid_until && target.valid_until < today()))
      )
        throw Error("Only valid sent quotations can be shared");
      const nonce = randomUUID(),
        expires = Date.now() + 7 * 86400000;
      const signature = sign(org, key, nonce);
      await save(org, key, { nonce, expires, version: target.updated_at });
      return NextResponse.json({
        path: "/q/review#" + [org, kind, id, signature].join("."),
      });
    } else {
      const key = z
        .string()
        .regex(/^record\.[a-f0-9-]{36}$/)
        .parse(b.key);
      const row = await config(org, key);
      if (!row || b.version !== row.updated_at)
        throw Error("Record changed. Refresh first.");
      const v = row.value;
      if (b.action === "archive") v.stage = "Archived";
      else if (b.action === "pay" && v.kind === "work") v.paid = v.amount;
      else if (b.action === "renew" && v.kind === "renewal")
        v.date = date.parse(b.date);
      else if (b.action === "advance" && v.kind === "design") {
        if (v.stage === "Draft" && b.url)
          v.url = z.string().url().startsWith("https://").parse(b.url);
        v.stage = advance(v.stage, b.action);
        v.history.push({ stage: v.stage, date: today(), url: v.url });
      } else throw Error("Invalid action");
      await save(org, key, v, row.updated_at);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
