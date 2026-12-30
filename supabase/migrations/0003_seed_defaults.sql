-- ============================================================================
-- Two Pencils OS — 0003_seed_defaults.sql
-- Seeds ONLY non-fabricated configuration defaults specified for
-- Two Pencils Design Studio. No fake leads, clients, emails, or admin users.
-- ============================================================================

-- Roles
insert into public.roles (key, name, description) values
  ('super_admin', 'Super Admin', 'Full system access, integrations, security, backup, and team management.'),
  ('founder', 'Founder', 'Full agency, sales, client, financial, and administration access.'),
  ('manager', 'Manager', 'Manages leads, campaigns, clients, projects, quotations, and team operations.'),
  ('sales_executive', 'Sales Executive', 'Manages assigned leads, outreach tracking, follow-ups, meetings, and quotations.'),
  ('designer', 'Designer', 'Accesses assigned design projects, tasks, deliverables, and files.'),
  ('developer', 'Developer', 'Accesses assigned web/automation projects, tasks, and website audits.'),
  ('accountant', 'Accountant', 'Accesses invoices, payment receipts, expenses, financial dashboards, and tax settings.')
on conflict (key) do nothing;

-- Permissions
insert into public.permissions (key, module, description) values
  ('dashboard.view', 'dashboard', 'View main agency dashboard'),
  ('leads.read', 'leads', 'View leads'),
  ('leads.write', 'leads', 'Create and edit leads'),
  ('leads.delete', 'leads', 'Archive or delete leads'),
  ('leads.import_export', 'leads', 'Import and export CSV/Excel leads'),
  ('email.view', 'email', 'View email campaigns and tracking'),
  ('email.send_toggle', 'email', 'Enable or pause CRM-controlled sending'),
  ('quotations.read', 'quotations', 'View quotations'),
  ('quotations.write', 'quotations', 'Create and edit quotations'),
  ('invoices.read', 'invoices', 'View invoices and payment receipts'),
  ('invoices.write', 'invoices', 'Create invoices and record payments'),
  ('finance.read', 'finance', 'View revenue, expenses, and profit overview'),
  ('finance.write', 'finance', 'Manage expenses and financial settings'),
  ('clients.manage', 'clients', 'Manage clients and onboarding'),
  ('projects.manage', 'projects', 'Manage projects and tasks'),
  ('letterhead.manage', 'letterhead', 'Generate branded letterheads'),
  ('automation.manage', 'automation', 'Configure integrations and webhooks'),
  ('team.manage', 'admin', 'Invite and manage team members'),
  ('settings.manage', 'admin', 'Update brand and system settings'),
  ('backup.export', 'admin', 'Export full data backups')
on conflict (key) do nothing;

-- Default Organisation: Two Pencils Design Studio
insert into public.organisations (
  id, name, slug, founder_name, co_founder_name, email, phone, whatsapp,
  website, design_portfolio_url, web_portfolio_url, city, state, country,
  currency, timezone, date_format, brand_color, gst_enabled
) values (
  '00000000-0000-0000-0000-000000000001',
  'Two Pencils Design Studio',
  'two-pencils',
  'Nithya Siluvairaj',
  'Samraj',
  'contact@twopencils.design',
  '+91 9962276768',
  '+91 9962276768',
  'https://www.twopencils.design',
  'https://twopencils.framer.website/',
  'https://two-pencils-website-portfolio.vercel.app/',
  'Chennai',
  'Tamil Nadu',
  'India',
  'INR',
  'Asia/Kolkata',
  'DD/MM/YYYY',
  '#FF5C35',
  false
) on conflict (slug) do nothing;

-- Default Target Locations
insert into public.target_locations (organisation_id, country, state, city, priority) values
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Chennai', 'primary'),
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Coimbatore', 'primary'),
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Tiruppur', 'test'),
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Karur', 'test')
on conflict (organisation_id, country, state, city) do nothing;

