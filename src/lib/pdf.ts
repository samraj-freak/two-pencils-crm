"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from "docx";
import { BUSINESS_INFO, DEFAULT_TERMS_AND_CONDITIONS } from "./constants";
import { formatDateIN } from "./utils";
import type { Invoice, Organisation, Quotation } from "./types";

// jsPDF's built-in Helvetica (WinAnsi) lacks the Unicode Rupee glyph (₹, U+20B9)
// and falls back to corrupt spacing + "¹". Always format PDF amounts in pure ASCII "Rs. ".
function formatPDFINR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return "Rs. 0";
  const decimals = Number.isInteger(num) ? 0 : 2;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
  return `Rs. ${formatted}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [255, 92, 53];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function addPageFooters(doc: jsPDF, orgName: string, brandRgb: [number, number, number]) {
  const pageCount = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(230, 230, 235);
    doc.line(14, h - 14, w - 14, h - 14);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 130);
    doc.text(
      `${orgName}  •  ${BUSINESS_INFO.email}  •  ${BUSINESS_INFO.website}`,
      14,
      h - 9
    );
    doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
    doc.text(`Page ${i} of ${pageCount}`, w - 14, h - 9, { align: "right" });
  }
}

export async function exportQuotationPDF(q: Quotation, org?: Partial<Organisation>) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  const orgName = org?.name || BUSINESS_INFO.name;
  const brandColor = org?.brand_color || BUSINESS_INFO.brandColor;
  const brandRgb = hexToRgb(brandColor);

  // Header styled by selected template
  if (q.template_style === "modern_agency") {
    doc.setFillColor(17, 17, 17);
    doc.rect(0, 0, w, 34, "F");
    doc.setFillColor(brandRgb[0], brandRgb[1], brandRgb[2]);
    doc.rect(0, 34, w, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(orgName, 14, 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(210, 210, 215);
    doc.text(`${org?.email || BUSINESS_INFO.email}  |  ${org?.phone || BUSINESS_INFO.phone}`, 14, 23);
    doc.text(org?.website || BUSINESS_INFO.website, 14, 28);

    doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("QUOTATION", w - 14, 16, { align: "right" });
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9.5);
    doc.text(q.quotation_number, w - 14, 23, { align: "right" });
  } else if (q.template_style === "premium_creative") {
    doc.setFillColor(brandRgb[0], brandRgb[1], brandRgb[2]);
    doc.rect(0, 0, 8, 297, "F");
    doc.setTextColor(17, 17, 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text(orgName, 16, 20);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 110);
    doc.text(`${org?.email || BUSINESS_INFO.email} • ${org?.phone || BUSINESS_INFO.phone}`, 16, 26);
    doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("PROPOSAL / QUOTATION", w - 14, 20, { align: "right" });
    doc.setTextColor(60, 60, 70);
    doc.setFontSize(9.5);
    doc.text(q.quotation_number, w - 14, 26, { align: "right" });
  } else {
    // minimal_corporate
    doc.setTextColor(17, 17, 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text(orgName, 14, 18);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90, 90, 100);
    doc.text(`${org?.email || BUSINESS_INFO.email} • ${org?.phone || BUSINESS_INFO.phone}`, 14, 24);
    doc.setTextColor(17, 17, 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("QUOTATION", w - 14, 18, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(q.quotation_number, w - 14, 24, { align: "right" });
    doc.setDrawColor(210, 210, 215);
    doc.line(14, 30, w - 14, 30);
  }

  let y = 44;
  // Recipient + Metadata row
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 120);
  doc.text("PREPARED FOR", 14, y);
  doc.text("QUOTATION DETAILS", w - 70, y);

  y += 5;
  doc.setTextColor(17, 17, 17);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(q.recipient_company || q.recipient_name, 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Issue Date: ${formatDateIN(q.issue_date)}`, w - 70, y);
  y += 5;
  if (q.recipient_company) {
    doc.text(q.recipient_name, 14, y);
  }
  doc.text(`Valid Until: ${formatDateIN(q.valid_until)}`, w - 70, y);
  y += 5;
  if (q.recipient_email) doc.text(q.recipient_email, 14, y);
  if (q.recipient_phone) {
    y += 5;
    doc.text(q.recipient_phone, 14, y);
  }
  if (q.recipient_address) {
    y += 5;
    const addrLines = doc.splitTextToSize(q.recipient_address, 95);
    doc.text(addrLines, 14, y);
    y += addrLines.length * 4.5;
  } else {
    y += 6;
  }

  // Project Title & Description
  y += 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(17, 17, 17);
  doc.text(q.title, 14, y);
  y += 5.5;
  if (q.description) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(70, 70, 80);
    const lines = doc.splitTextToSize(q.description, w - 28);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 3;
  }

  // Line items table
  const items = q.items ?? [];
  autoTable(doc, {
    startY: y,
    head: [["#", "Service / Item", "Qty", "Unit Price", "Amount"]],
    body: items.map((item, idx) => [
      String(idx + 1),
      `${item.title}${item.description ? `\n${item.description}` : ""}`,
      `${item.quantity} ${item.unit_label || ""}`.trim(),
      formatPDFINR(item.unit_price),
      formatPDFINR(item.line_total),
    ]),
    theme: "grid",
    headStyles: { fillColor: brandRgb, textColor: 255, fontSize: 9, halign: "left" },
    bodyStyles: { fontSize: 8.8, textColor: [30, 30, 35], cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      2: { cellWidth: 22, halign: "right" },
      3: { cellWidth: 34, halign: "right" },
      4: { cellWidth: 36, halign: "right" },
    },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index >= 2) {
        data.cell.styles.halign = "right";
      } else if (data.section === "head" && data.column.index === 0) {
        data.cell.styles.halign = "center";
      }
    },
    margin: { left: 14, right: 14, bottom: 20 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 30) + 8;

  if (y > 225) {
    doc.addPage();
    y = 20;
  }

  // Totals box
  const tx = w - 92;
  doc.setFontSize(9);
  doc.setTextColor(70, 70, 80);
  doc.text("Subtotal", tx, y);
  doc.text(formatPDFINR(q.subtotal), w - 14, y, { align: "right" });
  y += 5.5;
  if (Number(q.discount_amount) > 0) {
    doc.text("Discount", tx, y);
    doc.text(`- ${formatPDFINR(q.discount_amount)}`, w - 14, y, { align: "right" });
    y += 5.5;
  }
  if (q.gst_enabled && Number(q.gst_amount) > 0) {
    doc.text(`GST (${q.gst_rate}%)`, tx, y);
    doc.text(formatPDFINR(q.gst_amount), w - 14, y, { align: "right" });
    y += 5.5;
  }
  doc.setFillColor(245, 245, 248);
  doc.rect(tx - 3, y - 4, 81, 8.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(17, 17, 17);
  doc.text("Grand Total", tx, y + 1.8);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text(formatPDFINR(q.grand_total), w - 14, y + 1.8, { align: "right" });
  y += 10;

  if (q.amount_in_words) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 90);
    const wordLines = doc.splitTextToSize(`Amount in words: ${q.amount_in_words}`, w - 28);
    doc.text(wordLines, 14, y);
    y += wordLines.length * 4.2 + 4;
  }

  // Scope & Deliverables
  const addSection = (title: string, body: string) => {
    if (!body.trim()) return;
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(17, 17, 17);
    doc.text(title, 14, y);
    y += 4.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(70, 70, 80);
    const lines = doc.splitTextToSize(body, w - 28);
    doc.text(lines, 14, y);
    y += lines.length * 4 + 4;
  };

  if (q.scope_of_work) addSection("Scope of Work", q.scope_of_work);
  if (q.deliverables?.length) addSection("Deliverables", q.deliverables.map((d) => `• ${d}`).join("\n"));
  if (q.payment_milestones?.length) {
    addSection(
      "Payment Milestones",
      q.payment_milestones
        .map((m) => `- ${m.label}: ${m.percent}% (${formatPDFINR((q.grand_total * m.percent) / 100)})`)
        .join("\n")
    );
  }
  if (q.delivery_timeline) addSection("Delivery Timeline", q.delivery_timeline);
  if (q.revision_policy) addSection("Revision Policy", q.revision_policy);
  addSection("Terms & Conditions", q.terms_and_conditions || DEFAULT_TERMS_AND_CONDITIONS);

  // Bank details + optional UPI QR (only shown when actually configured in Settings)
  const hasBank = Boolean(q.include_bank_details && org?.bank_account_number);
  const hasUpi = Boolean(q.include_upi_qr && org?.upi_id);
  if (hasBank || hasUpi) {
    if (y > 235) {
      doc.addPage();
      y = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(17, 17, 17);
    doc.text("Payment Details", 14, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(70, 70, 80);
    if (hasBank && org) {
      doc.text(`Account Name: ${org.bank_account_name || orgName}`, 14, y);
      y += 4.2;
      doc.text(`Bank: ${org.bank_name || "-"}  |  IFSC: ${org.bank_ifsc || "-"}`, 14, y);
      y += 4.2;
      doc.text(`Account No.: ${org.bank_account_number}`, 14, y);
      y += 4.2;
    }
    if (hasUpi && org?.upi_id) {
      const upiUri = `upi://pay?pa=${encodeURIComponent(org.upi_id)}&pn=${encodeURIComponent(orgName)}&am=${q.grand_total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(q.quotation_number)}`;
      const qrData = await QRCode.toDataURL(upiUri, { width: 180, margin: 1 });
      doc.addImage(qrData, "PNG", w - 42, y - 14, 26, 26);
      doc.setFontSize(7.5);
      doc.text(`UPI: ${org.upi_id}`, w - 29, y + 15, { align: "center" });
    }
    y += 10;
  }

  // Signatory (no horizontal signature line)
  if (y > 260) {
    doc.addPage();
    y = 20;
  }
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(17, 17, 17);
  doc.text(q.signatory_name || BUSINESS_INFO.founder, 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 110);
  doc.text(q.signatory_title || `Founder, ${orgName}`, 14, y + 4.5);

  addPageFooters(doc, orgName, brandRgb);
  doc.save(`${q.quotation_number}.pdf`);
}

export async function exportInvoicePDF(inv: Invoice, org?: Partial<Organisation>) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  const orgName = org?.name || BUSINESS_INFO.name;
  const brandRgb = hexToRgb(org?.brand_color || BUSINESS_INFO.brandColor);

  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, w, 32, "F");
  doc.setFillColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.rect(0, 32, w, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(orgName, 14, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(210, 210, 215);
  doc.text(`${org?.email || BUSINESS_INFO.email}  |  ${org?.phone || BUSINESS_INFO.phone}`, 14, 22);
  if (inv.gst_enabled && org?.gstin) {
    doc.text(`GSTIN: ${org.gstin}`, 14, 27);
  }

  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(inv.gst_enabled ? "TAX INVOICE" : "INVOICE", w - 14, 15, { align: "right" });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.text(inv.invoice_number, w - 14, 22, { align: "right" });

  let y = 44;
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 120);
  doc.text("BILL TO", 14, y);
  doc.text("INVOICE INFO", w - 70, y);
  y += 5;
  doc.setTextColor(17, 17, 17);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(inv.recipient_company || inv.recipient_name, 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Issue Date: ${formatDateIN(inv.issue_date)}`, w - 70, y);
  y += 5;
  if (inv.recipient_email) doc.text(inv.recipient_email, 14, y);
  doc.text(`Due Date: ${formatDateIN(inv.due_date)}`, w - 70, y);
  y += 5;
  if (inv.recipient_phone) doc.text(inv.recipient_phone, 14, y);
  doc.text(`Type: ${inv.invoice_type.toUpperCase()}`, w - 70, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    head: [["#", "Description", "Qty", "Rate", "Amount"]],
    body: (inv.items ?? []).map((item, idx) => [
      String(idx + 1),
      `${item.title}${item.description ? `\n${item.description}` : ""}`,
      String(item.quantity),
      formatPDFINR(item.unit_price),
      formatPDFINR(item.line_total),
    ]),
    theme: "grid",
    headStyles: { fillColor: brandRgb, textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.8 },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      2: { cellWidth: 18, halign: "right" },
      3: { cellWidth: 34, halign: "right" },
      4: { cellWidth: 36, halign: "right" },
    },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index >= 2) {
        data.cell.styles.halign = "right";
      } else if (data.section === "head" && data.column.index === 0) {
        data.cell.styles.halign = "center";
      }
    },
    margin: { left: 14, right: 14, bottom: 20 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 30) + 8;
  const tx = w - 92;
  doc.setFontSize(9);
  doc.text("Subtotal", tx, y);
  doc.text(formatPDFINR(inv.subtotal), w - 14, y, { align: "right" });
  y += 5.5;
  if (inv.discount_amount > 0) {
    doc.text("Discount", tx, y);
    doc.text(`- ${formatPDFINR(inv.discount_amount)}`, w - 14, y, { align: "right" });
    y += 5.5;
  }
  if (inv.gst_enabled && inv.gst_amount > 0) {
    doc.text(`GST (${inv.gst_rate}%)`, tx, y);
    doc.text(formatPDFINR(inv.gst_amount), w - 14, y, { align: "right" });
    y += 5.5;
  }
  doc.setFont("helvetica", "bold");
  doc.text("Grand Total", tx, y);
  doc.text(formatPDFINR(inv.grand_total), w - 14, y, { align: "right" });
  y += 5.5;
  doc.setFont("helvetica", "normal");
  doc.text("Paid Amount", tx, y);
  doc.text(formatPDFINR(inv.paid_amount), w - 14, y, { align: "right" });
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text("Balance Due", tx, y);
  doc.text(formatPDFINR(inv.balance_due), w - 14, y, { align: "right" });
  doc.setTextColor(17, 17, 17);
  y += 10;

  if (inv.include_upi_qr && org?.upi_id && inv.balance_due > 0) {
    const upiUri = `upi://pay?pa=${encodeURIComponent(org.upi_id)}&pn=${encodeURIComponent(orgName)}&am=${inv.balance_due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(inv.invoice_number)}`;
    const qrData = await QRCode.toDataURL(upiUri, { width: 180, margin: 1 });
    doc.addImage(qrData, "PNG", 14, y, 28, 28);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Scan to pay via UPI (${org.upi_id})`, 46, y + 12);
    doc.text(`Reference: ${inv.invoice_number}`, 46, y + 17);
    y += 34;
  }

  // Terms & Conditions on invoice PDF
  if (y > 240) {
    doc.addPage();
    y = 20;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(17, 17, 17);
  doc.text("Terms & Conditions", 14, y);
  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(70, 70, 80);
  const invTermsLines = doc.splitTextToSize(inv.terms_and_conditions || DEFAULT_TERMS_AND_CONDITIONS, w - 28);
  doc.text(invTermsLines, 14, y);

  addPageFooters(doc, orgName, brandRgb);
  doc.save(`${inv.invoice_number}.pdf`);
}

export function exportReceiptPDF(
  receipt: {
    receipt_number: string;
    invoice_number: string;
    recipient_name: string;
    amount: number;
    amount_in_words: string;
    payment_date: string;
    payment_method: string;
    reference_number?: string | null;
    notes?: string | null;
  },
  org?: Partial<Organisation>
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  const orgName = org?.name || BUSINESS_INFO.name;
  const brandRgb = hexToRgb(org?.brand_color || BUSINESS_INFO.brandColor);

  doc.setFillColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.rect(0, 0, w, 6, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(17, 17, 17);
  doc.text(orgName, 14, 22);
  doc.setFontSize(12);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.text("PAYMENT RECEIPT", w - 14, 22, { align: "right" });

  autoTable(doc, {
    startY: 36,
    body: [
      ["Receipt Number", receipt.receipt_number],
      ["Invoice Reference", receipt.invoice_number],
      ["Received From", receipt.recipient_name],
      ["Payment Date", formatDateIN(receipt.payment_date)],
      ["Payment Method", receipt.payment_method.replaceAll("_", " ").toUpperCase()],
      ["Transaction Reference", receipt.reference_number || "—"],
      ["Amount Received", formatPDFINR(receipt.amount)],
      ["Amount in Words", receipt.amount_in_words],
      ["Notes", receipt.notes || "—"],
    ],
    theme: "striped",
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 60 } },
    margin: { left: 14, right: 14 },
  });

  addPageFooters(doc, orgName, brandRgb);
  doc.save(`${receipt.receipt_number}.pdf`);
}

export function exportLetterheadPDF(letter: {
  reference_number: string;
  issue_date: string;
  recipient_name?: string;
  recipient_company?: string;
  recipient_address?: string;
  subject: string;
  plainTextBody: string;
  signatory_name: string;
  signatory_title: string;
  org?: Partial<Organisation>;
}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  const orgName = letter.org?.name || BUSINESS_INFO.name;
  const brandRgb = hexToRgb(letter.org?.brand_color || BUSINESS_INFO.brandColor);

  doc.setFillColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.rect(0, 0, w, 5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(17, 17, 17);
  doc.text(orgName, 14, 19);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 100, 110);
  doc.text(
    `${letter.org?.email || BUSINESS_INFO.email}  •  ${letter.org?.phone || BUSINESS_INFO.phone}  •  ${letter.org?.website || BUSINESS_INFO.website}`,
    14,
    25
  );
  doc.setDrawColor(225, 225, 230);
  doc.line(14, 30, w - 14, 30);

  let y = 40;
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 70);
  doc.text(`Ref: ${letter.reference_number}`, 14, y);
  doc.text(`Date: ${formatDateIN(letter.issue_date)}`, w - 14, y, { align: "right" });
  y += 10;

  if (letter.recipient_name || letter.recipient_company) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(17, 17, 17);
    doc.text(letter.recipient_name || letter.recipient_company || "", 14, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    if (letter.recipient_company && letter.recipient_name) {
      doc.text(letter.recipient_company, 14, y);
      y += 5;
    }
    if (letter.recipient_address) {
      const addr = doc.splitTextToSize(letter.recipient_address, 110);
      doc.text(addr, 14, y);
      y += addr.length * 4.5;
    }
    y += 5;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(17, 17, 17);
  doc.text(`Subject: ${letter.subject}`, 14, y);
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(40, 40, 48);
  const bodyLines = doc.splitTextToSize(letter.plainTextBody.replaceAll("₹", "Rs. "), w - 28);
  for (const line of bodyLines) {
    if (y > 265) {
      doc.addPage();
      y = 22;
    }
    doc.text(line, 14, y);
    y += 5.2;
  }

  y += 16;
  if (y > 260) {
    doc.addPage();
    y = 25;
  }
  doc.setFont("helvetica", "bold");
  doc.text(letter.signatory_name, 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 100, 110);
  doc.text(letter.signatory_title, 14, y + 4.8);

  addPageFooters(doc, orgName, brandRgb);
  doc.save(`${letter.reference_number}.pdf`);
}

export async function exportLetterheadDOCX(letter: {
  reference_number: string;
  issue_date: string;
  recipient_name?: string;
  recipient_company?: string;
  recipient_address?: string;
  subject: string;
  plainTextBody: string;
  signatory_name: string;
  signatory_title: string;
  orgName?: string;
}) {
  const orgName = letter.orgName || BUSINESS_INFO.name;
  const paragraphs = [
    new Paragraph({
      text: orgName,
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${BUSINESS_INFO.email}  •  ${BUSINESS_INFO.phone}  •  ${BUSINESS_INFO.website}`,
          size: 18,
          color: "666666",
        }),
      ],
    }),
    new Paragraph({ text: "" }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [new TextRun({ text: `Ref: ${letter.reference_number}   |   Date: ${formatDateIN(letter.issue_date)}`, size: 20 })],
    }),
    new Paragraph({ text: "" }),
    ...(letter.recipient_name ? [new Paragraph({ children: [new TextRun({ text: letter.recipient_name, bold: true })] })] : []),
    ...(letter.recipient_company ? [new Paragraph({ text: letter.recipient_company })] : []),
    ...(letter.recipient_address ? [new Paragraph({ text: letter.recipient_address })] : []),
    new Paragraph({ text: "" }),
    new Paragraph({
      children: [new TextRun({ text: `Subject: ${letter.subject}`, bold: true, size: 22 })],
    }),
    new Paragraph({ text: "" }),
    ...letter.plainTextBody.split(/\n+/).map((line) => new Paragraph({ text: line, spacing: { after: 140 } })),
    new Paragraph({ text: "" }),
    new Paragraph({ children: [new TextRun({ text: letter.signatory_name, bold: true })] }),
    new Paragraph({ children: [new TextRun({ text: letter.signatory_title, color: "666666" })] }),
  ];

  const doc = new Document({ sections: [{ children: paragraphs }] });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${letter.reference_number}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportWebsiteAuditPDF(audit: {
  url: string;
  audit_score: number;
  summary: string;
  checks: Array<{ name: string; status: string; evidence: string; impact?: string }>;
  recommended_services: string[];
  unavailable_checks: string[];
  audited_at: string;
}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const brandRgb = hexToRgb(BUSINESS_INFO.brandColor);
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, w, 30, "F");
  doc.setFillColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.rect(0, 30, w, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Website Audit Report", 14, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`${BUSINESS_INFO.name}  •  ${formatDateIN(audit.audited_at)}`, 14, 22);
  doc.setTextColor(brandRgb[0], brandRgb[1], brandRgb[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text(`${audit.audit_score}/100`, w - 14, 19, { align: "right" });

  let y = 40;
  doc.setTextColor(17, 17, 17);
  doc.setFontSize(10);
  doc.text(`Target URL: ${audit.url}`, 14, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const sumLines = doc.splitTextToSize(audit.summary, w - 28);
  doc.text(sumLines, 14, y);
  y += sumLines.length * 4.5 + 4;

  autoTable(doc, {
    startY: y,
    head: [["Check", "Status", "Evidence"]],
    body: audit.checks.map((c) => [c.name, c.status.toUpperCase(), c.evidence]),
    headStyles: { fillColor: brandRgb, textColor: 255 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    margin: { left: 14, right: 14, bottom: 20 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 30) + 8;
  if (audit.recommended_services.length) {
    doc.setFont("helvetica", "bold");
    doc.text("Recommended Two Pencils Services:", 14, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.text(audit.recommended_services.join(", "), 14, y);
    y += 8;
  }
  if (audit.unavailable_checks.length) {
    doc.setFont("helvetica", "bold");
    doc.text("Unavailable Checks (honestly disclosed):", 14, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    const uLines = doc.splitTextToSize(audit.unavailable_checks.join(", "), w - 28);
    doc.text(uLines, 14, y);
  }

  addPageFooters(doc, BUSINESS_INFO.name, brandRgb);
  const safeHost = audit.url.replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 40);
  doc.save(`website-audit-${safeHost}.pdf`);
}

export function exportGenericTablePDF(title: string, subtitle: string, head: string[], rows: string[][], filename: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: head.length > 6 ? "landscape" : "portrait" });
  const brandRgb = hexToRgb(BUSINESS_INFO.brandColor);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(17, 17, 17);
  doc.text(title, 14, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 100, 110);
  doc.text(`${subtitle}  •  Generated ${formatDateIN(new Date())}`, 14, 22);

  autoTable(doc, {
    startY: 28,
    head: [head.map((h) => h.replaceAll("₹", "Rs. "))],
    body: rows.map((row) => row.map((cell) => String(cell ?? "").replaceAll("₹", "Rs. "))),
    headStyles: { fillColor: brandRgb, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, cellPadding: 2 },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  addPageFooters(doc, BUSINESS_INFO.name, brandRgb);
  doc.save(filename);
}
