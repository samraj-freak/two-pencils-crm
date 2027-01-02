import { database, config, save, today, one } from "./studio-server";
import {
  refreshGoogleAccessToken,
  readGoogleSheetRows,
  singleMailbox,
} from "./google";
import { decryptSecret } from "./security";
import { calculateLeadScore, amountToIndianWords } from "./domain";
import { getOrgScoringRules } from "./supabase/auth-context";
import { nextMonth, extractPostLinks } from "./studio";
import { createHash } from "node:crypto";

export async function googleToken(org: string, provider: string) {
  const { data } = await database()
    .from("integrations")
    .select("encrypted_credentials,account_email")
    .eq("organisation_id", org)
    .eq("provider", provider)
    .single();
  if (
    !data?.encrypted_credentials ||
    data.account_email !==
      (process.env.GMAIL_EXPECTED_SENDER || "contact@twopencils.design")
  )
    throw Error("Connect the official Google account");
  return refreshGoogleAccessToken(decryptSecret(data.encrypted_credentials));
}

export async function sheets(org: string) {
  const db = database(),
    token = await googleToken(org, "google_sheets");
  const { data: source } = await db
    .from("automation_runs")
    .select("metadata")
    .eq("organisation_id", org)
    .like("automation_name", "Outreach snapshot%")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const sheet = process.env.OUTREACH_SHEET_ID || source?.metadata?.sheet;
  if (!sheet || !/^[\w-]+$/.test(sheet)) throw Error("Set OUTREACH_SHEET_ID");
  const [queue, replies] = await Promise.all(
    ["Sheet1!A1:O", "'Reply CRM'!A1:L"].map((range) =>
      readGoogleSheetRows(token, sheet, range),
    ),
  );
  if (
    queue[4]?.[2] !== "Verified recipient" ||
    replies[0]?.[2] !== "Recipient" ||
    queue[2]?.[1] !==
      (process.env.GMAIL_EXPECTED_SENDER || "contact@twopencils.design")
  )
    throw Error("Tracker columns or sender changed. Check the sheet.");
  const { data: pool } = await db
    .from("leads")
    .select("*")
    .eq("organisation_id", org)
    .throwOnError();
  if (pool.length >= 1000)
    throw Error("Review lead pagination before importing");
  const targets = new Map<
    string,
    { name: string; row?: string[]; reply?: string[] }
  >();
  for (const row of queue.slice(5)) {
    const email = singleMailbox(row[2] || "");
    if (email && row[0]) targets.set(email, { name: row[0], row });
  }
  for (const reply of replies.slice(1)) {
    const email = singleMailbox(reply[2] || "");
    if (!email || !reply[1] || /VENDOR OFFER/i.test(reply[4])) continue;
    targets.set(email, {
      ...(targets.get(email) || { name: reply[1] }),
      reply,
    });
  }
  let changed = 0,
    pending = 0;
  const blocks = [];
  for (const [email, { row, reply, name }] of targets) {
    const stage = reply?.[4] || row?.[12] || row?.[8] || "";
    const action = reply?.[7] || "";
    const blocked =
      /HARD BOUNCE|UNSUBSCRIB|DO NOT CONTACT|OPTED OUT|^OPT.OUT$|DECLINED/i.test(
        stage,
      ) || /SUPPRESS|^OPT.OUT$|UNSUBSCRIBED/i.test(reply?.[6] || "");
    const hold =
      blocked ||
      !!row?.[13] ||
      /hold|monitor|no (?:repeat|follow)|wait for/i.test(action);
    if (blocked)
      blocks.push({
        organisation_id: org,
        email,
        normalised_email: email,
        source: "sheets_sync",
        reason: /BOUNCE/.test(stage) ? "bounced" : "do_not_contact",
      });
    const same = pool.filter(
      (l) =>
        l.normalised_email === email ||
        l.business_email?.toLowerCase() === email,
    );
    if (same.length > 1 || same[0]?.deleted_at) {
      pending++;
      continue;
    }
    const l = same[0];
    const next =
      /POSITIVE|INTERESTED/.test(stage) && !/NOT INTERESTED/.test(stage)
        ? "interested"
        : /DECLINED|REPLIED/.test(stage)
          ? "replied"
          : /SENT/.test(stage)
            ? "contacted"
            : "new_lead";
    const fields = {
      sheet,
      source_stage: stage,
      sheet_restriction: blocked ? "blocked" : hold ? "hold" : "clear",
      action,
      due: reply?.[8] || "",
      market: row?.[6] || l?.custom_fields?.market || "",
      campaign_status: queue[0][1],
      reply_checked: reply?.[0] || "",
    };
    if (l) {
      if (l.custom_fields?.sheet !== sheet) {
        pending++;
        continue;
      }
      const current = [
        "new_lead",
        "qualified",
        "contacted",
        "follow_up",
        "replied",
        "interested",
      ];
      const status =
        current.includes(l.status) &&
        current.indexOf(next) > current.indexOf(l.status)
          ? next
          : l.status;
      const custom_fields = { ...l.custom_fields, ...fields };
      const tags =
        hold && !blocked
          ? [...new Set([...(l.tags || []), "Outreach hold"])]
          : (l.tags || []).filter((tag:string)=>tag!=="Outreach hold" || l.do_not_contact);
      if (
        status === l.status &&
        (!blocked || l.do_not_contact) &&
        Object.entries(fields).every(([k, v]) => l.custom_fields[k] === v)
      )
        continue;
      if (changed >= 25) {
        pending++;
        continue;
      }
      await db
        .from("leads")
        .update({
          status,
          custom_fields,
          tags,
          do_not_contact: blocked || l.do_not_contact,
        })
        .eq("organisation_id", org)
        .eq("id", l.id)
        .eq("updated_at", l.updated_at)
        .select("id")
        .single()
        .throwOnError();
    } else {
      if (
        pool.some(
          (x) =>
            x.business_name.trim().toLowerCase() === name.trim().toLowerCase(),
        ) ||
        changed >= 25
      ) {
        pending++;
        continue;
      }
      const lead_code =
        "TP-SH-" +
        createHash("sha256").update(email).digest("hex").slice(0, 16);
      await db
        .from("leads")
        .upsert(
          {
            organisation_id: org,
            lead_code,
            business_name: name,
            business_email: email,
            normalised_email: email,
            lead_source: "Official Outreach Sender",
            status: next,
            is_white_label: row?.[1] === "WHITE_LABEL",
            custom_fields: fields,
            do_not_contact: blocked,
            data_origin: "sheets_sync",
            source_url: row?.[5] || null,
            country: null,
            state: null,
            tags: hold && !blocked ? ["Outreach hold"] : [],
          },
          { onConflict: "organisation_id,lead_code", ignoreDuplicates: true },
        )
        .throwOnError();
    }
    changed++;
  }
  if (blocks.length)
    await db
      .from("suppression_list")
      .upsert(blocks, {
        onConflict: "organisation_id,normalised_email",
        ignoreDuplicates: true,
      })
      .throwOnError();
  return { count: changed, pending };
}

