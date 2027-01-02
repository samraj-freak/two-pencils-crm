"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Bell,
  LogOut,
  AlertTriangle,
  Settings,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { SIDEBAR_SECTIONS } from "@/lib/navigation";
import { canAccessPath } from "@/lib/access";
import { BUSINESS_INFO } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";
import { Button } from "@/components/ui/button";

export interface HealthState {
  supabaseConfigured: boolean;
  googleConfigured: boolean;
  webhooksConfigured: boolean;
  aiConfigured: boolean;
}

export function BrandLogo({ collapsed, logoUrl }: { collapsed?: boolean; logoUrl?: string | null }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="Two Pencils logo" className="h-7 w-7 rounded-lg object-contain shrink-0" />
      ) : (
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900 dark:bg-white">
          <svg viewBox="0 0 32 32" className="h-4.5 w-4.5" fill="none">
            <path d="M9 24L15 8L18 9L12 25L9 24Z" fill="#FF5C35" />
            <path d="M16 24L22 8L25 9L19 25L16 24Z" className="fill-white dark:fill-zinc-900" />
          </svg>
        </div>
      )}
      {!collapsed && (
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold tracking-tight leading-none">
            Two Pencils <span className="text-[#FF5C35]">OS</span>
          </div>
          <div className="truncate text-[10px] text-[var(--muted-foreground)] mt-0.5">
            Design Studio CRM
          </div>
        </div>
      )}
    </Link>
  );
}

export function AppShell({
  children,
  userEmail,
  userName,
  userRole,
  moduleAccess,
  health,
}: {
  children: React.ReactNode;
  userEmail?: string | null;
  userName?: string | null;
  userRole?: string | null;
  moduleAccess?: string[] | null;
  health: HealthState;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem("tp_sidebar_collapsed");
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem("tp_sidebar_collapsed", next ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
      toast.success("Signed out safely.");
      router.push("/login");
      router.refresh();
    } else {
      router.push("/login");
    }
  };

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-[var(--border)] px-3",
          collapsed && !isMobile ? "justify-center" : "justify-between"
        )}
      >
        <BrandLogo collapsed={collapsed && !isMobile} />
        {isMobile ? (
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
            <X className="h-4 w-4" />
          </Button>
        ) : (
          !collapsed && (
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={toggleCollapse} title="Collapse sidebar">
              <PanelLeftClose className="h-4 w-4 text-[var(--muted-foreground)]" />
            </Button>
          )
        )}
      </div>

      {collapsed && !isMobile && (
        <div className="flex justify-center py-2 border-b border-[var(--border)]">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={toggleCollapse} title="Expand sidebar">
            <PanelLeftOpen className="h-4 w-4 text-[var(--muted-foreground)]" />
          </Button>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {SIDEBAR_SECTIONS.map((section) => {
          const allowedItems = section.items.filter((item) =>
            canAccessPath(userRole, moduleAccess, item.href)
          );
          if (allowedItems.length === 0) return null;
          return (
          <div key={section.title}>
            {(!collapsed || isMobile) && (
              <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-[var(--muted-foreground)] uppercase">
                {section.title}
              </div>
            )}
            <ul className="space-y-0.5">
              {allowedItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                        collapsed && !isMobile && "justify-center px-0",
                        active
                          ? "bg-[#FF5C35]/10 text-[#d94320] dark:bg-[#FF5C35]/15 dark:text-[#ff8365]"
                          : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                      )}
                    >
                      <Icon className={cn("h-4 w-4 shrink-0", active && "text-[#FF5C35]")} />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-[var(--border)] p-2.5">
        {(!collapsed || isMobile) ? (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--muted)]/70 p-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium">{userName || "Workspace Guest"}</div>
              <div className="truncate text-[10px] text-[var(--muted-foreground)]">
                {userRole ? userRole.replaceAll("_", " ") : health.supabaseConfigured ? "Signed in" : "Supabase Disconnected"}
              </div>
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={handleSignOut} title="Sign out">
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <Button variant="ghost" size="icon" className="w-full h-8" onClick={handleSignOut} title="Sign out">
            <LogOut className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--surface)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col shrink-0 border-r border-[var(--border)] bg-[var(--surface-elevated)] sticky top-0 h-screen transition-[width] duration-200",
          collapsed ? "w-[60px]" : "w-[236px]"
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-[var(--surface-elevated)] border-r border-[var(--border)] h-full shadow-xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-elevated)]/95 px-4 backdrop-blur-xs">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Button variant="ghost" size="icon" className="lg:hidden h-8 w-8" onClick={() => setMobileOpen(true)}>
              <Menu className="h-4 w-4" />
            </Button>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-8 w-full max-w-md items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--muted-foreground)] hover:border-zinc-400 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Search leads, pages, actions...</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={BUSINESS_INFO.website}
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Site <ExternalLink className="h-3 w-3" />
            </a>
            <Link href="/notifications">
              <Button variant="ghost" size="icon" className="h-8 w-8" title="Notifications">
                <Bell className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/settings">
              <Button variant="ghost" size="icon" className="h-8 w-8" title="Settings">
                <Settings className="h-4 w-4" />
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              title="Toggle light/dark mode"
            >
              {mounted && theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            {userEmail && (
              <span className="hidden xl:inline-block ml-1 rounded-full bg-[var(--muted)] px-2.5 py-1 text-[11px] text-[var(--muted-foreground)]">
                {userEmail}
              </span>
            )}
          </div>
        </header>

        {!health.supabaseConfigured && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Database Disconnected:</strong> Supabase environment variables are not configured yet. Showing clean empty states — no fake data is displayed.
              </span>
            </div>
            <Link
              href="/setup"
              className="font-semibold underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-100"
            >
              Open Setup Guide →
            </Link>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {canAccessPath(userRole, moduleAccess, pathname) ? (
            children
          ) : (
            <div className="mx-auto max-w-md py-16 text-center space-y-3">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-red-500/10 text-red-500">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h1 className="text-lg font-semibold">Access Restricted</h1>
              <p className="text-xs text-[var(--muted-foreground)]">
                Your account does not have permission to view this section. Ask a Super Admin or Founder to grant access in Team Members &amp; Roles.
              </p>
            </div>
          )}
        </main>
      </div>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </div>
  );
}
