"use client";
import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/fetcher";
export type StudioRow = {
  key: string;
  version: string;
  name: string;
  kind: string;
  stage: string;
  client: string;
  project: string;
  worker: string;
  date: string;
  limit: number;
  revisions: number;
  extra: number;
  rate: number;
  hours: number;
  paid: number;
  amount: number;
  fee: number;
  service: string;
  url: string;
  history: { date: string; stage: string; feedback?: string }[];
  lastInvoice?: string;
  expires?: number;
  disabled?: boolean;
  checks?: { path: string; ms: number; status: number; issues: string[] }[];
  posts?: string[];
  missing?: string[];
  added?: string[];
  published?: string;
  checked?: string;
  start?: string;
  end?: string;
  keywords?: {
    term: string;
    clicks: number;
    position: number;
    prior?: number;
    impressions: number;
  }[];
  lastSuccess?: string;
  pending?: number;
  error?: string;
};
type Data = {
  today: string;
  invoices: {
    id: string;
    client_id: string;
    project_id: string;
    invoice_number: string;
    recipient_company: string;
    recipient_name: string;
  }[];
  expenses: { id: string; title: string; project_id: string }[];
  projects: {
    id: string;
    name: string;
    client_id: string;
    collected: number;
    expenses: number;
  }[];
  clients: { id: string; business_name: string }[];
  quotes: {
    id: string;
    quotation_number: string;
    title: string;
    status: string;
  }[];
  rows: StudioRow[];
  runs: {
    automation_name: string;
    status: string;
    started_at: string;
    completed_at: string;
    records_processed: number;
    records_pending: number;
    error_message: string;
  }[];
};
export function useStudio() {
  const [data, set] = useState<Data | null>(null),
    [error, fail] = useState("");
  const load = useCallback(async () => {
    const r = await apiFetch<Data>("/api/studio");
    set(r.data);
    fail(r.error || "");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, error, load };
}
