export type RoleKey =
  | "super_admin"
  | "founder"
  | "manager"
  | "sales_executive"
  | "designer"
  | "developer"
  | "accountant";

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  founder_name: string | null;
  co_founder_name: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  design_portfolio_url: string | null;
  web_portfolio_url: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  currency: string;
  timezone: string;
  date_format: string;
  brand_color: string;
  logo_url: string | null;
  stamp_url: string | null;
  signature_url: string | null;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  bank_branch: string | null;
  upi_id: string | null;
  gst_enabled: boolean;
  gstin: string | null;
  default_gst_rate: number;
}

export interface Profile {
  id: string;
  organisation_id: string;
  role_id: string;
  role_key?: RoleKey;
  role_name?: string;
  email: string;
  full_name: string;
  designation: string | null;
  phone: string | null;
  whatsapp: string | null;
  avatar_url: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface Lead {
  id: string;
  organisation_id: string;
  lead_code: string;
  business_name: string;
  contact_person: string | null;
  designation: string | null;
  business_email: string | null;
  normalised_email: string | null;
  phone: string | null;
  normalised_phone: string | null;
  whatsapp: string | null;
  website: string | null;
  normalised_domain: string | null;
  instagram: string | null;
  linkedin: string | null;
  gbp_link: string | null;
  industry: string | null;
  industry_tier: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  area: string | null;
  lead_source: string | null;
  source_url: string | null;
  research_date: string | null;
  opportunities: string[];
  opportunity_evidence: Array<{ flag: string; evidence: string; url?: string; date?: string }>;
  service_requirement: string | null;
  estimated_value: number;
  lead_score: number;
  score_tier: "hot" | "warm" | "potential" | "low_priority";
  priority: "low" | "medium" | "high" | "urgent";
  status: string;
  is_white_label: boolean;
  assigned_to: string | null;
  assigned_profile?: { id: string; full_name: string } | null;
  first_contacted_at: string | null;
  last_contacted_at: string | null;
  next_follow_up_at: string | null;
  notes: string | null;
  tags: string[];
  email_verification_status: string;
  do_not_contact: boolean;
  lost_reason: string | null;
  lost_competitor: string | null;
  reconnect_date: string | null;
  data_origin: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FollowUp {
  id: string;
  lead_id: string;
  assigned_to: string | null;
  sequence_step: number;
  channel: "email" | "whatsapp" | "call" | "linkedin" | "meeting";
  title: string;
  notes: string | null;
  whatsapp_message: string | null;
  due_at: string;
  snoozed_until: string | null;
  completed_at: string | null;
  stopped_reason: string | null;
  urgency: "low" | "normal" | "high" | "critical";
  status: "pending" | "completed" | "snoozed" | "stopped" | "cancelled";
  lead?: Pick<Lead, "id" | "lead_code" | "business_name" | "contact_person" | "whatsapp" | "phone" | "business_email" | "city" | "status">;
}

export interface ServiceItem {
  id: string;
  code: string;
  category: string;
  name: string;
  description: string | null;
  billing_type: "one_time" | "monthly" | "per_unit" | "package";
  unit_label: string;
  default_price: number;
  deliverables: string[];
  is_bundle: boolean;
  is_active: boolean;
  is_internal_only: boolean;
  sort_order: number;
}

export interface Quotation {
  id: string;
  quotation_number: string;
  lead_id: string | null;
  client_id: string | null;
  template_style: "minimal_corporate" | "premium_creative" | "modern_agency";
  status: "draft" | "sent" | "viewed" | "accepted" | "rejected" | "expired";
  title: string;
  description: string | null;
  scope_of_work: string | null;
  deliverables: string[];
  recipient_name: string;
  recipient_company: string | null;
  recipient_email: string | null;
  recipient_phone: string | null;
  recipient_address: string | null;
  recipient_gstin: string | null;
  issue_date: string;
  valid_until: string;
  subtotal: number;
  discount_type: "flat" | "percent";
  discount_value: number;
  discount_amount: number;
  taxable_amount: number;
  gst_enabled: boolean;
  gst_rate: number;
  gst_amount: number;
  grand_total: number;
  amount_in_words: string | null;
  payment_milestones: Array<{ label: string; percent: number }>;
  delivery_timeline: string | null;
  revision_policy: string | null;
  terms_and_conditions: string | null;
  signatory_name: string | null;
  signatory_title: string | null;
  include_upi_qr: boolean;
  include_bank_details: boolean;
  share_token: string | null;
  version_number: number;
  created_at: string;
  updated_at: string;
  items?: Array<{
    id?: string;
    service_id?: string | null;
    title: string;
    description?: string | null;
    quantity: number;
    unit_label?: string;
    unit_price: number;
    line_total: number;
  }>;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  quotation_id: string | null;
  client_id: string | null;
  project_id: string | null;
  invoice_type: "standard" | "advance" | "final" | "recurring" | "milestone";
  recurrence_interval: "monthly" | "quarterly" | "yearly" | null;
  status: "draft" | "sent" | "partially_paid" | "paid" | "overdue" | "cancelled";
  recipient_name: string;
  recipient_company: string | null;
  recipient_email: string | null;
  recipient_phone: string | null;
  recipient_address: string | null;
  recipient_gstin: string | null;
  issue_date: string;
  due_date: string;
  subtotal: number;
  discount_amount: number;
  gst_enabled: boolean;
  gst_rate: number;
  gst_amount: number;
  grand_total: number;
  paid_amount: number;
  balance_due: number;
  amount_in_words: string | null;
  terms_and_conditions: string | null;
  notes: string | null;
  include_upi_qr: boolean;
  created_at: string;
  items?: Array<{
    id?: string;
    title: string;
    description?: string | null;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
}
