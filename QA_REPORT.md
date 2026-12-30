# Two Pencils OS — Comprehensive Functional QA Audit Report

**Audit Date:** 2026-12-30  
**Target:** `n:\Two Pencils Leads CRM` (Next.js 15.5.31, React 19, TypeScript 5.8, Tailwind v4, Supabase PostgreSQL 17 `pdqjkfskrdplmknsdcez`)  
**Mode:** Initial audit only — **no application files, database records, or configurations were modified.**  
**Safety Compliance:** No real emails or WhatsApp messages were sent. No genuine client records (`TP-QTN-2026-0001`, founder profiles) were modified or deleted. No live automations were triggered.

---

## 1. Executive Summary

| Check | Result | Notes |
| --- | --- | --- |
| Unit tests (`npm test`) | **PASS** (11/11) | Domain helpers & basic SSRF only; 0 integration/E2E tests |
| TypeScript (`npm run typecheck`) | **PASS** (0 errors) | Strict mode clean |
| ESLint (`npm run lint`) | **PASS** (0 errors, 0 warnings) | Clean |
| Production build (`npm run build`) | **PASS** | 75 routes & API endpoints built cleanly |
| Unauthenticated page redirects (40 routes) | **PASS** (39/40; 1 missing `/q/[token]`) | 35 protected routes → `307 /login`; `/login`, `/reset-password`, `/setup` → `200`; `/q/nonexistent-token` → `404` |
| API & webhook auth boundaries (40 endpoints) | **PASS** | All 33 protected GET/POST routes → `401`; all 7 webhooks → `401` without secret |
| Live DB schema & RLS read-only audit | **PARTIAL / FAIL** | All 44 tables have RLS enabled & 4 private buckets exist, **but critical RLS bugs confirmed** (`audit_logs` has 0 INSERT policy → 0 rows; `profiles` self-update privilege escalation; `role_permissions` has 0 rows) |
| Interactive browser UI automation | **NOT TESTED (BLOCKED)** | Chrome DevTools MCP failed: `DevToolsActivePort` not found at `C:\Users\samra\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` (remote debugging not enabled). |
| Authenticated end-to-end UI flows | **NOT TESTED** | Blocked on Chrome remote debugging + interactive sign-in (no credentials stored/guessed) |
| Real Gmail / Calendar / Sheets / n8n / AI | **NOT TESTED** | Disconnected (credentials intentionally absent in `.env.local`) |

**Key Totals:**
- **Confirmed Broken Features (Bugs):** 20 (7 Critical/High, 13 Medium/Low)
- **Confirmed Security Findings:** 10 (3 Critical, 5 High, 2 Medium/Low)
- **Missing Features (Spec vs Implementation):** 22 distinct gaps (strictly separated from bugs below)

---

## 2. Complete Functional Test Matrix

Status legend: **`PASS`** = verified working with evidence · **`FAIL`** = verified broken · **`PARTIAL`** = implemented incompletely or has confirmed defects · **`NOT TESTED`** = could not be executed live in this environment (never falsely marked PASS).