export async function scoreLeads(org: string) {
  const db = database(),
    rules = await getOrgScoringRules(db, org);
  const { data: leads } = await db
    .from("leads")
    .select("*")
    .eq("organisation_id", org)
    .is("deleted_at", null)
    .throwOnError();
  const { data: messages } = await db
    .from("email_messages")
    .select("lead_id,status")
    .eq("organisation_id", org)
    .in("status", ["positive_reply", "replied", "negative_reply"])
    .or("reply_sentiment.is.null,reply_sentiment.neq.auto_reply")
    .throwOnError();
  const changed = leads
    .map((l) => {
      const replies = messages.filter((m) => m.lead_id === l.id);
      const score = calculateLeadScore(
        {
          ...l,
          has_positive_reply: replies.some(
            (x) => x.status === "positive_reply",
          ),
          has_reply: !!replies.length,
        },
        rules,
      );
      return { l, score };
    })
    .filter(
      ({ l, score }) =>
        l.lead_score !== score.totalScore || l.score_tier !== score.tier,
    );
  const batch = changed.slice(0, 60);
  for (let i = 0; i < batch.length; i += 6)
    await Promise.all(
      batch.slice(i, i + 6).map(async ({ l, score }) => {
        await db
          .from("leads")
          .update({ lead_score: score.totalScore, score_tier: score.tier })
          .eq("organisation_id", org)
          .eq("id", l.id)
          .eq("updated_at", l.updated_at)
          .select("id")
          .single()
          .throwOnError();
        await db
          .from("lead_scores")
          .insert({
            lead_id: l.id,
            organisation_id: org,
            total_score: score.totalScore,
            tier: score.tier,
            breakdown: score.breakdown,
            rules_snapshot: rules,
          })
          .throwOnError();
      }),
    );
  return { count: batch.length, pending: changed.length - batch.length };
}

