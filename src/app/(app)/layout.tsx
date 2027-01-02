import * as React from "react";
import { AppShell } from "@/components/shell/app-shell";
import {
  isSupabaseConfigured,
  isGoogleOAuthConfigured,
  isWebhookConfigured,
  isAIProviderConfigured,
} from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const health = {
    supabaseConfigured: isSupabaseConfigured(),
    googleConfigured: isGoogleOAuthConfigured(),
    webhooksConfigured: isWebhookConfigured(),
    aiConfigured: isAIProviderConfigured(),
  };

  let userEmail: string | null = null;
  let userName: string | null = null;
  let userRole: string | null = null;
  let moduleAccess: string[] | null = null;

  if (health.supabaseConfigured) {
    const supabase = await createServerSupabase();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        userEmail = user.email ?? null;
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, module_access, roles(key)")
          .eq("id", user.id)
          .single();
        if (profile) {
          userName = profile.full_name;
          moduleAccess = Array.isArray(profile.module_access)
            ? (profile.module_access as string[])
            : null;
          const r = profile.roles as { key?: string } | { key?: string }[] | null;
          userRole = (Array.isArray(r) ? r[0]?.key : r?.key) ?? null;
        }
      }
    }
  }

  return (
    <AppShell
      health={health}
      userEmail={userEmail}
      userName={userName}
      userRole={userRole}
      moduleAccess={moduleAccess}
    >
      {children}
    </AppShell>
  );
}
