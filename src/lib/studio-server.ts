import { createAdminSupabase } from "./supabase/admin";
import { requireAuth } from "./supabase/auth-context";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export function database() {
  const db = createAdminSupabase();
  if (!db) throw Error("Configure Supabase server access");
  return db;
}
export async function manager() {
  const auth = await requireAuth(["super_admin", "founder", "manager"]);
  if (!auth.ok) throw new Error("Manager access required");
  return auth.ctx.organisationId;
}
export function failure(err: unknown) {
  const message =
    err instanceof Error && err.name === "Error"
      ? err.message
      : "Could not save or load the requested record.";
  return NextResponse.json(
    { error: message },
    { status: message === "Manager access required" ? 403 : 400 },
  );
}
export function records(org: string, table: string, fields = "*") {
  return database().from(table).select(fields).eq("organisation_id", org);
}
export async function one(org: string, table: string, id: string) {
  const { data } = await database()
    .from(table)
    .select("*")
    .eq("organisation_id", org)
    .eq("id", id)
    .single();
  if (!data || data.deleted_at) throw Error("Record unavailable");
  return data;
}
export async function config(org: string, key: string) {
  const { data } = await database()
    .from("settings")
    .select("*")
    .eq("organisation_id", org)
    .eq("key", "studio." + key)
    .maybeSingle()
    .throwOnError();
  return data;
}
export async function save(
  org: string,
  key: string,
  value: unknown,
  version?: string,
) {
  const q = database().from("settings");
  const row = { organisation_id: org, key: "studio." + key, value };
  const result = version
    ? await q
        .update({ value, updated_at: new Date().toISOString() })
        .eq("organisation_id", org)
        .eq("key", row.key)
        .eq("updated_at", version)
        .select("id")
        .single()
    : await q.upsert(row, { onConflict: "organisation_id,key" });
  if (result.error)
    throw Error("Could not save. Refresh to check for a newer change.");
}
export function sign(org: string, key: string, nonce: string) {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw Error("Missing server key");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["studio-v1", org, key, nonce]))
    .digest("base64url");
}
export function matches(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
