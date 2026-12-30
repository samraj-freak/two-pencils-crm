import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-[var(--muted)]", className)}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  actions,
  badge,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--foreground)]">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="text-xs sm:text-sm text-[var(--muted-foreground)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/60 py-12 px-6 text-center",
        className
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--muted)] text-[var(--muted-foreground)]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--foreground)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[var(--muted-foreground)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  href,
  accent,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  href?: string;
  accent?: boolean;
}) {
  const inner = (
    <div
      className={cn(
        "group rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 transition-all",
        href && "hover:border-[#FF5C35]/50 hover:shadow-sm cursor-pointer",
        accent && "border-[#FF5C35]/30 bg-[#FF5C35]/[0.03]"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-[var(--muted-foreground)] leading-snug">
          {label}
        </span>
        {Icon && (
          <Icon
            className={cn(
              "h-4 w-4 shrink-0",
              accent ? "text-[#FF5C35]" : "text-[var(--muted-foreground)] group-hover:text-[#FF5C35]"
            )}
          />
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-[var(--foreground)]">
        {value}
      </div>
      {subtext && (
        <p className="mt-1 text-[11px] text-[var(--muted-foreground)] truncate">{subtext}</p>
      )}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}