export async function calendar(org: string) {
  const db = database(),
    token = await googleToken(org, "google_calendar");
  const { data } = await db
    .from("meetings")
    .select("*")
    .eq("organisation_id", org)
    .gte("end_at", new Date().toISOString())
    .throwOnError();
  const state = await config(org, "calendar"),
    synced: Record<string, string> = state?.value?.synced || {};
  const todo = data.filter(
    (m) =>
      synced[m.id] !== m.updated_at &&
      !["completed", "no_show"].includes(m.status) &&
      (m.google_event_id || m.status !== "cancelled"),
  );
  for (const m of todo.slice(0, 10)) {
    const id = "tp" + m.id.replaceAll("-", ""),
      base = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
    if (m.google_event_id && m.google_event_id !== id)
      throw Error("Review externally linked calendar event before editing");
    const payload = {
      summary: m.title,
      description: [m.description, m.meeting_link].filter(Boolean).join("\n"),
      location: m.location || "",
      visibility: "private",
      start: { dateTime: m.start_at },
      end: { dateTime: m.end_at },
    };
    const call = (method: string) =>
      fetch(base + (method === "POST" ? "" : "/" + id) + "?sendUpdates=none", {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body:
          method === "DELETE"
            ? undefined
            : JSON.stringify(method === "POST" ? { ...payload, id } : payload),
      });
    const cancel = m.status === "cancelled";
    let response = await call(
      cancel ? "DELETE" : m.google_event_id ? "PATCH" : "POST",
    );
    if (!cancel && response.status === 409) response = await call("PATCH");
    if (!response.ok && !(cancel && [404, 410].includes(response.status)))
      throw Error(
        "Calendar sync failed (" +
          response.status +
          "). Check Calendar API and account access.",
      );
    if (!m.google_event_id) {
      const { data: stored } = await db
        .from("meetings")
        .update({ google_event_id: id })
        .eq("organisation_id", org)
        .eq("id", m.id)
        .eq("updated_at", m.updated_at)
        .select("updated_at")
        .single()
        .throwOnError();
      synced[m.id] = stored.updated_at;
    } else synced[m.id] = m.updated_at;
  }
  await save(org, "calendar", { synced });
  return {
    count: Math.min(todo.length, 10),
    pending: Math.max(0, todo.length - 10),
  };
}

export async function billing(org: string) {
  const db = database();
  const { data: rows } = await db
    .from("settings")
    .select("*")
    .eq("organisation_id", org)
    .like("key", "studio.record.%")
    .throwOnError();
  let count = 0,
    pending = 0;
  for (const r of rows) {
    const v = r.value;
    if (v.stage !== "Active") continue;
    if (
      ["renewal", "retainer"].includes(v.kind) &&
      Date.parse(v.date) - Date.parse(today()) <= 30 * 86400000
    )
      pending++;
    if (v.kind !== "retainer" || v.date > today()) continue;
    const client = await one(org, "clients", v.client);
    const number = "TP-RET-" + r.id.slice(0, 8) + "-" + v.date;
    await db
      .from("invoices")
      .upsert(
        {
          organisation_id: org,
          invoice_number: number,
          client_id: v.client,
          invoice_type: "recurring",
          recurrence_interval: "monthly",
          recipient_name: client.contact_person || client.business_name,
          recipient_company: client.business_name,
          recipient_email: client.email,
          issue_date: v.date,
          due_date: new Date(Date.parse(v.date) + 7 * 86400000)
            .toISOString()
            .slice(0, 10),
          status: "draft",
          subtotal: v.amount,
          grand_total: v.amount,
          balance_due: v.amount,
          amount_in_words: amountToIndianWords(v.amount),
        },
        {
          onConflict: "organisation_id,invoice_number",
          ignoreDuplicates: true,
        },
      )
      .throwOnError();
    const { data: inv } = await db
      .from("invoices")
      .select("id,status,client_id,invoice_items(id)")
      .eq("organisation_id", org)
      .eq("invoice_number", number)
      .single()
      .throwOnError();
    if (inv.client_id !== v.client)
      throw Error("Review invoice number conflict");
    if (!inv.invoice_items.length && inv.status === "draft")
      await db
        .from("invoice_items")
        .upsert(
          {
            id: inv.id,
            invoice_id: inv.id,
            title: v.name,
            quantity: 1,
            unit_price: v.amount,
            line_total: v.amount,
          },
          { onConflict: "id", ignoreDuplicates: true },
        )
        .throwOnError();
    await save(
      org,
      r.key.slice(7),
      { ...v, date: nextMonth(v.date), lastInvoice: number },
      r.updated_at,
    );
    count++;
  }
  return { count, pending };
}

