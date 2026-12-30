import test from "node:test";
import assert from "node:assert/strict";
import {
  amountToIndianWords,
  buildWhatsAppLink,
  calculateAnalyticsRates,
  calculateDocumentTotals,
  calculateInvoiceStatus,
  calculateLeadScore,
  findDuplicateMatches,
  normaliseDomain,
  normaliseEmail,
  normalisePhone,
  renderTemplate,
} from "../src/lib/domain.ts";
import { validateAuditUrl } from "../src/lib/security.ts";

test("normaliseEmail handles Gmail dots and plus tags", () => {
  assert.equal(normaliseEmail("Nithya.S+crm@gmail.com"), "nithyas@gmail.com");
  assert.equal(normaliseEmail("  Contact@TwoPencils.Design "), "contact@twopencils.design");
  assert.equal(normaliseEmail("invalid"), null);
});

test("normalisePhone strips +91 and leading zero", () => {
  assert.equal(normalisePhone("+91 99622 76768"), "9962276768");
  assert.equal(normalisePhone("09962276768"), "9962276768");
  assert.equal(normalisePhone("123"), null);
});

test("normaliseDomain strips www and rejects social/generic domains", () => {
  assert.equal(normaliseDomain("https://www.twopencils.design/about"), "twopencils.design");
  assert.equal(normaliseDomain("https://instagram.com/twopencils"), null);
  assert.equal(normaliseDomain("https://wa.me/919962276768"), null);
});

test("findDuplicateMatches detects email, phone, and domain overlaps", () => {
  const existing = [
    {
      id: "1",
      business_name: "Alpha Dental",
      normalised_email: "info@alphadental.in",
      normalised_phone: "9876543210",
      normalised_domain: "alphadental.in",
    },
  ];
  const matches = findDuplicateMatches(
    { email: "INFO@alphadental.in", phone: "+91 98765 43210", website: "www.alphadental.in" },
    existing
  );
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].matchedBy, ["email", "phone", "domain"]);
});

test("amountToIndianWords formats Indian numbering accurately", () => {
  assert.equal(amountToIndianWords(0), "Zero Rupees Only");
  assert.equal(amountToIndianWords(24999), "Rupees Twenty Four Thousand Nine Hundred Ninety Nine Only");
  assert.equal(amountToIndianWords(125000.5), "Rupees One Lakh Twenty Five Thousand and Fifty Paise Only");
  assert.equal(amountToIndianWords(10000000), "Rupees One Crore Only");
});

test("calculateDocumentTotals handles discount and optional GST", () => {
  const noGst = calculateDocumentTotals({
    items: [{ quantity: 1, unit_price: 18000 }, { quantity: 2, unit_price: 650 }],
    discountType: "flat",
    discountValue: 300,
    gstEnabled: false,
  });
  assert.equal(noGst.subtotal, 19300);
  assert.equal(noGst.discountAmount, 300);
  assert.equal(noGst.gstAmount, 0);
  assert.equal(noGst.grandTotal, 19000);

  const withGst = calculateDocumentTotals({
    items: [{ quantity: 1, unit_price: 10000 }],
    discountType: "percent",
    discountValue: 10,
    gstEnabled: true,
    gstRate: 18,
  });
  assert.equal(withGst.taxableAmount, 9000);
  assert.equal(withGst.gstAmount, 1620);
  assert.equal(withGst.grandTotal, 10620);
});

test("calculateInvoiceStatus supports partial payment, paid, and overdue", () => {
  assert.equal(
    calculateInvoiceStatus({ grandTotal: 10000, paidAmount: 5000, dueDate: "2099-01-01", currentStatus: "sent" }).status,
    "partially_paid"
  );
  assert.equal(
    calculateInvoiceStatus({ grandTotal: 10000, paidAmount: 10000, dueDate: "2020-01-01", currentStatus: "sent" }).status,
    "paid"
  );
  assert.equal(
    calculateInvoiceStatus({ grandTotal: 10000, paidAmount: 0, dueDate: "2020-01-01", currentStatus: "sent" }).status,
    "overdue"
  );
});

test("calculateLeadScore computes rubric and disclaimer transparently", () => {
  const hot = calculateLeadScore({
    service_requirement: "Business Website and SEO",
    opportunities: ["Outdated website", "New branch opening"],
    contact_person: "Dr. Priya",
    designation: "Founder & Chief Dentist",
    business_email: "priya@clinic.in",
    email_verification_status: "verified",
    estimated_value: 25000,
    industry: "Dental clinics",
    status: "interested",
  });
  assert.equal(hot.totalScore, 100);
  assert.equal(hot.tier, "hot");
  assert.match(hot.disclaimer, /not a guaranteed probability/i);
});

test("calculateAnalyticsRates handles zero denominators safely", () => {
  const zero = calculateAnalyticsRates({
    uniqueContacted: 0,
    uniquePositiveReplies: 0,
    uniqueMeetingsBooked: 0,
    wonClients: 0,
    quotationsSent: 0,
    quotationsAccepted: 0,
  });
  assert.equal(zero.positiveReplyRate, null);
  assert.equal(zero.clientConversionRate, null);
  assert.equal(zero.quotationAcceptanceRate, null);
  assert.equal(zero.insufficientContactData, true);
});

test("renderTemplate and buildWhatsAppLink format cleanly", () => {
  assert.equal(renderTemplate("Hi {{business_name}} in {{city}}", { business_name: "Studio X", city: "Chennai" }), "Hi Studio X in Chennai");
  assert.equal(buildWhatsAppLink("+91 9962276768", "Hello"), "https://wa.me/919962276768?text=Hello");
});

test("validateAuditUrl blocks SSRF private/internal addresses and allows valid public domains", () => {
  assert.equal(validateAuditUrl("http://localhost:3000").ok, false);
  assert.equal(validateAuditUrl("http://127.0.0.1/admin").ok, false);
  assert.equal(validateAuditUrl("http://[::1]/").ok, false);
  assert.equal(validateAuditUrl("http://[::ffff:127.0.0.1]/").ok, false);
  assert.equal(validateAuditUrl("http://[::ffff:10.0.0.1]/").ok, false);
  assert.equal(validateAuditUrl("http://[fc00::1]/").ok, false);
  assert.equal(validateAuditUrl("http://[fe80::1]/").ok, false);
  assert.equal(validateAuditUrl("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validateAuditUrl("http://10.0.0.5").ok, false);
  assert.equal(validateAuditUrl("http://192.168.1.1").ok, false);
  assert.equal(validateAuditUrl("http://172.16.0.1").ok, false);
  assert.equal(validateAuditUrl("ftp://example.com").ok, false);
  assert.equal(validateAuditUrl("https://www.twopencils.design").ok, true);
  assert.equal(validateAuditUrl("https://fca.com").ok, true);
  assert.equal(validateAuditUrl("https://fckeditor.net").ok, true);
});
