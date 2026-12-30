"use client";

import * as React from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { formatDateIN, formatINR } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/common";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface InvRow { id: string; invoice_number: string; recipient_name: string; recipient_company: string | null; due_date: string; balance_due: number; status: string }

export default function PendingPaymentsPage() {
  const [invoices, setInvoices] = React.useState<InvRow[]>([]);
  React.useEffect(() => {
    apiFetch<{ invoices: InvRow[] }>("/api/expenses").then((r) =>
      setInvoices((r.data?.invoices ?? []).filter((i) => !["paid", "cancelled"].includes(i.status) && Number(i.balance_due) > 0))
    );
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader title="Pending Payments" description="Unpaid, partially paid, and overdue invoices awaiting settlement." />
      {invoices.length === 0 ? (
        <EmptyState icon={Clock} title="No pending payments" description="All issued invoices are settled or none have been created yet." />
      ) : (
        <div className="space-y-2.5">
          {invoices.map((i) => (
            <Card key={i.id}>
              <CardContent className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-sm">{i.invoice_number} — {i.recipient_company || i.recipient_name}</div>
                  <div className="text-[var(--muted-foreground)]">Due {formatDateIN(i.due_date)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={i.status === "overdue" ? "danger" : "warning"}>{i.status.replaceAll("_", " ")}</Badge>
                  <span className="font-semibold tabular-nums">{formatINR(i.balance_due)}</span>
                  <Link href="/invoices"><Button size="sm" variant="outline">Record Payment</Button></Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
