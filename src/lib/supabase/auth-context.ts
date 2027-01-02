import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "./server";
import { isSupabaseConfigured } from "./env";
import type { RoleKey } from "@/lib/types";
import { DEFAULT_SCORE_WEIGHTS, type ScoringRules } from "@/lib/domain";
import { isFullAccessRole } from "@/lib/access";

export interface AuthContext {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  organisationId: string;
  roleKey: RoleKey;
  fullName: string;
  moduleAccess: string[] | null;
}

export async function requireAuth(allowedRoles?: RoleKey[], moduleKey?: string): Promise<
  | { ok: true; ctx: AuthContext }
  | { ok: false; response: NextResponse }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.",
          code: "SUPABASE_NOT_CONFIGURED",
        },
        { status: 503 }
      ),
    };
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Database client unavailable." }, { status: 503 }),
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }

  const { data: profile, error: profError } = await supabase
    .from("profiles")
    .select("id, organisation_id, email, full_name, is_active, module_access, roles(key)")
    .eq("id", user.id)
    .single();

  if (profError || !profile || !profile.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "User profile is missing or deactivated. Ask an administrator to complete onboarding.",
          code: "PROFILE_MISSING",
        },
        { status: 403 }
      ),
    };
  }

  const rolesRel = profile.roles as { key?: RoleKey } | { key?: RoleKey }[] | null;
  const roleKey = (Array.isArray(rolesRel) ? rolesRel[0]?.key : rolesRel?.key) ?? "designer";
  const moduleAccess = Array.isArray(profile.module_access)
    ? (profile.module_access as string[])
    : null;

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(roleKey)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Access denied for role "${roleKey}".`, code: "FORBIDDEN" },
        { status: 403 }
      ),
    };
  }

  if (moduleKey && !isFullAccessRole(roleKey) && moduleAccess && !moduleAccess.includes(moduleKey)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Access denied for module "${moduleKey}".`, code: "FORBIDDEN" },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    ctx: {
      supabase,
      userId: user.id,
      email: profile.email,
      organisationId: profile.organisation_id,
      roleKey,
      fullName: profile.full_name,
      moduleAccess,
    },
  };
}

export async function logAuditEvent(
  ctx: AuthContext,
  action: string,
  entityType: string,
  entityId?: string | null,
  changes?: Record<string, unknown>
) {
  try {
    const { error } = await ctx.supabase.from("audit_logs").insert({
      organisation_id: ctx.organisationId,
      actor_id: ctx.userId,
      actor_email: ctx.email,
      action,
      entity_type: entityType,
      entity_id: entityId ?? null,
      changes: changes ?? {},
    });
    if (error) {
      console.error("[audit_logs] insert failed:", error.message);
    }
  } catch (err) {
    console.error("[audit_logs] unexpected error:", err);
  }
}

export async function getOrgScoringRules(
  supabase: SupabaseClient,
  organisationId: string
): Promise<ScoringRules> {
  const { data } = await supabase
    .from("settings")
    .select("value")
    .eq("organisation_id", organisationId)
    .eq("key", "lead_scoring_rules")
    .maybeSingle();

  if (!data?.value || typeof data.value !== "object") {
    return DEFAULT_SCORE_WEIGHTS;
  }
  return { ...DEFAULT_SCORE_WEIGHTS, ...(data.value as Partial<ScoringRules>) };
}
