import test from "node:test";
import assert from "node:assert/strict";
import {
  nextMonth,
  profit,
  advance,
  extractPostLinks,
  classify,
  suggestion,
} from "../src/lib/studio.ts";

test("recurring billing clamps month end to the correct calendar day", () => {
  assert.equal(nextMonth("2028-01-31"), "2028-02-29");
  assert.equal(nextMonth("2026-12-31"), "2027-01-31");
});
test("creative approval must go through client review", () => {
  assert.equal(advance("Draft", "advance"), "Internal review");
  assert.equal(advance("Internal review", "advance"), "Client review");
  assert.equal(advance("Client review", "revise"), "Draft");
  assert.throws(() => advance("Client review", "advance"));
  assert.throws(() => advance("Draft", "approve"));
  assert.equal(advance("Client review", "approve"), "Approved");
  assert.equal(advance("Approved", "advance"), "Delivered");
});
test("profit subtracts all tracked costs including unpaid commitments", () => {
  assert.equal(profit(1200, 300, 250, 2, 100), 450);
  assert.equal(profit(0, 0, 150, 1, 50), -200);
});
test("reply classifications prioritise opt outs, automatic notices and refusals", () => {
  assert.equal(
    classify("Re: design", "I am interested. Please unsubscribe", ""),
    "unsubscribed",
  );
  assert.equal(
    classify("Out of office", "Please send a quote", ""),
    "automatic",
  );
  assert.equal(
    classify("Re: design", "I am interested", "auto-replied"),
    "automatic",
  );
  assert.equal(
    classify("Re: design", "No thanks, not interested", ""),
    "negative_reply",
  );
  assert.equal(
    classify("Re: design", "Please share your portfolio", ""),
    "positive_reply",
  );
  assert.equal(
    classify(
      "Re: design",
      "Received. On Wed, Example wrote: Please send a quote",
      "",
    ),
    "replied",
  );
});
test("holds and negative replies always override next steps", () => {
  for (const [hold, reply] of [
    [true, "positive_reply"],
    [false, "negative_reply"],
    [false, "unsubscribed"],
    [false, "bounced"],
  ] as const)
    assert.match(
      suggestion("interested", hold, "2027-01-10", reply),
      /no outreach/,
    );
});
test("website monitor deduplicates article links and ignores unrelated domains", () => {
  assert.deepEqual(
    extractPostLinks(
      '<a href="/blog/new-post"> <a href="https://www.twopencils.design/blog/new-post/"> <a href="https://other.test/blog/foo"> <a href="/admin">',
    ),
    ["new-post"],
  );
});
