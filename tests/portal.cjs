const ts = require("typescript"),
  fs = require("fs"),
  path = require("path"),
  Module = require("module"),
  assert = require("assert/strict");
const orig = Module._resolveFilename;
Module._resolveFilename = function (p, ...rest) {
  return orig.call(
    this,
    p.startsWith("@/") ? path.resolve("src", p.slice(2)) : p,
    ...rest,
  );
};
require.extensions[".ts"] = (m, p) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(p, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    p,
  );
const server = require("@/lib/studio-server.ts");
process.env.ENCRYPTION_KEY = "for-local-tests-only";
const review = require("@/app/api/review/route.ts"),
  studio = require("@/app/api/studio/route.ts");
const org = crypto.randomUUID(),
  client = crypto.randomUUID(),
  project = crypto.randomUUID(),
  quote = crypto.randomUUID(),
  map = new Map();
const tables = {
  clients: [{ id: client, business_name: "Test" }],
  projects: [{ id: project, client_id: client }],
  quotations: [{ id: quote, status: "sent", updated_at: "1" }],
  invoices: [
    { id: "private", client_id: crypto.randomUUID(), status: "sent" },
    { id: "draft", client_id: client, status: "draft" },
    { id: "visible", client_id: client, status: "paid" },
  ],
  organisations: [{ id: org }],
};
server.manager = async () => org;
server.config = async (o, k) => structuredClone(map.get(k));
server.one = async (o, t, id) => tables[t].find((x) => x.id === id);
server.save = async (o, k, v) =>
  map.set(k, {
    key: "studio." + k,
    value: structuredClone(v),
    updated_at: crypto.randomUUID(),
  });
server.database = () => ({
  from: (t) => {
    let rows = t === "settings" ? [...map.values()] : tables[t],
      patch;
    const chain = {
      select: () => chain,
      update: (x) => {
        patch = x;
        return chain;
      },
      eq: (k, v) => {
        if (k !== "organisation_id") rows = rows.filter((r) => r[k] === v);
        return chain;
      },
      like: () => chain,
      is: () => chain,
      in: (k, vs) => {
        rows = rows.filter((r) => vs.includes(r[k]));
        return chain;
      },
      throwOnError: () => ({ data: rows }),
      single: () => {
        if (patch) Object.assign(rows[0], patch);
        return { data: rows[0] };
      },
      maybeSingle: () => ({ data: rows[0] }),
    };
    return chain;
  },
});
async function submit(api, body, expect = 200) {
  const res = await api.POST(
    new Request("http://localhost/api/review", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
  const r = await res.json();
  assert.equal(res.status, expect, r.error);
  return r;
}
(async () => {
  await submit(studio, {
    action: "create",
    item: {
      kind: "design",
      project,
      name: "Brand",
      url: "https://example.org/art",
      limit: 0,
      fee: 300,
    },
  });
  const key = [...map.keys()][0],
    progress = () =>
      submit(studio, {
        key,
        action: "advance",
        version: map.get(key).updated_at,
      });
  let token = (
    await submit(studio, { action: "share", kind: "client", id: client })
  ).path.split("#")[1];
  const draft = await submit(review, { token });
  assert.equal(draft.designs.length, 0);
  assert.deepEqual(
    draft.invoices.map((i) => i.id),
    ["visible"],
  );
  await progress();
  await progress();
  const revise = {
    token,
    action: "revise",
    feedback: "Adjust",
    key,
    version: map.get(key).updated_at,
  };
  await submit(review, revise, 400);
  await submit(review, { ...revise, acceptFee: true });
  assert.equal(map.get(key).value.extra, 300);
  await progress();
  await progress();
  await submit(review, {
    token,
    action: "approve",
    key,
    version: map.get(key).updated_at,
  });
  await progress();
  assert.equal(map.get(key).value.stage, "Delivered");
  await submit(studio, { action: "revoke", kind: "client", id: client });
  await submit(review, { token }, 400);
  token = (
    await submit(studio, { action: "share", kind: "quote", id: quote })
  ).path.split("#")[1];
  await submit(review, { token, action: "accepted" });
  await submit(review, { token, action: "rejected" }, 400);
  console.log(
    "Passed portal isolation, revision consent, approval, delivery, revocation, quote acceptance and repeat-response checks",
  );
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