| # | Module / Workflow | Status | Evidence / Notes |
| --- | --- | --- | --- |
| 1 | Static checks (`typecheck`, `lint`, `build`) | **PASS** | `tsc --noEmit` (0), `eslint src` (0), `next build` exit 0 (75 routes) |
| 2 | Unit tests (`tests/domain.test.ts`) | **PASS** | 11/11 passed (378–401ms). Warning: missing `"type": "module"` in `package.json` |
| 3 | Unauthenticated route protection (35 app routes) | **PASS** | Every protected route returned HTTP `307` redirecting to `/login` |
| 4 | Public routes (`/login`, `/reset-password`, `/setup`) | **PASS** | All returned HTTP `200`; `/api/health` returned `200` with live Supabase status |
| 5 | Security response headers (`/login`) | **PASS** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` |
| 6 | API unauthenticated auth boundaries (33 routes) | **PASS** | All tested GET & POST protected routes returned HTTP `401` |
| 7 | Webhook unauthenticated auth boundaries (7 routes) | **PASS** | All 7 `/api/webhooks/*` returned HTTP `401` without secret |
| 8 | Global navigation & sidebar links (35 routes) | **PARTIAL** | All 35 routes exist and build; **query-param deep links are silently ignored** (Bug #4) |
| 9 | Command Palette (`Ctrl+K`) quick actions | **FAIL** | Links `/leads?new=1`, `/leads?import=1`, `/quotations?new=1`, `/invoices?new=1` are ignored by target pages (Bug #4) |
| 10 | Login `?next=` redirect | **FAIL** | `middleware.ts:61` sets `?next=`, `login/page.tsx:41` always redirects to `/dashboard` |
| 11 | Interactive browser rendering / console errors / mobile responsive (390×844) | **NOT TESTED** | Blocked — Chrome DevTools remote debugging unavailable |
| 12 | Dashboard KPIs & date filtering | **PARTIAL** | Charts/priorities/KPIs implemented; **several charts & conversion rate ignore date range**, outbound counts include drafts/bounces/failed, `unpaidInvoices` includes drafts (Bug #9) |
| 13 | Leads CRUD, filters, search, bulk actions | **PARTIAL** | Create/List/Bulk/Archive exist; **no Edit UI, no single Archive button, no Lead Contacts UI, no Saved Filters UI, no full detail timeline view**, bulk won/lost skips side-effects (Bug #11) |
| 14 | Excel / CSV Import (`Two_Pencils_Day1.xlsx`) & Duplicate Detection | **PARTIAL** | Unit tests pass for normalisation/dupes; import wizard exists with column mapping & preview. Live authenticated import **NOT TESTED**. Note: `leads/import/route.ts` ignores custom scoring weights & `invalid` error details |
| 15 | Lead Merge (`POST /api/leads/merge`) | **FAIL** | API leaves stale normalised fields, skips recalculating score, misses 6 related tables, ignores DB errors; **no UI button exists** (Bug #10) |
| 16 | Sales Pipeline (11-stage Kanban, Won/Lost) | **PARTIAL** | Code verified (`@dnd-kit`, Won/Lost dialogs). Won conversion lacks idempotency & error checks (Bug #18). Interactive drag-and-drop **NOT TESTED** |
| 17 | Follow-ups (views, auto-stop, WhatsApp click-to-chat) | **FAIL** | `?view=overdue` ignored (Bug #4); **server local time used instead of IST** (Bug #8); `.limit(300)` applied before view filter (Bug #15) |
| 18 | Meetings CRUD & Google Calendar sync | **PARTIAL** | Unconditionally overwrites `lead.status = "meeting_scheduled"` (regresses Won/Lost/Negotiation — Bug #11); `createGoogleCalendarEvent()` is unused dead code |
| 19 | Clients CRUD & profile | **PARTIAL** | Create + List exist; **no Edit, Archive/Delete, Detail profile, or onboarding checklist toggle UI** |
| 20 | Projects & Tasks (Kanban/List/Timeline) | **PARTIAL** | Timeline tab renders identical List table; no Edit/Delete/stage-move UI; no client/project dropdowns on forms |
| 21 | Service Catalogue (internal INR defaults) | **PASS (DB) / PARTIAL (UI)** | 22 services seeded in live DB; no Edit/Deactivate/Delete UI or `DELETE` API |
| 22 | Quotations & 3 PDF Templates | **PARTIAL** | Live DB holds `TP-QTN-2026-0001` (`quotation_items`: 2, `quotation_versions`: 1). **Bug #2:** converting to 50% advance/final invoice copies 100% `amount_in_words` & blocks `sales_executive`/`manager` via RLS; **Bug #12:** edits never insert `quotation_versions` snapshot |
| 23 | Shareable quotation link (`/q/[token]`) | **FAIL** | `GET /q/nonexistent-token` returned **`404`** — route file does not exist |
| 24 | PDF Exports (Quotation, Invoice, Receipt, Letterhead, Audit, Reports) | **PARTIAL** | ASCII `Rs.` fix & T&Cs/no-signature-line changes verified in code & typecheck; `addPageFooters` & `exportLetterheadDOCX` hardcode `BUSINESS_INFO` instead of `org`, logo/stamp/signature images never embedded (Bug #16) |
| 25 | Letterhead Generator (9 templates, PDF/DOCX) | **FAIL** | Hardcodes `TP-LTR-${year}-0001`, causing **unique-constraint collision on 2nd save** (Bug #5); no saved list/edit/delete UI |
| 26 | Invoices & Partial Payments | **FAIL** | `amount_in_words` bug on conversion (Bug #2); **allows overpayment > `balance_due` and payments on cancelled invoices**; non-atomic `paid_amount` update (Bug #12); UTC overdue date (Bug #8) |
| 27 | Payment Receipts | **PARTIAL** | Reads via `/api/expenses` and exports PDF; interactive payment → receipt flow **NOT TESTED** |
| 28 | Finance (Revenue, Expenses, Pending, Profit) | **PARTIAL** | `recurringMonthlyRevenue` wrongly includes `draft` invoices (Bug #9); no expense Edit/Delete/receipt upload |
| 29 | Cold Emails, White Label & Suppression | **PARTIAL** | Tracking-only lock exists; **UI lacks `crm_sending_enabled` toggle**, daily 20/5 caps & 5-min spacing aren't enforced on send, `action: "send"` never actually calls Gmail, no suppression delete |
| 30 | Email Templates (16 defaults) | **PASS (DB) / PARTIAL (UI)** | 16 templates seeded in live DB; preview/copy works in code; **no Create/Edit/Delete UI** |
| 31 | Gmail OAuth & Sync | **FAIL / NOT TESTED** | Live creds absent (`NOT TESTED`), **code has Critical OAuth CSRF vulnerability** (Security #2), reconnect **wipes refresh token** (Bug #7), sync inflates `synced` count & skips auto-stop/suppression (Bug #11) |
| 32 | Automation Centre & 7 Webhooks | **PARTIAL** | All 7 endpoints return `401` without secret; live delivery **NOT TESTED** (`WEBHOOK_SECRET` & `SUPABASE_SERVICE_ROLE_KEY` unset). Code has race condition & missing `lead_id` org verification (Security #6) |
| 33 | Jarvis AI Assistant | **PARTIAL** | Rule-based reporting code present; no chat history `GET /api/jarvis`; external AI API (`AI_API_KEY`) is never invoked anywhere |
| 34 | Website Audit & SSRF Protection | **FAIL** | Live reproduction confirmed: **`fca.com` & `fckeditor.net` falsely blocked** (Bug #6); **`http://[::ffff:127.0.0.1]` allowed** (Security #3); DNS rebinding & redirect-before-validate; history fetched but never rendered (Bug #14) |
| 35 | Lead Scoring (100-pt rubric) | **FAIL** | `/lead-scoring` saves custom weights to `settings`, **but zero scoring call sites read them** (Bug #3) |
| 36 | Market Intelligence & Analytics | **PARTIAL** | Formulas & zero-denominator unit tests pass; `uniqueContacted` includes drafts/failed/bounced (Bug #9); no research CRUD UI |
| 37 | Audit Logs (`/activity-logs`) | **FAIL** | **Live DB confirmed `audit_logs = 0` rows** despite `quotations = 1` created — missing RLS `INSERT` policy silently drops every audit event (Bug #1) |
| 38 | Authentication, RBAC & RLS | **FAIL** | **Critical RLS self-escalation** on `public.profiles` (Security #1); `role_permissions` has **0 rows**; overly permissive reads/writes on org/settings/leads/clients/documents/storage (Security #4) |
| 39 | Backup & Export (`/api/backup`) | **PARTIAL** | Role-restricted (`401` unauth); omits **16 tables** & swallows per-table errors (Bug #19); no restore UI |
| 40 | Persistence after refresh & restart | **PARTIAL** | Live DB confirms `TP-QTN-2026-0001`, 2 items, 1 version, `document_sequences` (`last_number = 1`) persisted across server builds/restarts. Full UI round-trip **NOT TESTED** |
| 41 | Automated E2E / API / RLS Test Suite | **NOT TESTED / MISSING** | No Playwright/Cypress/API/RLS tests exist in repository |

---

## 3. Confirmed Broken Features (Bugs)

### Critical & High Severity

| ID | Sev | Area | Expected vs Actual | Evidence / Root Cause | Recommended Fix |
| --- | --- | --- | --- | --- | --- |
| **BUG-01** | **Critical** | Audit Logs | Expected: every mutation writes to `audit_logs`. Actual: **`audit_logs` has `0` rows** even after creating `TP-QTN-2026-0001`. | `src/lib/supabase/auth-context.ts:104-114` inserts via user client inside silent `try/catch`; `0002_rls_and_storage.sql:217-218` only has `FOR SELECT` policy (`policy_count = 1` in live DB). | Add `FOR INSERT` policy scoped to `organisation_id = public.current_org_id() and actor_id = auth.uid()` (or write via service-role client) and log errors instead of swallowing silently. |
| **BUG-02** | **High** | Quotation → Invoice Conversion | Expected: 50% advance/final invoice has `amount_in_words` matching 50% total, accurate line labels, consistent rounding, and works for authorised roles. Actual: copies 100% `current.amount_in_words`, only labels `advance` (not `final`), rounds components independently (₹0.01 drift), and fails with 500 for `sales_executive`/`manager`. | `src/app/api/quotations/[id]/route.ts:36-74` vs RLS `invoices_write_finance` (`0002_rls_and_storage.sql:163-164`). | Compute `amountToIndianWords(grandTotal)`, label `final` `(50% Final Balance)`, derive `grandTotal` from rounded components, and align API role list with RLS (`super_admin`, `founder`, `accountant`). |
| **BUG-03** | **High** | Lead Scoring | Expected: saving weights in `/lead-scoring` changes calculated scores. Actual: custom weights are completely ignored everywhere. | `src/app/api/leads/route.ts:159`, `[id]/route.ts:68`, `import/route.ts:79`, `leads/page.tsx:140` never fetch `settings.lead_scoring_rules` or pass `has_positive_reply`/`has_reply`. | Add server helper `getScoringRules(supabase, orgId)` and pass custom weights + reply flags on create/update/import/recalculate. |
| **BUG-04** | **High** | Navigation Deep Links & Query Params | Expected: clicking KPI cards, Priorities, Command Palette actions, `?next=`, and Google OAuth redirect shows filtered/opened state. Actual: **0 usages of `useSearchParams` across `src/`** — all query params ignored. | `leads/page.tsx`, `quotations/page.tsx`, `invoices/page.tsx`, `follow-ups/page.tsx`, `cold-emails/page.tsx`, `login/page.tsx:41`, `integrations/page.tsx`. | Read `useSearchParams()` in each page (wrapped in `<Suspense>`) to honour `?q=`, `?status=`, `?new=1`, `?import=1`, `?view=`, `?filter=`, `?next=`, and `?google=` toasts. |
| **BUG-05** | **High** | Letterhead Save | Expected: saving a 2nd letterhead auto-generates `TP-LTR-YYYY-0002`. Actual: hardcoded `TP-LTR-${year}-0001` collides with `UNIQUE (organisation_id, reference_number)`. | `src/app/(app)/letterhead/page.tsx:28` + `src/app/api/letterheads/route.ts:39`. | Leave `reference_number` blank by default so API always invokes `next_document_number()` atomically. |
| **BUG-06** | **High** | SSRF Hostname False Positive | Expected: `https://fca.com` and `https://fckeditor.net` are allowed. Actual: **blocked as "private/internal"** (live verified!). | `src/lib/security.ts:84-86` checks `h.startsWith("fc") \|\| h.startsWith("fd") \|\| h.startsWith("fe80")` on non-IP hostnames. | Apply IPv6 ULA/link-local prefix checks **only** when the hostname is a literal IPv6 address (contains `:`). |
| **BUG-07** | **High** | Google OAuth Reconnect | Expected: reconnecting preserves stored refresh token if Google omits it. Actual: overwrites `encrypted_credentials` with `null`. | `src/app/api/integrations/google/callback/route.ts:28,39`. | Only include `encrypted_credentials` in the upsert payload when `tokens.refresh_token` is present. |

### Medium & Low Severity

| ID | Sev | Area | Summary & Root Cause (`file:line`) | Recommended Fix |
| --- | --- | --- | --- | --- |
| **BUG-08** | Medium | IST Timezone Drift | `follow-ups/route.ts:22-25` uses server local `setHours(0,0,0,0)`; `dashboard/route.ts:212-214` compares `due_at < now` vs `startToday`; `domain.ts:411` uses UTC `toISOString().slice(0,10)`. | Standardise all date-boundary comparisons on `Asia/Kolkata` (`toISTDateKey()`). |
| **BUG-09** | Medium | KPI / Revenue / Filter Accuracy | `coldEmailsSentToday`, `whiteLabelSentToday`, `uniqueContacted` include `draft`, `scheduled`, `failed`, `bounced` (`dashboard/route.ts:103-112`, `analytics/route.ts:29`, `market-intelligence/page.tsx:26`); `recurringMonthlyRevenue` (`expenses/route.ts:30`) & `unpaidInvoices` (`dashboard/route.ts:223`) include `draft` invoices; 8 dashboard charts & `conversionRate` ignore selected date `range`; `priorities.positiveReplies` is un-deduped & never rendered. | Filter outbound counts to sent/replied/positive/negative statuses; exclude `draft` from MRR & unpaid receivables; apply date range consistently or label charts explicitly as all-time. |
| **BUG-10** | Medium | Lead Merge Incomplete | `src/app/api/leads/merge/route.ts:27-54` skips updating `normalised_*`, skips rescoring, doesn't reparent `lead_scores`, `quotations`, `documents`, `website_audits`, `lead_contacts`, or `email_threads`, and ignores errors. | Re-normalise, rescore, reparent all FK tables inside a Postgres RPC transaction, check errors, and add Merge UI. |
| **BUG-11** | Medium | Pipeline Regression & Sync Gaps | `webhook-handler.ts:141-147` & `meetings/route.ts:53-54` overwrite later/closed lead stages (`won`, `lost`, `negotiation`); `email-sent` never sets `first_contacted_at`; `leads/bulk/route.ts` skips follow-up stop/activities on `won`/`lost`; `google/sync/route.ts:57-59` counts skipped duplicates as `synced` and doesn't suppress bounces or stop follow-ups. | Only advance stages monotonically (never regress `won`/`lost`); enforce shared helper for bounce/reply side-effects; check actual inserted rows on Gmail upsert. |
| **BUG-12** | Medium | Quotation & Invoice Integrity | `quotations/[id]/route.ts:145` bumps `version_number` without inserting `quotation_versions` snapshot and drops `unit_label`/`service_id`; item inserts unchecked; `invoices/[id]/payments/route.ts:15-70` allows overpayment & payments on `cancelled` invoices and uses non-atomic read-modify-write. | Insert `quotation_versions` snapshot on edit; wrap payment recording in a Postgres RPC that rejects `cancelled` / overpayment and computes `paid_amount` atomically. |
| **BUG-13** | Low | Phone Normalisation Bug | `src/app/api/leads/[id]/route.ts:61`: `body.phone ?? current.phone ?? body.whatsapp` treats `""` as present. | Use `body.phone \|\| current.phone \|\| body.whatsapp`. |
| **BUG-14** | Low | Website Audit History Unrendered | `src/app/(app)/website-audit/page.tsx:31,121` fetches `history` and never renders it. | Render a clickable table/list of past audits with PDF re-download. |
| **BUG-15** | Medium | Premature Query Caps | `leads/route.ts:94` caps at 500 with no pagination; `follow-ups/route.ts:16-34` caps at 300 **before** filtering view. | Add server-side pagination & apply date/status filters inside SQL before `.limit()`. |
| **BUG-16** | Low | PDF Hardcoded Footer & Missing Assets | `src/lib/pdf.ts:44,624` hardcodes `BUSINESS_INFO.email/phone/website`; never embeds `logo_url`, `signature_url`, or `stamp_url`. | Pass `org` to `addPageFooters` & `exportLetterheadDOCX`; embed uploaded branding images when configured. |
| **BUG-17** | Low | Health Check False Positive | `src/app/api/health/route.ts:21` checks `roles` with anon key; RLS returns empty `[]` with `error: null`. | Use a non-sensitive check or verify HTTP status/project reachability explicitly and clarify auth-gated vs anonymous check. |
| **BUG-18** | Medium | Won Conversion Non-Idempotent | `src/app/api/leads/[id]/route.ts:127-177` creates client/project without checking existing `lead_id` client or `{ error }`. | Check for existing client by `lead_id` before insert and return errors explicitly. |
| **BUG-19** | Medium | Backup Incomplete & Silent Errors | `src/app/api/backup/route.ts:29-33` ignores `{ error }` and omits 16 tables (`lead_scores`, `documents`, `email_threads`, `automation_runs`, `webhook_events`, `audit_logs`, `jarvis_messages`, `quotation_versions`, `target_locations`, `target_industries`, `lead_sources`, `saved_filters`, `notifications`, `profiles`, `team_invitations`, `document_sequences`). | Export all org-scoped tables and surface partial errors clearly. |
| **BUG-20** | Medium | Unhandled Malformed JSON | 29 of 30 `await req.json()` calls lack `try/catch` (only `leads/route.ts:110` handles it). | Wrap body parsing in a shared `readJson(req)` helper returning `400`. |

---

## 4. Security Findings

| ID | Sev | Finding & Location | Impact | Remediation |
| --- | --- | --- | --- | --- |
| **SEC-01** | **Critical** | **RLS Privilege Escalation on `public.profiles`** (`0002_rls_and_storage.sql:77-81`) | Any signed-in user can `UPDATE` their own row via Supabase API and set `role_id` to `super_admin`, change `organisation_id`, or re-activate themselves. | Add `WITH CHECK` / `BEFORE UPDATE` trigger forbidding non-admin changes to `role_id`, `organisation_id`, and `is_active`. |
| **SEC-02** | **Critical** | **Unsigned OAuth `state` Parameter** (`api/integrations/google/auth/route.ts:19-21`, `callback/route.ts:19`) | Forged `state` allows CSRF attaching/overwriting any org's Google credentials via service-role client. | Store random CSPRNG nonce in an `HttpOnly; Secure; SameSite=Lax` cookie and HMAC-sign `state` with verification on callback. |
| **SEC-03** | **Critical** | **SSRF via IPv4-mapped IPv6, DNS Rebinding & Redirect-Before-Validate** (`src/lib/security.ts:74-96`, `api/website-audit/route.ts:53-65,176-189`) | **Live verified:** `http://[::ffff:127.0.0.1]` passed `validateAuditUrl()`. Redirects are followed *before* validating `finalUrl`; `/robots.txt` & `/sitemap.xml` lack size/redirect checks. | Block `::ffff:` mapped private IPv4, resolve DNS (`dns.lookup`) and reject private/reserved IPs before connect, and use `redirect: "manual"` validating every `Location` hop. |
| **SEC-04** | **High** | **Overly Permissive RLS Policies** (`0002_rls_and_storage.sql`, `0004_security_hardening.sql:33`) | `designer`/`developer` can read bank/UPI/GSTIN (`organisations`/`settings`), lead emails/phones, client GSTIN, and private `receipts`/`documents` storage objects. `FOR ALL` policies on `follow_ups`, `meetings`, `tasks`, `documents`, `market_research`, `saved_filters`, `notifications` allow cross-user updates/deletes; `clients_write_mgr` allows hard delete by sales; `storage_write_org_members` allows overwriting `branding`/`receipts`; `webhook_events_admin` permits mutation; `p_org_id <> current_org_id()` is NULL-unsafe when `current_org_id()` is `NULL`. | Split sensitive columns/policies by role, replace `FOR ALL` with explicit `SELECT`/`INSERT`/`UPDATE`/`DELETE` checks, use `IS DISTINCT FROM` in `next_document_number`, restrict `webhook_events` writes to service role, restrict `branding`/`receipts` uploads to authorised roles. |
| **SEC-05** | **High** | **Mass Assignment & Missing Zod Validation** | Only 1 of 30+ API routes uses Zod (`leads/route.ts`). 8 PATCH routes spread raw request body directly into `.update()`. | Define explicit allowlist Zod schemas for every POST/PATCH/DELETE endpoint. |
| **SEC-06** | **High** | **Webhook Org Trust & Idempotency Race** (`webhook-handler.ts:44,52-77,168`) | Trusts `payload.organisation_id` with shared secret; non-atomic `maybeSingle()`+`insert`; `follow-up` webhook skips verifying `lead_id` belongs to `orgId`. | Derive `organisation_id` from secret/config mapping, rely on `INSERT ... ON CONFLICT DO NOTHING`, and verify foreign keys belong to `orgId`. |
| **SEC-07** | **Medium** | **Latent Stored XSS in Letterhead HTML** (`letterhead/page.tsx:53`) | Raw string interpolation into `<p>${l}</p>` (no `dangerouslySetInnerHTML` currently used). | Escape HTML entities or store structured text / sanitise with DOMPurify before any HTML rendering. |
| **SEC-08** | **Medium** | **PostgREST Filter Characters & Unscoped Notification PATCH** (`leads/route.ts:88`, `notifications/route.ts:36-39`) | Search sanitiser strips `%_,` but not `().` in `.or()` string; single notification update omits `user_id`/`organisation_id` filter in query. | Escape/parameterise filters cleanly and scope update query explicitly. |
| **SEC-09** | **Medium** | **Empty `role_permissions` Table** (`0003_seed_defaults.sql`, live DB `0` rows) | Schema defines RBAC matrix table, but 0 mappings are seeded. | Seed explicit `role_permissions` rows matching security matrix. |
| **SEC-10** | **Low** | **In-Memory Rate Limiter & Timing-Safe Length Return** (`security.ts:39,116-126`) | Resets per serverless instance/cold start; early return leaks secret length. | Hash both inputs via SHA-256 before `timingSafeEqual`; use Upstash/DB rate limiting for production scale. |

---

## 5. Missing Features (Not Yet Implemented — Separate from Bugs)

1. **Public Shareable Quotation Page (`/q/[token]`)** — allowlisted in `middleware.ts`, token generated in DB, `404` returned (`src/app/q/[token]/page.tsx` missing).
2. **File Storage Uploads (`.storage.` = 0 usages in `src/`)** — logo, signature, stamp upload UI in Settings; receipt upload in Expenses; document upload / signed-URL download / delete in Document Library.
3. **Edit / Delete UI & APIs missing across modules:** Leads (edit modal, single archive, full activity/email/quote detail drawer, merge UI, saved filters, multiple contacts), Clients (edit/archive/detail profile/checklist toggle), Projects (edit/delete/stage move/checklist toggle/client selector/**real Timeline view**), Tasks (edit/delete/project/assignee/subtasks), Quotations (edit/duplicate/delete/version history UI/share link/lead-client selector), Invoices (edit/cancel/mark-sent/client-project selector), Expenses (edit/delete/project selector), Email Templates (create/edit/delete), Services (edit/deactivate/delete), Meetings (edit/cancel/outcome/delete), Letterheads (list saved/edit/delete), Market Research (create/edit/delete + location/industry management), Cold Emails (remove suppression entry, edit/delete log, campaign editor).
4. **Team Invitation Flow:** `team_invitations` table exists, but invite/edit-role/deactivate APIs & UI are missing.
5. **Email Sending Implementation:** `POST /api/emails` with `action: "send"` never actually sends via Gmail API, nor enforces daily limits (20/5) or 5-min spacing; Settings UI lacks the `crm_sending_enabled` toggle.
6. **Google Sheets & Calendar Dead Code:** `readGoogleSheetRows()` and `createGoogleCalendarEvent()` in `src/lib/google.ts` are never wired to routes or UI.
7. **Jarvis Generative AI & History:** No `GET /api/jarvis` history loader; `AI_API_KEY` is never called (rule-based mode only).
8. **Missing Settings Fields:** `address`, `city`, `state`, `country`, `bank_account_name`, `bank_branch`, and `follow_up_schedule` editor.
9. **Backup Restore / CSV Export:** Only JSON download exists.
10. **Notifications:** Single mark-read, delete, and automatic event triggers missing.
11. **Automated Tests:** Zero API integration tests, RLS tests, or Playwright E2E tests.
12. **Minor:** `package.json` lacks `"type": "module"` (causes Node warning during `npm test`).

---

## 6. Live Database & API Probe Evidence

### Live Supabase Counts (Read-Only Snapshot)
- **Tables:** 44 base tables in `public`, **RLS enabled on 44/44**.
- **Storage Buckets:** 4 private buckets (`attachments`, `branding`, `documents`, `receipts`; `public = false`).
- **Seeded Config:** `organisations: 1`, `roles: 7`, `permissions: 20`, `role_permissions: 0`, `services: 22`, `email_templates: 16`, `target_locations: 4`, `target_industries: 21`, `lead_sources: 8`, `campaigns: 4`, `integrations: 7`, `settings: 4`.
- **Genuine Data (untouched):** `profiles: 2`, `quotations: 1` (`TP-QTN-2026-0001`), `quotation_items: 2`, `quotation_versions: 1`, `document_sequences: 1` (`last_number = 1`), **`audit_logs: 0`** (confirms BUG-01).

### Live SSRF Reproduction Output
```text
validateAuditUrl('https://fca.com')          -> { ok: false, error: 'Private, internal, or restricted network addresses are blocked.' }  [BUG-06]
validateAuditUrl('https://fckeditor.net')    -> { ok: false, error: 'Private, internal, or restricted network addresses are blocked.' }  [BUG-06]
validateAuditUrl('http://[::ffff:127.0.0.1]') -> { ok: true,  url: 'http://[::ffff:7f00:1]/' }                                          [SEC-03]
```

### Live HTTP Auth & Route Probe (`http://localhost:3001`, server stopped after probe)
- `GET /api/health` → `200` (`supabase.connected: true`, `googleOAuth/webhooks/aiProvider: false`)
- `GET /manifest.json`, `/icon.svg`, `/login`, `/reset-password`, `/setup` → `200`
- `GET /q/nonexistent-token` → `404`
- All 35 protected page routes → `307` redirect to `/login`
- All 24 protected `GET /api/*` routes → `401`
- All 9 protected `POST /api/*` routes → `401`
- All 7 `POST /api/webhooks/*` routes → `401`
- `GET /api/integrations/google/callback` → `307` redirect with error param

---

## 7. Prioritised Remediation Roadmap

1. **Immediate (Security & Data Integrity — P0):**
   - Fix `SEC-01` (`profiles` RLS self-update trigger/WITH CHECK)
   - Fix `BUG-01` (`audit_logs` INSERT policy + stop swallowing errors)
   - Fix `SEC-02` (HMAC-signed, cookie-bound OAuth `state`) + `BUG-07` (preserve refresh token)
   - Fix `SEC-03` + `BUG-06` (IPv4-mapped IPv6 block, literal-IP-only prefix check, DNS resolution + `redirect: "manual"`)
   - Fix `SEC-04` (role-tightened RLS for financial/settings/storage/cross-user tables + `IS DISTINCT FROM`)
2. **High-Impact Functional Fixes (P1):**
   - Fix `BUG-02` (50% advance/final invoice `amount_in_words`, label, rounding, role alignment)
   - Fix `BUG-03` (load `settings.lead_scoring_rules` at every scoring site)
   - Fix `BUG-04` (wire `useSearchParams()` across all pages + `/login?next=`)
   - Fix `BUG-05` (remove hardcoded letterhead reference number)
   - Fix `BUG-12` (quotation version snapshots + atomic payment RPC preventing overpayment)
   - Fix `BUG-08` / `BUG-09` (IST timezone helpers + accurate dashboard/analytics/MRR filters)
   - Fix `SEC-05` / `BUG-20` (Zod validation + `readJson()` helper on all API routes)
3. **Complete Core Workflows & Missing Routes (P2):**
   - Build `/q/[token]` shareable quotation viewer
   - Add Supabase Storage upload UI (branding assets, receipts, documents)
   - Complete Edit/Delete UIs, Lead detail timeline + Merge UI, Team invite flow, Backup completeness
4. **Testing & Browser Re-Verification (P3):**
   - Enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) and re-run full interactive desktop + mobile (390×844) QA with isolated synthetic test data
   - Add Playwright E2E + API/RLS integration tests covering auth, roles, Excel import, pipeline, quotations, payments, and webhooks
