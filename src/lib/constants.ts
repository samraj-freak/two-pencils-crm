export const BUSINESS_INFO = {
  name: "Two Pencils Design Studio",
  appName: "Two Pencils OS",
  founder: "Nithya Siluvairaj",
  coFounder: "Samraj",
  email: "contact@twopencils.design",
  phone: "+91 94864 65877",
  whatsappDigits: "919486465877",
  website: "https://www.twopencils.design",
  designPortfolio: "https://twopencils.framer.website/",
  webPortfolio: "https://two-pencils-website-portfolio.vercel.app/",
  currency: "INR",
  timezone: "Asia/Kolkata",
  dateFormat: "DD/MM/YYYY",
  brandColor: "#FF5C35",
  defaultOrgId: "00000000-0000-0000-0000-000000000001",
} as const;

export const DEFAULT_TERMS_AND_CONDITIONS = [
  "1. Prices are base rates; may vary depending on complexity & urgency.",
  "2. Final design rights transfer after full payment. Two Pencils may showcase projects unless the client requests otherwise.",
  "3. 50% advance + 50% on delivery. Monthly packages payable upfront.",
  "4. UPI, Bank Transfer, PayPal (for international clients).",
  "5. Advance payments are non-refundable once work has started.",
  "6. Clear requirements must be shared before project start.",
].join("\n");

export const BUSINESS_SERVICES = [
  "Branding and Identity",
  "Graphic Design",
  "Website Development",
  "SEO",
  "Digital Marketing",
  "Social Media Management",
  "Performance Marketing",
  "Photography and Videography",
  "Video Editing",
  "AI Automation",
  "Newsletter Design",
  "White-label Agency Services",
] as const;

export const PIPELINE_STAGES = [
  { key: "new_lead", label: "New Lead", color: "#64748B" },
  { key: "qualified", label: "Qualified", color: "#2563EB" },
  { key: "contacted", label: "Contacted", color: "#7C3AED" },
  { key: "follow_up", label: "Follow-up", color: "#D97706" },
  { key: "replied", label: "Replied", color: "#0891B2" },
  { key: "interested", label: "Interested", color: "#0D9488" },
  { key: "meeting_scheduled", label: "Meeting Scheduled", color: "#EA580C" },
  { key: "proposal_sent", label: "Proposal Sent", color: "#C026D3" },
  { key: "negotiation", label: "Negotiation", color: "#FF5C35" },
  { key: "won", label: "Won", color: "#16A34A" },
  { key: "lost", label: "Lost", color: "#DC2626" },
] as const;

export type PipelineStageKey = (typeof PIPELINE_STAGES)[number]["key"];

export const PROJECT_STAGES = [
  { key: "onboarding", label: "Onboarding" },
  { key: "discovery", label: "Discovery" },
  { key: "in_progress", label: "In Progress" },
  { key: "review", label: "Client Review" },
  { key: "revision", label: "Revision" },
  { key: "completed", label: "Completed" },
  { key: "on_hold", label: "On Hold" },
  { key: "cancelled", label: "Cancelled" },
] as const;

export const ROLES = [
  { key: "super_admin", label: "Super Admin" },
  { key: "founder", label: "Founder" },
  { key: "manager", label: "Manager" },
  { key: "sales_executive", label: "Sales Executive" },
  { key: "designer", label: "Designer" },
  { key: "developer", label: "Developer" },
  { key: "accountant", label: "Accountant" },
] as const;

export const LEAD_PRIORITIES = [
  { key: "low", label: "Low" },
  { key: "medium", label: "Medium" },
  { key: "high", label: "High" },
  { key: "urgent", label: "Urgent" },
] as const;

export const OPPORTUNITY_FLAGS = [
  "No website",
  "Outdated website",
  "Broken website",
  "Poor mobile experience",
  "Weak SEO implementation",
  "Missing enquiry forms",
  "Missing WhatsApp integration",
  "Inconsistent branding",
  "Outdated product catalogues",
  "Inactive social media",
  "New branch openings",
  "Business expansion",
  "Missing appointment booking",
  "Missing enquiry automation",
] as const;

export const DEFAULT_LOCATIONS = [
  { city: "Chennai", state: "Tamil Nadu", country: "India", priority: "primary" },
  { city: "Coimbatore", state: "Tamil Nadu", country: "India", priority: "primary" },
  { city: "Tiruppur", state: "Tamil Nadu", country: "India", priority: "test" },
  { city: "Karur", state: "Tamil Nadu", country: "India", priority: "test" },
] as const;