-- Default Target Industries
insert into public.target_industries (organisation_id, name, category) values
  ('00000000-0000-0000-0000-000000000001', 'Dental clinics', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Aesthetic clinics', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Dermatology clinics', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Manufacturers', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Textile exporters', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Engineering companies', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Industrial suppliers', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Cafes', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Restaurants', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Bakeries', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Schools', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Preschools', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Real estate businesses', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Interior designers', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Hospitals', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Wellness centres', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Branding agencies', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Digital marketing agencies', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Website development agencies', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Creative studios', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Small agencies (2-50 employees)', 'white_label')
on conflict (organisation_id, name) do nothing;

-- Default Lead Sources
insert into public.lead_sources (organisation_id, name, channel) values
  ('00000000-0000-0000-0000-000000000001', 'Manual Research', 'manual'),
  ('00000000-0000-0000-0000-000000000001', 'Excel Import (Day 1)', 'excel_import'),
  ('00000000-0000-0000-0000-000000000001', 'CSV Import', 'csv_import'),
  ('00000000-0000-0000-0000-000000000001', 'Google Sheets Sync', 'google_sheets'),
  ('00000000-0000-0000-0000-000000000001', 'n8n Automation', 'n8n_webhook'),
  ('00000000-0000-0000-0000-000000000001', 'ChatGPT Outreach Sync', 'chatgpt_sync'),
  ('00000000-0000-0000-0000-000000000001', 'Website Enquiry', 'website'),
  ('00000000-0000-0000-0000-000000000001', 'Referral', 'referral')
on conflict (organisation_id, name) do nothing;

-- Internal Service & Pricing Catalogue (editable defaults, internal only)
insert into public.services (organisation_id, code, category, name, billing_type, unit_label, default_price, sort_order) values
  ('00000000-0000-0000-0000-000000000001', 'WEB-LP', 'Website Development', 'Landing Page', 'one_time', 'page', 3500, 10),
  ('00000000-0000-0000-0000-000000000001', 'WEB-BASIC', 'Website Development', 'Basic Website', 'one_time', 'project', 10000, 20),
  ('00000000-0000-0000-0000-000000000001', 'WEB-BIZ', 'Website Development', 'Business Website', 'one_time', 'project', 18000, 30),
  ('00000000-0000-0000-0000-000000000001', 'WEB-ADV', 'Website Development', 'Advanced Website', 'one_time', 'project', 25000, 40),
  ('00000000-0000-0000-0000-000000000001', 'DM-START', 'Digital Marketing Monthly', 'Digital Marketing — Starter', 'monthly', 'month', 6999, 50),
  ('00000000-0000-0000-0000-000000000001', 'DM-GROW', 'Digital Marketing Monthly', 'Digital Marketing — Growth', 'monthly', 'month', 15999, 60),
  ('00000000-0000-0000-0000-000000000001', 'DM-PRO', 'Digital Marketing Monthly', 'Digital Marketing — Pro', 'monthly', 'month', 24999, 70),
  ('00000000-0000-0000-0000-000000000001', 'SEO-START', 'SEO Monthly', 'SEO — Starter', 'monthly', 'month', 7500, 80),
  ('00000000-0000-0000-0000-000000000001', 'SEO-GROW', 'SEO Monthly', 'SEO — Growth', 'monthly', 'month', 13999, 90),
  ('00000000-0000-0000-0000-000000000001', 'SEO-PRO', 'SEO Monthly', 'SEO — Pro', 'monthly', 'month', 24999, 100),
  ('00000000-0000-0000-0000-000000000001', 'PKG-START', 'Business Launch Packages', 'Launch Starter', 'package', 'package', 24999, 110),
  ('00000000-0000-0000-0000-000000000001', 'PKG-PRO', 'Business Launch Packages', 'Launch Pro', 'package', 'package', 44999, 120),
  ('00000000-0000-0000-0000-000000000001', 'IND-LOGO', 'Individual Services', 'Logo Design', 'one_time', 'logo', 6000, 130),
  ('00000000-0000-0000-0000-000000000001', 'IND-SMPOST', 'Individual Services', 'Social Media Post', 'per_unit', 'post', 350, 140),
  ('00000000-0000-0000-0000-000000000001', 'IND-REEL', 'Individual Services', 'Reel Editing', 'per_unit', 'reel', 650, 150),
  ('00000000-0000-0000-0000-000000000001', 'IND-FLYER', 'Individual Services', 'Flyer Design', 'per_unit', 'flyer', 400, 160),
  ('00000000-0000-0000-0000-000000000001', 'IND-POSTER', 'Individual Services', 'Poster Design', 'per_unit', 'poster', 800, 170),
  ('00000000-0000-0000-0000-000000000001', 'IND-STANDEE', 'Individual Services', 'Standee Design', 'per_unit', 'standee', 2000, 180),
  ('00000000-0000-0000-0000-000000000001', 'IND-MENU', 'Individual Services', 'Menu Design', 'one_time', 'menu', 1200, 190),
  ('00000000-0000-0000-0000-000000000001', 'IND-BANNER', 'Individual Services', 'Banner Design', 'per_unit', 'banner', 800, 200),
  ('00000000-0000-0000-0000-000000000001', 'IND-NEWS', 'Individual Services', 'Newsletter Design', 'per_unit', 'newsletter', 650, 210),
  ('00000000-0000-0000-0000-000000000001', 'IND-BROCH', 'Individual Services', 'Brochure Design per Page', 'per_unit', 'page', 300, 220)
