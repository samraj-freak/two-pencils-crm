export interface ModuleDefinition {
  key: string;
  label: string;
  description: string;
  prefixes: string[];
}

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    key: "dashboard",
    label: "Dashboard & Jarvis AI",
    description: "Main command dashboard, My Day, Jarvis AI, notifications",
    prefixes: ["/dashboard", "/my-day", "/jarvis", "/notifications"],
  },
  {
    key: "leads",
    label: "All Leads & Lead Finder",
    description: "Lead management, Excel import, Lead Finder, Sales workspace",
    prefixes: ["/leads", "/lead-finder", "/sales"],
  },
  {
    key: "pipeline",
    label: "Sales Pipeline",
    description: "Drag-and-drop Kanban deal pipeline",
    prefixes: ["/pipeline"],
  },
  {
    key: "cold_emails",
    label: "Cold Emails & White Label",
    description: "Cold email tracking, white-label outreach, templates",
    prefixes: ["/cold-emails", "/white-label", "/email-templates"],
  },
  {
    key: "cold_dms",
    label: "Cold DMs (Insta / WA)",
    description: "Instagram & WhatsApp cold DM outreach",
    prefixes: ["/cold-dms"],
  },
  {
    key: "follow_ups",
    label: "Follow-ups & Meetings",
    description: "Follow-up reminders and meeting schedule",
    prefixes: ["/follow-ups", "/meetings"],
  },
  {
    key: "clients",
    label: "Clients",
    description: "Client profiles, lifetime revenue, renewals",
    prefixes: ["/clients"],
  },
  {
    key: "projects",
    label: "Projects & Studio",
    description: "Project boards, studio operations, deliverables",
    prefixes: ["/projects", "/studio"],
  },
  {
    key: "tasks",
    label: "Tasks",
    description: "Internal team tasks and assignments",
    prefixes: ["/tasks"],
  },
  {
    key: "services",
    label: "Service Catalogue",
    description: "Services and pricing catalogue",
    prefixes: ["/services"],
  },
  {
    key: "documents",
    label: "Documents (Quotes, Invoices, Letterhead)",
    description: "Quotations, proposals, invoices, receipts, letterhead, library",
    prefixes: ["/quotations", "/proposals", "/invoices", "/receipts", "/letterhead", "/documents"],
  },
  {
    key: "automation",
    label: "Automation & Integrations",
    description: "Automation Centre, Integration Settings, Activity Logs",
    prefixes: ["/automation", "/integrations", "/activity-logs"],
  },
  {
    key: "intelligence",
    label: "Intelligence & Analytics",
    description: "Website audit, lead scoring, market intelligence, analytics, monitor",
    prefixes: ["/website-audit", "/lead-scoring", "/market-intelligence", "/analytics", "/monitor", "/growth"],
  },
  {
    key: "finance",
    label: "Finance",
    description: "Revenue, expenses, pending payments, profit overview",
    prefixes: ["/finance"],
  },
  {
    key: "admin",
    label: "Administration",
    description: "Team Members, Settings, Backup & Export",
    prefixes: ["/team", "/settings", "/backup"],
  },
];

export const ALL_MODULE_KEYS = MODULE_DEFINITIONS.map((m) => m.key);

export function isFullAccessRole(roleKey?: string | null): boolean {
  return roleKey === "super_admin" || roleKey === "founder";
}

export function getModuleForPath(pathname: string): string | null {
  for (const mod of MODULE_DEFINITIONS) {
    if (mod.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      return mod.key;
    }
  }
  return null;
}

export function canAccessPath(
  roleKey: string | null | undefined,
  moduleAccess: string[] | null | undefined,
  pathname: string
): boolean {
  if (isFullAccessRole(roleKey)) return true;
  if (!moduleAccess) return true;
  const modKey = getModuleForPath(pathname);
  if (!modKey) return true;
  return moduleAccess.includes(modKey);
}
