import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyEmailMessage,
  DEFAULT_WARMUP_RULES,
  EXCLUDED_CAMPAIGN_TYPES,
  normaliseWarmupRules,
} from "../src/lib/email-classifier.ts";
import { toISTDateKey } from "../src/lib/utils.ts";

test("unmatched outgoing Gmail messages never default to direct_cold", () => {
  const res = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "random-person@example.org",
      subject: "Quick question",
    },
    DEFAULT_WARMUP_RULES,
    {}
  );
  assert.equal(res.campaignType, "unclassified");
  assert.equal(res.isExcluded, true);
  assert.equal(EXCLUDED_CAMPAIGN_TYPES.has(res.campaignType), true);
});

test("warm-up exclusion detects labels, emails, domains, and subject patterns without falsely flagging unmatched emails", () => {
  const rules = normaliseWarmupRules({
    excludedEmails: ["pool@warmy.io"],
    excludedDomains: ["lemwarm.com"],
    excludedLabels: ["warm-up", "warmup"],
    subjectPatterns: ["[warm]"],
  });

  const byLabel = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "user@gmail.com",
      subject: "Hello",
      gmailLabels: ["SENT", "warm-up"],
    },
    rules
  );
  assert.equal(byLabel.campaignType, "warm_up");
  assert.equal(byLabel.isExcluded, true);

  const byEmail = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "pool@warmy.io",
      subject: "Checking in",
    },
    rules
  );
  assert.equal(byEmail.campaignType, "warm_up");

  const byDomain = classifyEmailMessage(
    {
      direction: "inbound",
      fromEmail: "hello@lemwarm.com",
      toEmail: "contact@twopencils.design",
      subject: "Re: Coffee",
    },
    rules
  );
  assert.equal(byDomain.campaignType, "warm_up");

  const bySubject = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "someone@example.com",
      subject: "[warm] Project check-in",
    },
    rules
  );
  assert.equal(bySubject.campaignType, "warm_up");
});

test("matched leads and Google Sheet segments classify into direct_cold, white_label, and follow_up", () => {
  const direct = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "dr.smith@clinic.in",
      subject: "Website ideas for Clinic",
    },
    DEFAULT_WARMUP_RULES,
    { lead: { id: "lead-1", is_white_label: false } }
  );
  assert.equal(direct.campaignType, "direct_cold");
  assert.equal(direct.isExcluded, false);

  const followUp = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "dr.smith@clinic.in",
      subject: "Re: Website ideas for Clinic",
    },
    DEFAULT_WARMUP_RULES,
    { lead: { id: "lead-1", is_white_label: false }, hasPriorOutboundToLead: true }
  );
  assert.equal(followUp.campaignType, "follow_up");
  assert.equal(followUp.isExcluded, false);

  const whiteLabel = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "founder@agency.co",
      subject: "Design overflow partner",
    },
    DEFAULT_WARMUP_RULES,
    { sheetSegment: "white_label" }
  );
  assert.equal(whiteLabel.campaignType, "white_label");
  assert.equal(whiteLabel.isExcluded, false);
});

test("internal, transactional, and client emails are excluded from outreach metrics", () => {
  const internal = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "samraj@twopencils.design",
      subject: "Internal review",
    },
    DEFAULT_WARMUP_RULES
  );
  assert.equal(internal.campaignType, "internal_communication");
  assert.equal(internal.isExcluded, true);

  const transactional = classifyEmailMessage(
    {
      direction: "inbound",
      fromEmail: "noreply@supabase.com",
      toEmail: "contact@twopencils.design",
      subject: "Project alert",
    },
    DEFAULT_WARMUP_RULES
  );
  assert.equal(transactional.campaignType, "transactional");
  assert.equal(transactional.isExcluded, true);

  const client = classifyEmailMessage(
    {
      direction: "outbound",
      fromEmail: "contact@twopencils.design",
      toEmail: "ceo@activeclient.com",
      subject: "Monthly report",
    },
    DEFAULT_WARMUP_RULES,
    { isClientEmail: true }
  );
  assert.equal(client.campaignType, "client_communication");
  assert.equal(client.isExcluded, true);
});

test("toISTDateKey uses Asia/Kolkata timezone consistently across midnight UTC", () => {
  // 2027-01-01T20:00:00Z is 2027-01-02 01:30:00 IST (+05:30)
  const key = toISTDateKey("2027-01-01T20:00:00Z");
  assert.equal(key, "2027-01-02");
});
