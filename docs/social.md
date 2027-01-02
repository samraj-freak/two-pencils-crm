# Instagram and WhatsApp

Managers can open Cold DMs and check six sites per batch. Set SOCIAL_DISCOVERY=false on Vercel to disable scheduled scans through Studio sync. Discovery uses the lead website or a business email domain. It skips restricted leads, checks links on the public HTTPS homepage and ranks up to three suggestions. Match strength reflects name similarity, not verified ownership. Saving a suggestion updates the lead only. Failed sites become eligible the next day and successful sites after 30 days.

## Incoming enquiries

1. Apply supabase/migrations/0012_social_events.sql to the CRM Supabase project. Verify service role access. The table stores sender IDs and message text. Restrict access, set a retention policy and include it in your privacy notice.
2. Configure server-only META_ORGANISATION_ID, META_APP_SECRET, META_VERIFY_TOKEN and META_GRAPH_VERSION (a supported version in vNN.0 format). This endpoint binds one Meta app to one organisation.
3. For Instagram Login supply INSTAGRAM_ACCOUNT_ID and INSTAGRAM_ACCESS_TOKEN with instagram_business_basic and instagram_business_manage_messages. For WhatsApp Cloud API supply WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_API_TOKEN with messaging access.
4. Deploy, configure https://two-pencils-crm.vercel.app/api/webhooks/meta as the webhook URL with the matching verification token and subscribe the accounts to messages. Use the same app secret for both channels. Separate Meta apps require separate configuration.
5. Leave META_AUTO_REPLY unset. Verify signed inbound messages from test accounts appear under Cold DMs. Confirm an echo, status callback and duplicate do not create another message. Test opt-outs. Confirm company identity and contact details in the reply before activation.
6. Only when ready, set META_AUTO_REPLY=true and redeploy. This activates both configured channels. The exact keywords price, pricing, quote, portfolio, services, rates or design can receive a fixed acknowledgement within 15 minutes of the inbound message. Everything else requires manual handling. STOP suppresses future automation for the same platform sender. Instagram scoped IDs are not usernames. Review restrictions across channels manually.

Messages marked accepted are API acknowledgements, not proof of delivery. Check failed or claimed attempts in Meta before retrying manually. The inbox shows the latest 30 texts. No outbound cold campaigns, attachments, read receipts, background retries or automatic lead creation. Disable replies by removing META_AUTO_REPLY and redeploying.