const site = "https://www.twopencils.design";
async function check(path: string) {
  const started = Date.now();
  try {
    const r = await fetch(site + path, {
      signal: AbortSignal.timeout(9000),
      cache: "no-store",
      redirect: "error",
    });
    const html = (await r.text()).slice(0, 800000);
    const issues: string[] = [];
    if (!r.ok) issues.push("HTTP " + r.status);
    if (path === "/robots.txt") {
      if (!/user-agent:/i.test(html)) issues.push("No crawler directives");
    } else if (path === "/sitemap.xml") {
      if (!/<loc>/i.test(html)) issues.push("Empty sitemap");
    } else {
      if (!/<title>[^<]+<\/title>/i.test(html)) issues.push("Missing title");
      if (!/<meta[^>]+name=["']description["']/i.test(html))
        issues.push("Missing description");
      if (!/<link[^>]+rel=["']canonical["']/i.test(html))
        issues.push("Missing canonical");
      if (!/<h1[ >]/i.test(html)) issues.push("Missing H1");
      if (/<meta[^>]+noindex/i.test(html)) issues.push("Noindex");
      if (path === "/contact" && !/<form\b|mailto:|tel:/i.test(html))
        issues.push("Contact controls missing");
      if (path === "/" && !/href=["']\/contact/.test(html))
        issues.push("Contact navigation missing");
    }
    return { path, status: r.status, ms: Date.now() - started, issues, html };
  } catch {
    return {
      path,
      status: 0,
      ms: Date.now() - started,
      issues: ["Unavailable or redirect"],
      html: "",
    };
  }
}
export async function website(org: string) {
  const previous = (await config(org, "site"))?.value;
  const pages = await Promise.all(
    ["/", "/contact", "/blog", "/robots.txt", "/sitemap.xml"].map(check),
  );
  const posts = extractPostLinks(pages[2].html);
  if (!posts.length) pages[2].issues.push("No article links detected");
  const urls = [
    ...new Set(
      Array.from(
        pages[0].html.matchAll(/href=["'](\/[a-z0-9-]+)["']/gi),
        (m) => m[1],
      ),
    ),
  ]
    .filter((x) => !["/blog", "/contact", "/admin", "/login"].includes(x))
    .slice(0, 5);
  const extra = await Promise.all(
    [...urls, ...posts.slice(0, 3).map((x) => "/blog/" + x)].map(check),
  );
  const missing = posts.filter((p) => !pages[4].html.includes("/blog/" + p));
  const checks = [...pages, ...extra].map(({ path, status, ms, issues }) => ({
    path,
    status,
    ms,
    issues,
  }));
  const pending = checks.filter((x) => x.issues.length).length + missing.length;
  const history = [
    { date: today(), count: posts.length, pending },
    ...(previous?.history || []).filter(
      (x: { date: string }) => x.date !== today(),
    ),
  ].slice(0, 30);
  const added: string[] = previous?.posts
    ? posts.filter((p) => !previous.posts.includes(p))
    : [];
  await save(org, "site", {
    checks,
    posts: posts.length ? posts : previous?.posts || [],
    missing,
    history,
    added: added.length ? added : previous?.added || [],
    published: added.length ? today() : previous?.published,
    checked: new Date().toISOString(),
  });
  return { count: checks.length, pending };
}
export async function rankings(org: string) {
  const token = await googleToken(org, "google_sheets"),
    headers = {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    };
  const list = await fetch("https://www.googleapis.com/webmasters/v3/sites", {
    headers,
  });
  if (!list.ok)
    throw Error("Enable Search Console API, then authorise ranking access.");
  const entries = (await list.json()).siteEntry || [];
  const prop = entries.find((p: { siteUrl: string }) =>
    ["sc-domain:twopencils.design", site + "/"].includes(p.siteUrl),
  );
  if (!prop) throw Error("Verify twopencils.design in Google Search Console.");
  const days = (n: number) =>
    new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const query = async (n: number) => {
    const res = await fetch(
      "https://www.googleapis.com/webmasters/v3/sites/" +
        encodeURIComponent(prop.siteUrl) +
        "/searchAnalytics/query",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          startDate: days(n + 27),
          endDate: days(n),
          dimensions: ["query"],
          rowLimit: 50,
        }),
      },
    );
    if (!res.ok)
      throw Error("Search Console query failed (" + res.status + ")");
    return ((await res.json()).rows || []) as {
      keys: string[];
      position: number;
      clicks: number;
      impressions: number;
    }[];
  };
  const [now, before] = await Promise.all([query(3), query(31)]);
  await save(org, "ranking", {
    start: days(30),
    end: days(3),
    keywords: now.map((x) => ({
      term: x.keys[0],
      position: x.position,
      clicks: x.clicks,
      impressions: x.impressions,
      prior: before.find((y) => y.keys[0] === x.keys[0])?.position,
    })),
  });
  return { count: now.length, pending: 0 };
}