export const DEFAULT_INDUSTRIES = {
  high_priority: [
    "Dental clinics",
    "Aesthetic clinics",
    "Dermatology clinics",
    "Manufacturers",
    "Textile exporters",
    "Engineering companies",
    "Industrial suppliers",
  ],
  secondary_priority: [
    "Cafes",
    "Restaurants",
    "Bakeries",
    "Schools",
    "Preschools",
    "Real estate businesses",
    "Interior designers",
    "Hospitals",
    "Wellness centres",
  ],
  white_label: [
    "Branding agencies",
    "Digital marketing agencies",
    "Website development agencies",
    "Creative studios",
    "Small agencies (2-50 employees)",
  ],
} as const;

export const ONBOARDING_CHECKLISTS: Record<string, string[]> = {
  Branding: [
    "Receive brand discovery questionnaire",
    "Collect existing logo, print & brand assets",
    "Schedule kickoff alignment call",
    "Share moodboard & creative direction",
    "Present primary logo & visual concepts",
    "Complete feedback & revision round",
    "Deliver final source files & brand guidelines",
  ],
  "Website Development": [
    "Confirm domain & hosting access",
    "Receive copy, product/service list & brand assets",
    "Finalise sitemap & wireframes",
    "Design desktop & mobile UI mockups",
    "Develop responsive pages & enquiry/WhatsApp forms",
    "Run QA, mobile responsiveness & SEO basics check",
    "Launch live site & hand over admin credentials",
  ],
  SEO: [
    "Collect Google Search Console & Analytics access",
    "Audit Google Business Profile & NAP consistency",
    "Run technical & on-page baseline audit",
    "Finalise target keyword & location map",
    "Implement metadata, headings & schema updates",
    "Publish monthly reporting cadence",
  ],
  "Social Media Management": [
    "Collect Instagram/LinkedIn/Meta Business access",
    "Receive brand assets & product/service photos",
    "Confirm monthly content pillars & posting cadence",
    "Draft first month content calendar",
    "Approve reel & post creatives",
    "Enable monthly insights summary",
  ],
  "Digital Marketing": [
    "Confirm campaign goal, offer & monthly budget",
    "Verify ad account, pixel & conversion tracking",
    "Audit landing page & WhatsApp enquiry flow",
    "Produce creative variations & ad copy",
    "Launch test campaign & monitor CPA",
    "Deliver weekly performance snapshot",
  ],
  "AI Automation": [
    "Map current enquiry & follow-up workflow",
    "List required tools, APIs & webhook endpoints",
    "Configure staging automation & error alerts",
    "Run end-to-end deduplication & failure tests",
    "Train team on dashboard & kill switch",
    "Go live with monitoring log",
  ],
};

