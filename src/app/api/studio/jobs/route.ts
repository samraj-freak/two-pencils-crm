import {growth,notifyManagers} from "@/lib/growth";
import { NextRequest, NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { manager, database, failure, config, save } from "@/lib/studio-server";
import {
  sheets,
  calendar,
  billing,
  website,
  rankings,
  scoreLeads,
} from "@/lib/studio-jobs";
import { syncPage } from "@/lib/sync-page";
import { discover } from "@/lib/social-discovery";
export const maxDuration = 60;
const jobs = {
  growth,
  discovery: discover,
  sheets,
  calendar,
  billing,
  website,
  rankings,
  scoring: scoreLeads,
};
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
async function scheduled(token: string) {
  const { payload } = await jwtVerify(token, keys, {
    issuer,
    audience: "https://two-pencils-crm.vercel.app",
    algorithms: ["RS256"],
    maxTokenAge: "6m",
    clockTolerance: 10,
  });
  if (
    payload.repository_id !== "1518388584" ||
    payload.workflow_ref !==
      "samraj-freak/two-pencils-crm/.github/workflows/studio.yml@refs/heads/main" ||
    !["schedule", "workflow_dispatch","push"].includes(String(payload.event_name)) ||
    payload.ref !== "refs/heads/main"
  )
    throw Error("Invalid scheduler");
  const { data } = await database()
    .from("integrations")
    .select("organisation_id")
    .eq("provider", "gmail")
    .eq("account_email", "contact@twopencils.design")
    .single();
  if (!data) throw Error("Official account unavailable");
  return data.organisation_id as string;
}
export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("authorization");
    const org = token?.startsWith("Bearer ")
      ? await scheduled(token.slice(7))
      : await manager();
    const name = req.nextUrl.searchParams.get("job") || "";
    if (name === "discovery" && token?.startsWith("Bearer ") && process.env.SOCIAL_DISCOVERY === "false")
      return NextResponse.json({ skipped: true });
    if (!Object.hasOwn(jobs, name) && name !== "gmail")
      throw Error("Unknown job");
    if (name === "gmail") {
      const result = await syncPage(req, database(), org, null);
      if (result.ok) {
        const page = await result.clone().json();
        if (!page.nextPageToken)
          await save(org, "health.gmail", {
            lastSuccess: new Date().toISOString(),
            pending: 0,
          });
      }
      if (!result.ok) {
        await notifyManagers(org,"Sync failed · Gmail","Check Google access and retry.","/monitor");
        await database()
          .from("automation_runs")
          .insert({
            organisation_id: org,
            automation_name: "Gmail Reconciliation Sync",
            connected_system: "Gmail",
            status: "failed",
            error_message: "Check Google integration",
            completed_at: new Date().toISOString(),
          });
      }
      return result;
    }
    const db = database();
    const { data: run } = await db
      .from("automation_runs")
      .insert({
        organisation_id: org,
        automation_name: name,
        connected_system: "Studio",
        verification_level: "imported",
        status: "running",
      })
      .select("id")
      .single()
      .throwOnError();
    try {
      const { count, pending } = await jobs[name as keyof typeof jobs](org);
      const completed_at = new Date().toISOString();
      await db
        .from("automation_runs")
        .update({
          completed_at,
          status: "success",
          records_processed: count,
          records_succeeded: count,
          records_pending: pending,
        })
        .eq("id", run.id)
        .throwOnError();
      await save(org, "health." + name, {
        lastSuccess: completed_at,
        count,
        pending,
      });
      return NextResponse.json({ count, pending });
    } catch (e) {
      const message =
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Job failed. Check provider and data access.";
      await db
        .from("automation_runs")
        .update({
          completed_at: new Date().toISOString(),
          status: "failed",
          error_message: message,
        })
        .eq("id", run.id);
      const old = await config(org, "health." + name);
      await save(org, "health." + name, { ...old?.value, error: message });
      await notifyManagers(org,"Sync failed · "+name,"Review the latest run and retry from Site & sync health.","/monitor");
      throw Error(message);
    }
  } catch (err) {
    return failure(err);
  }
}
