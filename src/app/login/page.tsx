"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Lock, AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BrandLogo } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/dashboard";
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [supabaseReady, setSupabaseReady] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.hash &&
      (window.location.hash.includes("type=invite") ||
        window.location.hash.includes("type=recovery") ||
        window.location.hash.includes("access_token="))
    ) {
      window.location.replace(`/set-password${window.location.search}${window.location.hash}`);
      return;
    }
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setSupabaseReady(Boolean(d.services?.supabase?.configured)))
      .catch(() => setSupabaseReady(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) {
      toast.error("Supabase is not configured. Check .env.local and /setup.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Welcome back to Two Pencils OS.");
      router.push(safeNext);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--surface)] p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex justify-center">
          <BrandLogo />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-[#FF5C35]" /> Sign in to Two Pencils OS
            </CardTitle>
            <CardDescription>
              Invite-only workspace for Two Pencils Design Studio founders and team members.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {supabaseReady === false && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" /> Supabase not connected yet
                </div>
                <p>
                  No hardcoded admin accounts or mock passwords exist. Configure Supabase credentials in <code>.env.local</code> and run the SQL migrations first.
                </p>
                <div className="flex items-center gap-3 pt-1">
                  <Link href="/setup" className="font-semibold underline">
                    Setup Guide
                  </Link>
                  <Link href="/dashboard" className="inline-flex items-center gap-1 font-medium underline">
                    Inspect App UI (Disconnected) <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="email">Work Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="name@twopencils.design"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <Link href="/reset-password" className="text-[11px] text-[#FF5C35] hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading || supabaseReady === false}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-[11px] text-[var(--muted-foreground)]">
          Protected by Supabase Authentication &amp; Row Level Security · Asia/Kolkata · INR
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen flex items-center justify-center text-xs text-[var(--muted-foreground)]">Loading...</div>}>
      <LoginContent />
    </React.Suspense>
  );
}
