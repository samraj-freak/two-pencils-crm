import { NextResponse } from "next/server";
import { z } from "zod";
import {
  database,
  config,
  save,
  sign,
  matches,
  today,
} from "@/lib/studio-server";
import { advance } from "@/lib/studio";
export async function POST(req: Request) {
  try {
    const b = await req.json();
    const [org, kind, id, signature] = z
      .tuple([
        z.string().uuid(),
        z.enum(["client", "quote"]),
        z.string().uuid(),
        z.string().length(43),
      ])
      .parse(b.token.split("."));
    const key = "access." + kind + "." + id,
      grant = (await config(org, key))?.value,
      db = database();
    if (
      !grant?.nonce ||
      !(grant.expires > Date.now()) ||
      !matches(signature, sign(org, key, grant.nonce))
    )
      throw Error();
    if (kind === "quote") {
      const { data: q } = await db
        .from("quotations")
        .select(
          "id,updated_at,status,quotation_number,title,valid_until,grand_total,terms_and_conditions,recipient_name,recipient_company,scope_of_work,quotation_items(title,description,quantity,unit_price,line_total)",
        )
        .eq("organisation_id", org)
        .eq("id", id)
        .is("deleted_at", null)
        .single();
      if (
        !q ||
        q.updated_at !== grant.version ||
        !["sent", "viewed"].includes(q.status) ||
        (q.valid_until && q.valid_until < today())
      )
        throw Error();
      if (!b.action) return NextResponse.json({ quote: q });
      const status = z.enum(["accepted", "rejected"]).parse(b.action);
      const { error } = await db
        .from("quotations")
        .update({ status, [status + "_at"]: new Date().toISOString() })
        .eq("organisation_id", org)
        .eq("id", id)
        .eq("status", q.status)
        .eq("updated_at", q.updated_at)
        .is("deleted_at", null)
        .select("id")
        .single();
      if (error) throw Error();
      return NextResponse.json({ done: status });
    }
    const { data: client } = await db
      .from("clients")
      .select("business_name")
      .eq("organisation_id", org)
      .eq("id", id)
      .is("deleted_at", null)
      .single();
    if (!client) throw Error();
    const { data: projects } = await db
      .from("projects")
      .select("id")
      .eq("organisation_id", org)
      .eq("client_id", id)
      .is("deleted_at", null)
      .throwOnError();
    const allowed = (v: Record<string, string>) =>
      v.kind === "design" &&
      v.client === id &&
      projects.some((p) => p.id === v.project);
    if (b.action) {
      const key = z
          .string()
          .regex(/^record\.[a-f0-9-]{36}$/)
          .parse(b.key),
        r = await config(org, key),
        v = r?.value;
      if (
        !v ||
        !allowed(v) ||
        v.stage !== "Client review" ||
        b.version !== r.updated_at
      )
        throw Error();
      const action = z.enum(["approve", "revise"]).parse(b.action);
      const feedback = z
        .string()
        .trim()
        .max(2000)
        .parse(b.feedback || "");
      if (action === "revise") {
        if (!feedback) throw Error();
        if (v.revisions >= v.limit) {
          if (b.acceptFee !== true) throw Error();
          v.extra += v.fee;
        }
        v.revisions++;
      }
      v.stage = advance(v.stage, action);
      v.history.push({
        action,
        stage: v.stage,
        date: today(),
        feedback,
        extra: v.extra,
      });
      await save(org, key, v, r.updated_at);
    }
    const { data: rows } = await db
      .from("settings")
      .select("key,value,updated_at")
      .eq("organisation_id", org)
      .like("key", "studio.record.%")
      .throwOnError();
    const designs = rows
      .filter(
        (r) =>
          allowed(r.value) &&
          ["Client review", "Approved", "Delivered"].includes(r.value.stage),
      )
      .map((r) => {
        const { name, url, stage, limit, revisions, fee, extra } = r.value;
        return {
          name,
          url,
          stage,
          limit,
          revisions,
          fee,
          extra,
          key: r.key.slice(7),
          version: r.updated_at,
        };
      });
    const { data: invoices } = await db
      .from("invoices")
      .select(
        "invoice_number,issue_date,due_date,invoice_type,recipient_company,recipient_name,recipient_address,recipient_gstin,recipient_email,recipient_phone,subtotal,discount_amount,gst_enabled,gst_rate,gst_amount,grand_total,paid_amount,balance_due,amount_in_words,terms_and_conditions,status,items:invoice_items(title,description,quantity,unit_price,line_total)",
      )
      .eq("organisation_id", org)
      .eq("client_id", id)
      .is("deleted_at", null)
      .in("status", ["sent", "paid", "partially_paid", "overdue"])
      .throwOnError();
    const { data: business } = await db
      .from("organisations")
      .select("name,address,gstin")
      .eq("id", org)
      .maybeSingle();
    return NextResponse.json({ client, designs, invoices, business });
  } catch {
    return NextResponse.json(
      {
        error:
          "Link expired, revoked or changed. Request a fresh link or reload before retrying.",
      },
      { status: 400 },
    );
  }
}
