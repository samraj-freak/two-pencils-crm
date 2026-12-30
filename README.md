# Two Pencils OS

Internal agency CRM and business management platform built for **Two Pencils Design Studio** (Founders: Nithya Siluvairaj & Samraj).

- **Currency:** INR (`₹`)
- **Timezone:** `Asia/Kolkata` (IST)
- **Date Format:** `DD/MM/YYYY`
- **Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Radix UI · Lucide · Recharts · Supabase (PostgreSQL, Auth, Storage, RLS) · jsPDF · docx · xlsx · dnd-kit

---

## 1. Local Installation Instructions (Windows / 8GB RAM Optimised)

```bash
# 1. Install dependencies
npm install

# 2. Copy environment configuration
copy .env.example .env.local

# 3. Run unit tests (no DB required)
npm test

# 4. Run typecheck, lint & production build
npm run typecheck
npm run lint
npm run build

# 5. Start development server
npm run dev
```

Open `http://localhost:3000/setup` to inspect live connection diagnostics for Supabase, Google OAuth, Webhooks, and optional AI provider.

> This project intentionally uses lightweight native `fetch` for Google REST APIs (avoiding the ~100MB `googleapis` package) and client-side `jsPDF`/`docx` generation (avoiding headless Chromium memory usage) so builds and daily usage stay fast on an 8GB RAM Windows laptop.

---

## 2. Supabase Setup & Database Migrations

1. Create a free-tier Supabase project at https://supabase.com.
2. Copy **Project URL**, **anon public key**, and **service_role secret key** into `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...
   ```
3. In the Supabase **SQL Editor**, run these migrations **in order**:
   1. `supabase/migrations/0001_core_schema.sql`
   2. `supabase/migrations/0002_rls_and_storage.sql`
   3. `supabase/migrations/0003_seed_defaults.sql`

   The seed script inserts **only** Two Pencils Design Studio's non-fabricated defaults: roles, permissions, internal INR pricing catalogue, target locations/industries, 16 email templates, tracking-only safety settings, and disconnected integration records. No fake leads or passwords are created.

4. **Bootstrap your first Super Admin / Founder account** (invite-only — no hardcoded admin accounts):
   - In Supabase Dashboard → **Authentication → Users → Add user**, create accounts for Nithya (`contact@twopencils.design`) and Samraj.
   - Copy each user's UUID and run in the SQL Editor:
     ```sql
     insert into public.profiles (id, organisation_id, role_id, email, full_name, designation)
     select
       'PASTE-AUTH-USER-UUID-HERE'::uuid,
       '00000000-0000-0000-0000-000000000001'::uuid,
       r.id,
       'contact@twopencils.design',
       'Nithya Siluvairaj',
       'Founder'
     from public.roles r
     where r.key = 'super_admin';
     ```

---

## 3. Gmail, Calendar & Sheets OAuth Setup

1. Create a project in Google Cloud Console and enable **Gmail API**, **Google Calendar API**, and **Google Sheets API**.
2. Configure OAuth Consent Screen (External or Internal) and add redirect URI:
   `{NEXT_PUBLIC_APP_URL}/api/integrations/google/callback`
3. Set environment variables in `.env.local` (and Vercel):
   ```env
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/integrations/google/callback
   GMAIL_EXPECTED_SENDER=contact@twopencils.design
   ENCRYPTION_KEY=generate-with-openssl-rand-hex-32
   ```
4. Sign in to Two Pencils OS → **Integration Settings → Connect Google OAuth**.
5. Refresh tokens are encrypted server-side with **AES-256-GCM** before storage in Supabase.
6. CRM starts in **Tracking-Only Mode** to avoid duplicate emails alongside your scheduled ChatGPT outreach automation. Do not disable tracking-only mode until the external sending automation is confirmed disabled or coordinated.

---

## 4. n8n / External Webhook Integration

Generate a strong secret and set `WEBHOOK_SECRET` (and optionally `WEBHOOK_HMAC_SECRET`) in `.env.local`.

Available authenticated endpoints:
- `POST /api/webhooks/leads`
- `POST /api/webhooks/email-sent`
- `POST /api/webhooks/email-replied`
- `POST /api/webhooks/email-bounced`
- `POST /api/webhooks/meeting`
- `POST /api/webhooks/follow-up`
- `POST /api/webhooks/automation-status`

Example `curl`:
```bash
curl -X POST https://your-app.vercel.app/api/webhooks/leads \
  -H "Content-Type: application/json" \
  -H "X-TwoPencils-Webhook-Secret: YOUR_WEBHOOK_SECRET" \
  -H "X-Idempotency-Key: lead-unique-001" \
  -d '{
    "business_name": "Example Clinic",
    "city": "Chennai",
    "industry": "Dental clinics",
    "business_email": "info@exampleclinic.in",
    "lead_source": "n8n Automation"
  }'
```

All endpoints validate secrets using timing-safe comparison, deduplicate via `idempotency_key`, rate-limit requests, auto-suppress bounces/unsubscribes, and auto-stop pending follow-ups on replies/bounces.

---

## 5. Vercel Deployment Instructions

1. Push repository to GitHub (private recommended).
2. Import into Vercel.
3. Add all variables from `.env.example` under **Project Settings → Environment Variables**.
4. Update `NEXT_PUBLIC_APP_URL` and `GOOGLE_REDIRECT_URI` to your production Vercel URL.
5. Deploy. No paid add-ons are required.

---

## 6. Testing Checklist

- [ ] `npm test` passes all unit tests (normalisation, duplicate detection, Indian numbering words, GST/discount math, invoice status, lead scoring, analytics zero-denominator handling, SSRF protection)
- [ ] `npm run typecheck` passes with 0 errors
- [ ] `npm run build` succeeds cleanly
- [ ] Unauthenticated visit to `/dashboard` redirects to `/login` when Supabase is configured
- [ ] Excel import wizard maps `Two_Pencils_Day1.xlsx`, displays preview & duplicate report before saving
- [ ] Dragging a deal to **Won** creates Client + onboarding checklist + optional Project and stops follow-ups
- [ ] Dragging a deal to **Lost** records reason/competitor/reconnect date and stops follow-ups
- [ ] Quotation PDF exports cleanly across all 3 templates with accurate INR totals & amount in words
- [ ] Invoice partial payment creates auto-numbered receipt PDF and updates status to `partially_paid` / `paid`
- [ ] Letterhead exports cleanly to both PDF and DOCX
- [ ] Cold email sending is blocked while tracking-only mode is ON
- [ ] Website Audit blocks `localhost`, `127.0.0.1`, `169.254.169.254`, and private RFC1918 IPs
- [ ] Backup download exports JSON snapshot for Super Admin / Founder only

---

## 7. Backup & Restore Instructions

- **In-app export:** Super Admin / Founder can download a full JSON backup anytime from **Administration → Backup and Export** (`/backup`).
- **Database dump:** Use `pg_dump` with your Supabase direct connection string (never commit dumps to Git):
  ```bash
  pg_dump "$SUPABASE_DB_URL" --format=custom --file=backups/two-pencils-YYYY-MM-DD.dump
  ```
- **Restore:** Use `pg_restore` against a fresh Supabase project after running the schema migrations.