on conflict (organisation_id, code) do nothing;

-- Default Settings
insert into public.settings (organisation_id, key, value, description) values
  ('00000000-0000-0000-0000-000000000001', 'email_sending_control', '{
    "tracking_only_mode": true,
    "crm_sending_enabled": false,
    "external_automation_confirmed_off": false,
    "kill_switch": false,
    "daily_limit_direct": 20,
    "daily_limit_white_label": 5,
    "total_daily_limit": 25,
    "min_interval_minutes": 5,
    "intended_sender": "contact@twopencils.design",
    "direct_breakdown": {
      "dental_or_aesthetic_clinics": 10,
      "manufacturers": 7,
      "cafes": 3,
      "tiruppur_knitwear_test_max": 2,
      "karur_home_textile_test_max": 2
    }
  }'::jsonb, 'Controls tracking-only safety mode and outreach rate limits'),
  ('00000000-0000-0000-0000-000000000001', 'lead_scoring_rules', '{
    "verified_service_requirement": 20,
    "relevant_business_opportunity": 15,
    "verified_decision_maker": 15,
    "expansion_or_buying_signal": 15,
    "budget_compatibility": 10,
    "service_portfolio_relevance": 10,
    "positive_email_engagement": 15
  }'::jsonb, 'Editable 100-point rule-based lead scoring weights'),
  ('00000000-0000-0000-0000-000000000001', 'follow_up_schedule', '{
    "step_1_days": 3,
    "step_2_days": 7,
    "step_3_days": 14,
    "stop_on_reply": true,
    "stop_on_bounce": true,
    "stop_on_opt_out": true,
    "stop_on_won_lost": true
  }'::jsonb, 'Default reminder schedule in days'),
  ('00000000-0000-0000-0000-000000000001', 'tax_settings', '{
    "gst_enabled": false,
    "gst_rate": 18,
    "gstin": ""
  }'::jsonb, 'Optional tax configuration — disabled by default')
on conflict (organisation_id, key) do nothing;

