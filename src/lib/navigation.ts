import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Sparkles,
  Bell,
  Users,
  Search,
  Kanban,
  Mail,
  MessageCircle,
  Handshake,
  CalendarClock,
  CalendarDays,
  Building2,
  FolderKanban,
  CheckSquare,
  Package,
  FileSpreadsheet,
  FileText,
  Receipt,
  BadgeIndianRupee,
  FileSignature,
  Files,
  Cpu,
  MailCheck,
  Plug,
  History,
  Globe,
  Gauge,
  TrendingUp,
  BarChart3,
  Wallet,
  CreditCard,
  Clock,
  PieChart,
  UserCog,
  Settings,
  DatabaseBackup,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  keywords?: string[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const SIDEBAR_SECTIONS: NavSection[] = [
  {
    title: "MAIN",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, keywords: ["home", "overview", "kpi"] },
      { label: "My Day", href: "/my-day", icon: CheckSquare, keywords: ["agenda", "today", "tasks", "follow-ups"] },
      { label: "Sales workspace", href: "/sales", icon: Handshake, keywords: ["timeline","duplicates","calls","WhatsApp"] },
      { label: "Studio operations", href: "/studio", icon: FolderKanban, keywords: ["portal","approvals","retainer","freelancers","renewals"] },
      { label: "Growth desk", href: "/growth", icon: Sparkles, keywords: ["inbox","content","revenue","restrictions","sequences"] },
      { label: "Site & sync health", href: "/monitor", icon: Globe, keywords: ["ranking","SEO","blog","automation"] },
      { label: "Jarvis AI", href: "/jarvis", icon: Sparkles, keywords: ["assistant", "ai", "chat", "briefing"] },
      { label: "Notifications", href: "/notifications", icon: Bell, keywords: ["alerts", "updates"] },
    ],
  },
  {
    title: "SALES",
    items: [
      { label: "All Leads", href: "/leads", icon: Users, keywords: ["crm", "prospects", "import", "excel"] },
      { label: "Lead Finder", href: "/lead-finder", icon: Search, keywords: ["research", "prospecting", "chennai", "coimbatore"] },
      { label: "Sales Pipeline", href: "/pipeline", icon: Kanban, keywords: ["kanban", "deals", "stages"] },
      { label: "Cold Emails", href: "/cold-emails", icon: Mail, keywords: ["outreach", "gmail", "campaigns"] },
      { label: "Cold DMs (Insta / WA)", href: "/cold-dms", icon: MessageCircle, keywords: ["instagram", "whatsapp", "dm", "outreach"] },
      { label: "White Label", href: "/white-label", icon: Handshake, keywords: ["agencies", "partners"] },
      { label: "Follow-ups", href: "/follow-ups", icon: CalendarClock, keywords: ["reminders", "whatsapp", "overdue"] },
      { label: "Meetings", href: "/meetings", icon: CalendarDays, keywords: ["calendar", "calls", "schedule"] },
    ],
  },
  {
    title: "BUSINESS",
    items: [
      { label: "Clients", href: "/clients", icon: Building2, keywords: ["accounts", "onboarding"] },
      { label: "Projects", href: "/projects", icon: FolderKanban, keywords: ["delivery", "kanban", "timeline"] },
      { label: "Tasks", href: "/tasks", icon: CheckSquare, keywords: ["todo", "subtasks"] },
      { label: "Service Catalogue", href: "/services", icon: Package, keywords: ["pricing", "packages", "inr"] },
    ],
  },
  {
    title: "DOCUMENTS",
    items: [
      { label: "Quotations", href: "/quotations", icon: FileSpreadsheet, keywords: ["quote", "estimate", "pdf"] },
      { label: "Proposals", href: "/proposals", icon: FileText, keywords: ["pitch", "scope"] },
      { label: "Invoices", href: "/invoices", icon: Receipt, keywords: ["billing", "gst", "upi"] },
      { label: "Payment Receipts", href: "/receipts", icon: BadgeIndianRupee, keywords: ["payments", "receipt"] },
      { label: "Letterhead", href: "/letterhead", icon: FileSignature, keywords: ["offer", "certificate", "docx", "pdf"] },
      { label: "Document Library", href: "/documents", icon: Files, keywords: ["files", "attachments", "storage"] },
    ],
  },
  {
    title: "AUTOMATION",
    items: [
      { label: "Automation Centre", href: "/automation", icon: Cpu, keywords: ["jarvis", "n8n", "chatgpt", "sync", "webhooks"] },
      { label: "Email Templates", href: "/email-templates", icon: MailCheck, keywords: ["copy", "placeholders"] },
      { label: "Integration Settings", href: "/integrations", icon: Plug, keywords: ["gmail", "sheets", "calendar", "oauth"] },
      { label: "Activity Logs", href: "/activity-logs", icon: History, keywords: ["audit", "security"] },
    ],
  },
  {
    title: "INTELLIGENCE",
    items: [
      { label: "Website Audit", href: "/website-audit", icon: Globe, keywords: ["seo", "performance", "check"] },
      { label: "Lead Scoring", href: "/lead-scoring", icon: Gauge, keywords: ["rubric", "weights", "hot"] },
      { label: "Market Intelligence", href: "/market-intelligence", icon: TrendingUp, keywords: ["locations", "industries", "competition"] },
      { label: "Analytics and Reports", href: "/analytics", icon: BarChart3, keywords: ["reports", "funnel", "conversion", "export"] },
    ],
  },
  {
    title: "FINANCE",
    items: [
      { label: "Revenue", href: "/finance/revenue", icon: Wallet, keywords: ["income", "collected", "mrr"] },
      { label: "Expenses", href: "/finance/expenses", icon: CreditCard, keywords: ["costs", "freelancer", "software"] },
      { label: "Pending Payments", href: "/finance/pending", icon: Clock, keywords: ["unpaid", "overdue", "receivables"] },
      { label: "Profit Overview", href: "/finance/profit", icon: PieChart, keywords: ["gross", "net", "margin"] },
    ],
  },
  {
    title: "ADMINISTRATION",
    items: [
      { label: "Team Members", href: "/team", icon: UserCog, keywords: ["roles", "invites", "users"] },
      { label: "Settings", href: "/settings", icon: Settings, keywords: ["branding", "logo", "gst", "bank", "upi"] },
      { label: "Backup and Export", href: "/backup", icon: DatabaseBackup, keywords: ["json", "csv", "restore"] },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = SIDEBAR_SECTIONS.flatMap((s) => s.items);