export const LETTERHEAD_TEMPLATES = [
  {
    key: "general_business_letter",
    name: "General business letter",
    subject: "Official Communication — Two Pencils Design Studio",
    body: `<p>Dear [Recipient Name],</p><p>We are writing to formally share an update regarding [topic/project details].</p><p>Please feel free to reach out to us at <strong>contact@twopencils.design</strong> or <strong>+91 94864 65877</strong> if you require any additional information.</p><p>Warm regards,</p>`,
  },
  {
    key: "client_confirmation",
    name: "Client confirmation",
    subject: "Project Confirmation — [Project Name]",
    body: `<p>Dear [Recipient Name],</p><p>This letter confirms the commencement of <strong>[Project Name]</strong> for <strong>[Company Name]</strong> as outlined in our accepted quotation reference <strong>[Quotation No.]</strong>.</p><ul><li><strong>Scope:</strong> [Brief scope]</li><li><strong>Start Date:</strong> [DD/MM/YYYY]</li><li><strong>Estimated Delivery:</strong> [DD/MM/YYYY]</li><li><strong>Payment Terms:</strong> 50% advance, 50% before final delivery</li></ul><p>We look forward to a productive collaboration.</p>`,
  },
  {
    key: "project_completion",
    name: "Project completion letter",
    subject: "Project Completion & Handover — [Project Name]",
    body: `<p>Dear [Recipient Name],</p><p>We are pleased to confirm that all agreed deliverables for <strong>[Project Name]</strong> have been completed and handed over to <strong>[Company Name]</strong> on [DD/MM/YYYY].</p><p>Final files and credentials have been shared via our project delivery folder. Thank you for partnering with Two Pencils Design Studio.</p>`,
  },
  {
    key: "payment_request",
    name: "Payment request",
    subject: "Payment Reminder — Invoice [Invoice No.]",
    body: `<p>Dear [Recipient Name],</p><p>This is a polite reminder regarding pending payment for Invoice <strong>[Invoice No.]</strong> amounting to <strong>₹[Amount]</strong>, due on <strong>[DD/MM/YYYY]</strong>.</p><p>Kindly process the transfer via UPI or bank transfer and share the transaction reference with us so we can issue your payment receipt promptly.</p>`,
  },
  {
    key: "internship_certificate",
    name: "Internship certificate",
    subject: "Certificate of Internship Completion",
    body: `<p>To Whom It May Concern,</p><p>This is to certify that <strong>[Intern Full Name]</strong> completed an internship at <strong>Two Pencils Design Studio</strong> as a <strong>[Role]</strong> from <strong>[Start Date]</strong> to <strong>[End Date]</strong>.</p><p>During this period, they contributed to [projects/tasks] and demonstrated professionalism, curiosity, and willingness to learn. We wish them every success in their future endeavours.</p>`,
  },
  {
    key: "experience_letter",
    name: "Experience letter",
    subject: "Experience & Relieving Letter",
    body: `<p>To Whom It May Concern,</p><p>This is to certify that <strong>[Employee Name]</strong> was employed with <strong>Two Pencils Design Studio</strong> as <strong>[Designation]</strong> from <strong>[Joining Date]</strong> to <strong>[Last Working Date]</strong>.</p><p>They have completed their handover responsibilities and stand relieved of their duties. We appreciate their contributions and wish them success ahead.</p>`,
  },
  {
    key: "offer_letter",
    name: "Offer letter",
    subject: "Offer of Employment — [Designation]",
    body: `<p>Dear [Candidate Name],</p><p>We are pleased to offer you the position of <strong>[Designation]</strong> at <strong>Two Pencils Design Studio</strong>, reporting to [Reporting Manager], with a proposed start date of <strong>[DD/MM/YYYY]</strong>.</p><ul><li><strong>Compensation:</strong> ₹[Amount] per month</li><li><strong>Location / Mode:</strong> [Chennai / Hybrid / Remote]</li><li><strong>Working Hours:</strong> As communicated during onboarding</li></ul><p>Please reply with a signed copy of this letter to confirm your acceptance.</p>`,
  },
  {
    key: "authorisation_letter",
    name: "Authorisation letter",
    subject: "Letter of Authorisation",
    body: `<p>To Whom It May Concern,</p><p>I, <strong>Nithya Siluvairaj</strong>, Founder of Two Pencils Design Studio, hereby authorise <strong>[Authorised Person Name]</strong> ([Designation]) to act on behalf of the studio solely for the purpose of <strong>[Specific Purpose]</strong> from [Start Date] to [End Date].</p><p>Kindly extend your cooperation.</p>`,
  },
  {
    key: "business_partnership",
    name: "Business partnership letter",
    subject: "White-label / Business Partnership Proposal",
    body: `<p>Dear [Recipient Name],</p><p>Two Pencils Design Studio is pleased to propose a collaborative partnership with <strong>[Partner Company]</strong> covering branding, graphic design, website development, SEO, digital marketing, and creative production.</p><p>We operate with strict confidentiality, transparent timelines, and milestone-based pricing for every project.</p>`,
  },
] as const;

export const EXPENSE_CATEGORIES = [
  { key: "freelancer", label: "Freelancer" },
  { key: "software", label: "Software Subscriptions" },
  { key: "marketing", label: "Marketing" },
  { key: "project_cost", label: "Project Cost" },
  { key: "office", label: "Office" },
  { key: "travel", label: "Travel" },
  { key: "salary", label: "Team / Salary" },
  { key: "tax", label: "Taxes & Fees" },
  { key: "other", label: "Other" },
] as const;

export const DEFAULT_SCORING_RULES = {
  verified_service_requirement: 20,
  relevant_business_opportunity: 15,
  verified_decision_maker: 15,
  expansion_or_buying_signal: 15,
  budget_compatibility: 10,
  service_portfolio_relevance: 10,
  positive_email_engagement: 15,
};

export const LEAD_FIELD_TARGETS = [
  { key: "business_name", label: "Business Name", required: true },
  { key: "contact_person", label: "Contact Person" },
  { key: "designation", label: "Designation" },
  { key: "business_email", label: "Business Email" },
  { key: "phone", label: "Phone Number" },
  { key: "whatsapp", label: "WhatsApp Number" },
  { key: "website", label: "Website" },
  { key: "instagram", label: "Instagram" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "gbp_link", label: "Google Business Profile" },
  { key: "industry", label: "Industry" },
  { key: "country", label: "Country" },
  { key: "state", label: "State" },
  { key: "city", label: "City" },
  { key: "area", label: "Area" },
  { key: "lead_source", label: "Lead Source" },
  { key: "source_url", label: "Source URL" },
  { key: "service_requirement", label: "Service Requirement" },
  { key: "estimated_value", label: "Estimated Value (INR)" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "notes", label: "Notes" },
  { key: "tags", label: "Tags (comma separated)" },
  { key: "opportunities", label: "Observed Opportunities" },
] as const;