-- Default Disconnected Integration Entries
insert into public.integrations (organisation_id, provider, display_name, status, config) values
  ('00000000-0000-0000-0000-000000000001', 'gmail', 'Gmail API', 'disconnected', '{"expected_sender":"contact@twopencils.design"}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'google_calendar', 'Google Calendar API', 'disconnected', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'google_sheets', 'Google Sheets API', 'disconnected', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'n8n', 'n8n Webhooks', 'disconnected', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'chatgpt_sync', 'ChatGPT Outreach Sync', 'tracking_only', '{"note":"Reconciled via Gmail and shared imports. Direct ChatGPT scheduled-task API is unavailable."}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'whatsapp_business', 'WhatsApp Business API', 'disconnected', '{"fallback":"click_to_chat","number":"919962276768"}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'ai_provider', 'AI Provider (Jarvis)', 'disconnected', '{"fallback":"rule_based"}'::jsonb)
on conflict (organisation_id, provider) do nothing;

-- Default Campaigns (tracking-only initially)
insert into public.campaigns (organisation_id, name, campaign_type, status, target_daily_limit, min_interval_minutes, target_breakdown) values
  ('00000000-0000-0000-0000-000000000001', 'Direct Cold Outreach', 'direct_cold', 'tracking_only', 20, 5, '{"clinics":10,"manufacturers":7,"cafes":3,"tiruppur_max":2,"karur_max":2}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'White-Label Agency Outreach', 'white_label', 'tracking_only', 5, 5, '{"agencies":5}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'Follow-up Sequence', 'follow_up', 'tracking_only', 25, 5, '{"schedule_days":[3,7,14]}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'Re-engagement Campaign', 're_engagement', 'draft', 10, 5, '{}'::jsonb)
on conflict do nothing;

-- Default Email Templates (exact Two Pencils signature & placeholders)
insert into public.email_templates (organisation_id, key, name, category, subject, body, placeholders, is_default) values
  (
    '00000000-0000-0000-0000-000000000001',
    'dental_clinic_outreach',
    'Dental clinic outreach',
    'Outreach',
    'Quick idea for {{business_name}} in {{city}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. Addressing this with {{suggested_solution}} could make it simpler for patients in {{city}} to discover and enquire with your clinic.\n\nWe are Two Pencils Design Studio — a multidisciplinary branding, web, SEO and creative studio working with growing clinics and businesses.\n\nWould you be open to starting with a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'aesthetic_clinic_outreach',
    'Aesthetic clinic outreach',
    'Outreach',
    'A small idea to elevate {{business_name}} online',
    E'Hello {{business_name}} team,\n\nWhile reviewing {{business_name}}, I noticed {{observed_problem}}. A focused {{suggested_solution}} can help present your treatments clearly and capture qualified enquiries.\n\nAt Two Pencils Design Studio, we support clinics with branding, websites, social creatives and local SEO.\n\nWould you consider exploring a small paid {{service}} engagement?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'manufacturer_outreach',
    'Manufacturer outreach',
    'Outreach',
    'Improving enquiry readiness for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI was looking at your business in {{city}} and noticed {{observed_problem}}. {{suggested_solution}} would help industrial buyers review your capabilities and reach out directly.\n\nTwo Pencils Design Studio builds catalogues, B2B websites, branding systems and search visibility for manufacturers.\n\nWould you be interested in discussing a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'textile_exporter_outreach',
    'Textile exporter outreach',
    'Outreach',
    'Export-ready digital presence for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI came across {{business_name}} in {{city}} and noticed {{observed_problem}}. {{suggested_solution}} can make it easier for international buyers to evaluate your product lines and request quotes.\n\nWe are Two Pencils Design Studio, specialising in branding, B2B websites, product catalogues and digital marketing.\n\nWould you be open to a short chat about a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'cafe_outreach',
    'Cafe outreach',
    'Outreach',
    'Idea for {{business_name}}''s online presence',
    E'Hello {{business_name}} team,\n\nI checked out {{business_name}} in {{city}} and noticed {{observed_problem}}. {{suggested_solution}} can turn local discovery into more walk-ins and direct orders.\n\nTwo Pencils Design Studio helps cafes with menus, branding, reels, websites and local marketing.\n\nWould you be open to starting with a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'white_label_collaboration',
    'White-label collaboration',
    'White Label',
    'Reliable white-label design & web partner for {{business_name}}',
    E'Hello {{contact_name}},\n\nI noticed {{business_name}} handles {{observed_problem}}. When client demand spikes, having a quiet, dependable white-label team helps keep delivery sharp without expanding full-time payroll.\n\nTwo Pencils Design Studio partners with agencies on white-label branding, graphic design, website development, SEO assets and video editing.\n\nWould you be open to testing us on a single small paid overflow task?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'first_follow_up',
    'First follow-up',
    'Follow-up',
    'Following up — {{business_name}}',
    E'Hello {{business_name}} team,\n\nSharing a brief follow-up on my earlier note regarding {{observed_problem}}.\n\nIf improving this via {{service}} is on your radar this month, I would be happy to send a concise scope and quote.\n\nReply here or message https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','observed_problem','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'second_follow_up',
    'Second follow-up',
    'Follow-up',
    'Closing the loop — {{business_name}}',
    E'Hello {{business_name}} team,\n\nI know schedules fill up quickly, so I will keep this brief. If {{service}} is a priority later this quarter, feel free to save our details or reach out anytime.\n\nWebsite: https://www.twopencils.design/\nWhatsApp: https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'meeting_confirmation',
    'Meeting confirmation',
    'Client Lifecycle',
    'Meeting confirmed — Two Pencils Design Studio × {{business_name}}',
    E'Hello {{contact_name}},\n\nThank you for confirming our discussion regarding {{service}} for {{business_name}}. We look forward to speaking with you and outlining practical next steps.\n\nFor quick updates, reach us at https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design',
    array['business_name','contact_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'quotation_follow_up',
    'Quotation follow-up',
    'Sales',
    'Checking in on our quotation — {{business_name}}',
    E'Hello {{contact_name}},\n\nI hope you had a chance to review our quotation for {{service}}. Please let me know if you have any questions about the scope, deliverables or milestones — happy to adjust if needed.\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design',
    array['business_name','contact_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'client_onboarding',
    'Client onboarding',
    'Client Lifecycle',
    'Welcome to Two Pencils Design Studio, {{business_name}}!',
    E'Hello {{contact_name}},\n\nWe are excited to kick off {{service}} with {{business_name}}.\n\nTo begin smoothly, please share your existing brand assets, points of contact and any reference links by replying to this email or messaging us on WhatsApp at https://wa.me/919962276768.\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design',
    array['business_name','contact_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'website_development',
    'Website development',
    'Service Outreach',
    'Modern website idea for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}} on your current web presence. {{suggested_solution}} can improve mobile usability, speed and enquiry conversions.\n\nPortfolio: https://two-pencils-website-portfolio.vercel.app/\n\nWould you like to discuss a small paid website upgrade?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'branding_outreach',
    'Branding',
    'Service Outreach',
    'Brand consistency idea for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. A cohesive visual system ({{suggested_solution}}) helps build immediate trust across digital and print touchpoints.\n\nDesign portfolio: https://twopencils.framer.website/\n\nWould you be open to a short chat about a focused branding project?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'seo_outreach',
    'SEO',
    'Service Outreach',
    'Search visibility observation for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}} affecting how {{business_name}} shows up in local searches in {{city}}. {{suggested_solution}} can strengthen organic discovery over time.\n\nWould you consider starting with a small paid SEO audit and fix sprint?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','city','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'digital_marketing_outreach',
    'Digital marketing',
    'Service Outreach',
    'Growth opportunity for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. Combining {{suggested_solution}} with structured enquiry tracking helps measure real return from every campaign.\n\nWould you be open to discussing a small paid pilot month?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'ai_automation_outreach',
    'AI automation',
    'Service Outreach',
    'Streamlining enquiries at {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. Simple enquiry and follow-up automation ({{suggested_solution}}) helps teams respond faster without missing leads.\n\nWould you be open to a quick call about a small paid automation setup?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  )
on conflict (organisation_id, key) do nothing;
