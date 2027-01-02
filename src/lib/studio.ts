export const steps = [
  "Draft",
  "Internal review",
  "Client review",
  "Approved",
  "Delivered",
] as const;
export function nextMonth(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(
    Date.UTC(y, m, Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())),
  )
    .toISOString()
    .slice(0, 10);
}
export function classify(subject: string, snippet: string, auto: string) {
  if (
    /^auto-/i.test(auto) ||
    /^(automatic reply|out of office|auto[- ]?reply)\b/i.test(subject)
  )
    return "automatic";
  const line = snippet
    .split(/(?:\bOn .{1,120} wrote:|-----Original Message-----|From:|>)/i)[0]
    .slice(0, 280);
  if (
    /\b(unsubscribe|remove me|stop emailing|do not (?:email|contact)|don't contact)\b/i.test(
      line,
    )
  )
    return "unsubscribed";
  if (
    /\b(not interested|no thanks|no thank you|not looking|please decline|not required)\b/i.test(
      line,
    )
  )
    return "negative_reply";
  if (
    /\b(i am interested|we are interested|i'm interested|we're interested|please (?:send|share) (?:a |your )?(?:quotation|quote|proposal|pricing|portfolio)|let's schedule)\b/i.test(
      line,
    )
  )
    return "positive_reply";
  return "replied";
}
export function suggestion(
  status: string,
  blocked: boolean,
  next: string | null,
  latest?: string,
) {
  if (
    blocked ||
    ["unsubscribed", "bounced", "negative_reply"].includes(latest || "")
  )
    return "On hold · no outreach";
  if (["won", "lost"].includes(status)) return "Closed";
  if (next) return "Review reminder · " + next.slice(0, 10);
  if (latest === "positive_reply" || status === "interested")
    return "Review interest and prepare a discovery call";
  if (latest === "replied" || status === "replied")
    return "Read reply before responding";
  if (status === "proposal_sent") return "Check proposal validity and decision";
  return status === "contacted"
    ? "Review delivery and timing before following up"
    : "Verify the contact and service need";
}
export function extractPostLinks(html: string) {
  return [
    ...new Set(
      Array.from(
        html.matchAll(
          /href=["'](?:https:\/\/www\.twopencils\.design)?\/blog\/([a-z0-9_-]+)\/?["']/gi,
        ),
        (m) => m[1],
      ),
    ),
  ];
}
export function advance(stage: string, action: string) {
  if (stage === "Client review" && action === "revise") return "Draft";
  if (stage === "Client review" && action === "approve") return "Approved";
  if (
    action === "advance" &&
    ["Draft", "Internal review", "Approved"].includes(stage)
  )
    return steps[steps.indexOf(stage as (typeof steps)[number]) + 1];
  throw Error("Invalid review transition");
}
export function profit(
  collected: number,
  expenses: number,
  fees: number,
  hours: number,
  rate: number,
) {
  return collected - expenses - fees - hours * rate;
}
