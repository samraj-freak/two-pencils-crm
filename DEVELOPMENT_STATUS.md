# Two Pencils OS — Development Status

Last Updated: 2026-12-30

## Honest Environment & Credential Status

| Dependency / Integration | Status | Notes |
| --- | --- | --- |
| Next.js 15 + React 19 + TypeScript + Tailwind v4 | Complete | Installed, typechecked, built |
| Supabase Runtime Credentials (`.env.local`) | Connected | Live project `pdqjkfskrdplmknsdcez` (PostgreSQL 17, `eu-central-1`) |
| Supabase SQL Schema (44 tables, RLS, 4 Storage Buckets, Seeds, Hardening) | Applied & Verified | Migrations `0001`–`0004` executed via Supabase MCP |
| Gmail / Calendar / Sheets OAuth Credentials | Disconnected (Optional) | OAuth routes + AES-256-GCM token encryption + sync endpoint implemented |
| n8n Webhook Secret (`WEBHOOK_SECRET`) | Disconnected (Optional) | All 7 authenticated webhook endpoints implemented with idempotency |
| Paid AI Provider (`AI_API_KEY`) | Disconnected (Optional) | Jarvis works free in rule-based CRM reporting mode |
| Google PageSpeed Insights Key | Disconnected (Optional) | Audit honestly discloses unavailable Lighthouse field checks |

No fake leads, fake revenue, fake email sends, fake admin passwords, or fake integration success states are included anywhere in this codebase.

---

## Phase Checklist

### Phase 1 — Foundation, Auth, Dashboard, Leads, Pipeline, Follow-ups
- [x] Project scaffolding (`package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, PWA manifest & icon)
- [x] Complete Supabase PostgreSQL migrations (`0001_core_schema.sql`, `0002_rls_and_storage.sql`, `0003_seed_defaults.sql`)
- [x] App shell with collapsible sidebar (all 8 sections, 35 routes), light/dark mode, Ctrl+K command palette, responsive mobile drawer
- [x] Auth pages (`/login`, `/reset-password`), middleware session refresh, live `/api/health` & `/setup` diagnostics
- [x] Main Dashboard (`/dashboard`) — 16 clickable KPI cards, 9 Recharts charts, date filters (Today, Yesterday, 7d, 30d, This month, Last month, Custom), Today's Priorities widget
- [x] Lead Management (`/leads`) — full CRUD, advanced filters, search, sorting, bulk actions, archive/restore, duplicate detection (normalised email/phone/domain), merge API, CSV/Excel export, **Excel/CSV Import wizard (`Two_Pencils_Day1.xlsx`) with column mapping & duplicate preview**
- [x] Sales Pipeline (`/pipeline`) — 11-stage `@dnd-kit` drag-and-drop Kanban with stage values, Won conversion (auto-client + onboarding checklist + optional project), Lost dialog (reason + competitor + reconnect date)
- [x] Follow-ups (`/follow-ups`) — Today / Overdue / Upcoming / Snoozed / Completed views + WhatsApp click-to-chat
- [x] Meetings (`/meetings`) — scheduling & tracking

### Phase 2 — Service Catalogue, Quotations, Letterhead, Invoices, Receipts
- [x] Service & Pricing Catalogue (`/services`) — internal-only editable INR defaults seeded via SQL
- [x] Quotation Generator (`/quotations`) — atomic numbering (`TP-QTN-YYYY-XXXX`), 3 A4 PDF templates (`Minimal Corporate`, `Premium Creative`, `Modern Agency`), Indian numbering in words, optional GST, optional UPI QR, convert to invoice / project
- [x] Proposals (`/proposals`) & Document Library (`/documents`)
- [x] Branded Letterhead Generator (`/letterhead`) — 9 prebuilt templates, live A4 preview, PDF & DOCX export, Print support
- [x] Invoices (`/invoices`) — advance/final/standard/recurring invoices, partial payments, balance due, overdue status
- [x] Payment Receipts (`/receipts`) — downloadable A4 receipt PDFs

### Phase 3 — Cold Emails, White Label, Automation Centre, Webhooks, Integrations
- [x] Cold Emails (`/cold-emails`) — tracking-only safety mode locked ON (no duplicate sends with ChatGPT automation), daily limits (20 direct + 5 white-label, 5-min spacing), suppression list, Gmail reconciliation trigger
- [x] White Label (`/white-label`) — dedicated agency partner outreach view
- [x] Email Templates (`/email-templates`) — all 16 editable templates seeded with dynamic placeholder preview & exact Two Pencils signature
- [x] Jarvis Automation Centre (`/automation`) — dedicated **ChatGPT Outreach Sync** view disclosing public API limitation, reconciliation breakdown, automation runs log, webhook logs
- [x] All 7 authenticated webhook endpoints:
  - `POST /api/webhooks/leads`
  - `POST /api/webhooks/email-sent`
  - `POST /api/webhooks/email-replied`
  - `POST /api/webhooks/email-bounced`
  - `POST /api/webhooks/meeting`
  - `POST /api/webhooks/follow-up`
  - `POST /api/webhooks/automation-status`
- [x] Google OAuth2 REST routes (`/api/integrations/google/auth`, `/callback`, `/sync`) + Integration Settings (`/integrations`) + Activity Logs (`/activity-logs`)

### Phase 4 — Clients, Projects, Finance, Analytics
- [x] Clients (`/clients`) — profiles, LTV revenue, project counts, renewal dates
- [x] Projects (`/projects`) — Kanban/List/Timeline views, service onboarding checklists (Branding, Website, SEO, Social Media, Digital Marketing, AI Automation)
- [x] Tasks (`/tasks`) — task CRUD & completion toggle
- [x] Finance: Revenue (`/finance/revenue`), Expenses (`/finance/expenses`), Pending Payments (`/finance/pending`), Profit Overview (`/finance/profit`) — collected, invoiced, and projected pipeline strictly separated
- [x] Analytics & Reports (`/analytics`) — explicit formulas, sample sizes, zero-denominator handling, PDF export

### Phase 5 — Jarvis AI, Website Audit, Lead Scoring, Market Intelligence, Admin
- [x] Jarvis AI Assistant (`/jarvis`) — permission-aware free rule-based CRM reporting mode
- [x] Website Audit Generator (`/website-audit`) — SSRF-protected live public HTML/SEO audit, honest unavailable checks, branded PDF report export
- [x] Intelligent Lead Scoring (`/lead-scoring`) — editable 100-point rubric with transparent per-lead reasons
- [x] Lead Finder (`/lead-finder`) & Market Intelligence (`/market-intelligence`) — Chennai/Coimbatore primary, Tiruppur/Karur test, add unlimited locations, insufficient-data warnings
- [x] Notifications (`/notifications`), Team Members (`/team`), Settings (`/settings` incl. branding, GST toggle, bank/UPI, kill switch), Backup & Export (`/backup`)

### Verification Completed / Remaining Work
- [x] Apply SQL migrations (`0001`–`0004`) to live Supabase project `pdqjkfskrdplmknsdcez`
- [x] Link Nithya Siluvairaj (`super_admin`) & Samraj (`founder`) into `public.profiles`
- [ ] Sign in locally at `http://localhost:3000/login` & verify end-to-end authenticated CRUD with real data
- [ ] Connect Google OAuth & verify live Gmail sync against `contact@twopencils.design`
- [ ] Optional: add `SUPABASE_SERVICE_ROLE_KEY` & `WEBHOOK_SECRET` to `.env.local` for n8n/external webhooks
