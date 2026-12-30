"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search, Plus, ArrowRight } from "lucide-react";
import { ALL_NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
      if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [open, onOpenChange]);

  const navigate = (href: string) => {
    onOpenChange(false);
    setQuery("");
    router.push(href);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-[12vh] px-4 backdrop-blur-[1px]"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Command Palette" className="flex flex-col">
          <div className="flex items-center border-b border-[var(--border)] px-3.5">
            <Search className="mr-2.5 h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Jump to any module, lead action, or report..."
              className="flex h-12 w-full bg-transparent text-sm outline-none placeholder:text-[var(--muted-foreground)]"
            />
            <kbd className="hidden sm:inline-flex items-center rounded border border-[var(--border)] bg-[var(--muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--muted-foreground)]">
              ESC
            </kbd>
          </div>
          <Command.List className="max-h-[360px] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-xs text-[var(--muted-foreground)]">
              No matching pages or actions found.
            </Command.Empty>
            <Command.Group
              heading="Quick Actions"
              className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]"
            >
              {[
                { label: "Add New Lead", href: "/leads?new=1" },
                { label: "Import Excel / CSV Leads", href: "/leads?import=1" },
                { label: "Create New Quotation", href: "/quotations?new=1" },
                { label: "Create New Invoice", href: "/invoices?new=1" },
                { label: "Run Website Audit", href: "/website-audit" },
                { label: "Ask Jarvis AI", href: "/jarvis" },
                { label: "Check System & Supabase Setup", href: "/setup" },
              ].map((action) => (
                <Command.Item
                  key={action.href}
                  value={action.label}
                  onSelect={() => navigate(action.href)}
                  className={cn(
                    "mt-0.5 flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--foreground)] aria-selected:bg-[#FF5C35]/10 aria-selected:text-[#d94320] dark:aria-selected:text-[#ff8365]"
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Plus className="h-3.5 w-3.5 text-[#FF5C35]" />
                    {action.label}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-50" />
                </Command.Item>
              ))}
            </Command.Group>
            <Command.Group
              heading="Navigation"
              className="mt-2 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]"
            >
              {ALL_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.href}
                    value={`${item.label} ${(item.keywords ?? []).join(" ")}`}
                    onSelect={() => navigate(item.href)}
                    className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[var(--foreground)] aria-selected:bg-[var(--muted)]"
                  >
                    <Icon className="h-4 w-4 text-[var(--muted-foreground)]" />
                    <span>{item.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
