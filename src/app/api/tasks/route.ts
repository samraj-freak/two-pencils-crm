import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/supabase/auth-context";
import { pickAllowed, readJson } from "@/lib/security";

const TASK_UPDATE_FIELDS = [
  "project_id",
  "parent_task_id",
  "title",
  "description",
  "priority",
  "status",
  "assigned_to",
  "due_date",
  "completed_at",
] as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;

  const [tasksRes, membersRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*, projects(id, name)")
      .eq("organisation_id", organisationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("organisation_id", organisationId)
      .eq("is_active", true)
      .order("full_name"),
  ]);

  if (tasksRes.error) return NextResponse.json({ error: tasksRes.error.message }, { status: 500 });
  const members = membersRes.data ?? [];
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const tasks = (tasksRes.data ?? []).map((t) => ({
    ...t,
    assignee: t.assigned_to ? memberMap.get(t.assigned_to) ?? null : null,
  }));
  return NextResponse.json({ tasks, members });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId, userId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const body = parsed.data;
  if (!body.title) return NextResponse.json({ error: "Task title is required." }, { status: 400 });

  const { data, error } = await supabase
    .from("tasks")
    .insert({
      organisation_id: organisationId,
      project_id: body.project_id || null,
      parent_task_id: body.parent_task_id || null,
      title: body.title,
      description: body.description || null,
      priority: body.priority || "medium",
      status: body.status || "todo",
      assigned_to: body.assigned_to || userId,
      due_date: body.due_date || null,
      created_by: userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ task: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { supabase, organisationId } = auth.ctx;
  const parsed = await readJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const id = parsed.data.id as string | undefined;
  if (!id) return NextResponse.json({ error: "Task ID required." }, { status: 400 });
  const patch = pickAllowed(parsed.data, TASK_UPDATE_FIELDS);
  if (patch.status === "done") patch.completed_at = new Date().toISOString();
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields provided." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("tasks")
    .update(patch)
    .eq("id", id)
    .eq("organisation_id", organisationId)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ task: data });
}
