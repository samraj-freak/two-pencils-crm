import { notFound } from "next/navigation";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { formatDateIN, formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PublicQuotationSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!token || token.length < 8) {
    notFound();
  }

  const supabase = createAdminSupabase();
  if (!supabase) {
    notFound();
  }

  const { data: quotation } = await supabase
    .from("quotations")
    .select(
      "id, organisation_id, quotation_number, issue_date, valid_until, client_name, client_company, client_email, client_phone, client_address, title, description, scope_of_work, deliverables, subtotal, discount_type, discount_value, discount_amount, gst_enabled, gst_rate, gst_amount, grand_total, amount_in_words, payment_milestones, delivery_timeline, revision_policy, terms_and_conditions, template_style, share_expires_at"
    )
    .eq("share_token", token)
    .is("deleted_at", null)
    .maybeSingle();

  if (!quotation) {
    notFound();
  }

  if (quotation.share_expires_at && new Date(quotation.share_expires_at).getTime() < Date.now()) {
    notFound();
  }

  const [{ data: items }, { data: org }] = await Promise.all([
    supabase
      .from("quotation_items")
      .select("id, name, description, quantity, unit_label, unit_price, line_total, sort_order")
      .eq("quotation_id", quotation.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("organisations")
      .select(
        "name, tagline, email, phone, whatsapp, website, address, city, state, country, gstin, bank_name, bank_account_name, bank_account_number, bank_ifsc, upi_id, accent_color"
      )
      .eq("id", quotation.organisation_id)
      .maybeSingle(),
  ]);

  const accent = org?.accent_color || "#FF5C35";
  const milestones = Array.isArray(quotation.payment_milestones)
    ? (quotation.payment_milestones as Array<{ label?: string; percentage?: number; amount?: number }>)
    : [];
  const deliverables = Array.isArray(quotation.deliverables)
    ? (quotation.deliverables as string[])
    : [];

  return (
    <main className="min-h-screen bg-neutral-100 py-8 px-4 text-neutral-900">
      <div className="mx-auto max-w-4xl rounded-xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
        <div className="p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-neutral-200 pb-6">
            <div>
              <h1 className="text-xl font-bold tracking-tight">{org?.name || "Two Pencils Design Studio"}</h1>
              {org?.tagline && <p className="text-xs text-neutral-500 mt-0.5">{org.tagline}</p>}
              <p className="text-xs text-neutral-600 mt-2">
                {[org?.email, org?.phone, org?.website].filter(Boolean).join(" · ")}
              </p>
              {org?.gstin && <p className="text-xs text-neutral-500 mt-0.5">GSTIN: {org.gstin}</p>}
            </div>
            <div className="sm:text-right">
              <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: accent }}>
                Quotation
              </div>
              <div className="text-lg font-bold font-mono">{quotation.quotation_number}</div>
              <div className="text-xs text-neutral-500 mt-1">
                Issue Date: {formatDateIN(quotation.issue_date)}
              </div>
              {quotation.valid_until && (
                <div className="text-xs text-neutral-500">
                  Valid Until: {formatDateIN(quotation.valid_until)}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Prepared For</h2>
              <p className="text-sm font-semibold mt-1">{quotation.client_name}</p>
              {quotation.client_company && <p className="text-sm text-neutral-700">{quotation.client_company}</p>}
              {quotation.client_email && <p className="text-xs text-neutral-500 mt-0.5">{quotation.client_email}</p>}
              {quotation.client_phone && <p className="text-xs text-neutral-500">{quotation.client_phone}</p>}
              {quotation.client_address && <p className="text-xs text-neutral-500 mt-0.5">{quotation.client_address}</p>}
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Project</h2>
              <p className="text-sm font-semibold mt-1">{quotation.title}</p>
              {quotation.description && (
                <p className="text-xs text-neutral-600 mt-1 whitespace-pre-line">{quotation.description}</p>
              )}
            </div>
          </div>

          {quotation.scope_of_work && (
            <div className="rounded-lg bg-neutral-50 p-4 border border-neutral-200">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                Scope of Work
              </h3>
              <p className="text-sm text-neutral-700 whitespace-pre-line">{quotation.scope_of_work}</p>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wider text-neutral-500">
                  <th className="py-2.5 pr-3">#</th>
                  <th className="py-2.5 pr-3">Service / Item</th>
                  <th className="py-2.5 pr-3 text-right">Qty</th>
                  <th className="py-2.5 pr-3 text-right">Unit Price</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(items ?? []).map((item, idx) => (
                  <tr key={item.id} className="border-b border-neutral-100">
                    <td className="py-3 pr-3 text-neutral-500">{idx + 1}</td>
                    <td className="py-3 pr-3">
                      <div className="font-medium">{item.name}</div>
                      {item.description && <div className="text-xs text-neutral-500">{item.description}</div>}
                    </td>
                    <td className="py-3 pr-3 text-right whitespace-nowrap">
                      {item.quantity} {item.unit_label || "unit"}
                    </td>
                    <td className="py-3 pr-3 text-right whitespace-nowrap">{formatINR(Number(item.unit_price || 0))}</td>
                    <td className="py-3 text-right font-medium whitespace-nowrap">
                      {formatINR(Number(item.line_total || 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-end gap-1.5 text-sm">
            <div className="flex justify-between w-64">
              <span className="text-neutral-500">Subtotal</span>
              <span>{formatINR(Number(quotation.subtotal || 0))}</span>
            </div>
            {Number(quotation.discount_amount || 0) > 0 && (
              <div className="flex justify-between w-64 text-emerald-700">
                <span>Discount</span>
                <span>-{formatINR(Number(quotation.discount_amount || 0))}</span>
              </div>
            )}
            {quotation.gst_enabled && Number(quotation.gst_amount || 0) > 0 && (
              <div className="flex justify-between w-64">
                <span className="text-neutral-500">GST ({quotation.gst_rate}%)</span>
                <span>{formatINR(Number(quotation.gst_amount || 0))}</span>
              </div>
            )}
            <div className="flex justify-between w-64 border-t border-neutral-200 pt-2 text-base font-bold">
              <span>Grand Total</span>
              <span style={{ color: accent }}>{formatINR(Number(quotation.grand_total || 0))}</span>
            </div>
            {quotation.amount_in_words && (
              <p className="text-xs italic text-neutral-500 mt-1">
                Amount in words: {quotation.amount_in_words}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-neutral-200 pt-6 text-xs text-neutral-600">
            <div className="space-y-3">
              {milestones.length > 0 && (
                <div>
                  <h3 className="font-semibold text-neutral-900 mb-1">Payment Milestones</h3>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {milestones.map((m, i) => (
                      <li key={i}>
                        {m.label || `Milestone ${i + 1}`}: {m.percentage ?? 0}% ({formatINR(Number(m.amount || 0))})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {deliverables.length > 0 && (
                <div>
                  <h3 className="font-semibold text-neutral-900 mb-1">Deliverables</h3>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {deliverables.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {quotation.delivery_timeline && (
                <div>
                  <h3 className="font-semibold text-neutral-900 mb-1">Delivery Timeline</h3>
                  <p>{quotation.delivery_timeline}</p>
                </div>
              )}
              {quotation.revision_policy && (
                <div>
                  <h3 className="font-semibold text-neutral-900 mb-1">Revision Policy</h3>
                  <p>{quotation.revision_policy}</p>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {quotation.terms_and_conditions && (
                <div>
                  <h3 className="font-semibold text-neutral-900 mb-1">Terms &amp; Conditions</h3>
                  <p className="whitespace-pre-line">{quotation.terms_and_conditions}</p>
                </div>
              )}
              {(org?.bank_name || org?.upi_id) && (
                <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-200">
                  <h3 className="font-semibold text-neutral-900 mb-1">Payment Details</h3>
                  {org?.bank_name && <p>Bank: {org.bank_name}</p>}
                  {org?.bank_account_name && <p>Account Name: {org.bank_account_name}</p>}
                  {org?.bank_account_number && <p>Account No: {org.bank_account_number}</p>}
                  {org?.bank_ifsc && <p>IFSC: {org.bank_ifsc}</p>}
                  {org?.upi_id && <p>UPI ID: {org.upi_id}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
