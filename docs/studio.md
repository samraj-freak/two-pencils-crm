# Studio operations

Managers can open /studio for project costs, retainers, renewals, freelancer assignments, design review and client links. Use Link records to associate existing projects with clients, invoices with projects and expenses with projects. Avoid counting a fee in both project expenses and assignments. Marking a fee paid records a payment acknowledgement only.

Design links must be HTTPS and shared with the intended recipient by their storage provider. Release work after internal review. Clients can approve or request changes and must accept any additional fee. Extra charges are recorded for the next invoice. Client and quotation URLs are bearer links. Send them privately. They expire in seven days, and creating a new link revokes the previous link. Client links show all released work and issued invoices for that client. A valid sent quotation can be answered once. Edited quotations require a fresh link.

Monthly retainers create draft invoices only. Review tax, payment terms and any extra charges before issuing. The next billing date advances one month, clamped to the end of shorter months. Renewals within 30 days are highlighted in Studio. No client messages or money transfers are automated.

## Automation

The main branch workflow runs every 30 minutes, subject to GitHub scheduling. It uses GitHub OIDC for the production URL and repository, not stored database credentials. The production account is selected by its official Gmail integration. Keep the repository ID, workflow path and audience in sync when moving the repository. Manual runs are available under /monitor. Production needs the existing Supabase service role, encryption key and Google OAuth configuration. No new SQL migration is required.

Sheets reads the official sender queue and Reply CRM from the original snapshot or OUTREACH_SHEET_ID. It preserves contact restrictions and advanced CRM stages. Ambiguous matches require review. Gmail checks the previous 14 days and uses conservative text rules for classification. Review inferred labels. Calls and WhatsApp interactions are logged manually in /sales. Calendar mirrors upcoming CRM meetings privately into the primary Google calendar without invitations.

Website checks sample the homepage, contact page, blog index, sitemap, robots file, internal pages and three articles. Publication detection compares live blog links against the previous snapshot. Publish in the main CMS. Checks do not submit the contact form. Enable the Google Search Console API in the OAuth project and authorise read-only access on /monitor using the verified site account. Ranking compares the top 50 queries over two 28-day periods.

Run npm test for business rules and isolated portal tests. Run npm run build before deploying.
