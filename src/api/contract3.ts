/**
 * PROVISIONAL API CONTRACT (Phases 3–5).
 * Phase 3: outreach logging, follow-ups, pipeline.
 * Phase 4: proposals, clients & handover, website enquiries.
 * Phase 5: dashboard, reports, Excel export, workflow.
 *
 * ON HOLD (management to confirm): who may mark Won, record or verify payments, and approve discounts.
 * The frontend never decides these. Every such button appears only when the record's `can` flag
 * from the API says so, so the rules can change on the server without changing screens.
 */
import type { DateTime, ID, PageKey } from "./contract";
import type { DateOnly, Lead, Task } from "./contract2";

/* ---------- Extra lookups ---------- */
export interface Lookups3 {
  channels: string[]; // "Phone call","Email","Instagram DM",... "Internal note"
  outcomes: { label: string; needsDate: boolean }[]; // "Interested", "Follow-up / callback required" (needsDate) ...
  pipelineStages: { stage: string; label: string }[]; // Interested, Meeting, Proposal, Negotiation, Won, Not Interested ("Lost")
  lostReasons: string[];
  proposalStatuses: string[];
  enquirySites: string[];
}

/* ---------- Phase 3: outreach ---------- */
export interface ActivityInput {
  channel: string;
  outcome: string; // "" for an internal note
  text: string;
  nextDate: DateOnly | ""; // required when the outcome needsDate
}

export interface PipelineColumn {
  stage: string;
  label: string;
  count: number;
  total: number; // deal value sum
  leads: Lead[];
}

/** Rights on a lead in the pipeline / deal tab. */
export interface DealRights {
  moveStage: boolean;
  /** ON HOLD rule: whether this user may mark this deal Won right now, and why not. */
  markWon: boolean;
  markWonReason?: string;
  editValue: boolean;
  createProposal: boolean;
}

/* ---------- Phase 4: proposals ---------- */
export type ProposalStatus = "Draft" | "Needs approval" | "Sent" | "Changes requested" | "Accepted" | "Rejected";

export interface Proposal {
  id: ID;
  leadId: ID;
  leadName: string;
  title: string;
  amount: number;
  discount: number; // %
  status: ProposalStatus;
  by: ID;
  byName: string;
  at: DateOnly;
  /** Each action the user may take on this proposal now. Approval rule is ON HOLD. */
  can: { approve: boolean; send: boolean; accept: boolean; requestChanges: boolean; reject: boolean };
}

export interface ProposalInput {
  title: string;
  amount: number;
  discount: number;
}

export interface DealInput {
  value?: number;
  lostReason?: string;
}

/* ---------- Phase 4: clients & handover ---------- */
export type HandoverStatus = "Preparing" | "Sent to delivery" | "Delivery accepted";

export interface Client {
  leadId: ID;
  name: string;
  ownerName: string;
  wonAt: DateOnly;
  agreed: number;
  paid: number;
  balance: number;
  checklist: { label: string; done: boolean }[];
  handover: HandoverStatus;
  /** Payment recording rule is ON HOLD. */
  can: { recordPayment: boolean; editChecklist: boolean; sendHandover: boolean; acceptHandover: boolean };
}

/* ---------- Phase 4: website enquiries ---------- */
export interface Enquiry {
  id: ID;
  site: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  service: string;
  message: string;
  at: DateTime;
  status: "New" | "Replied";
  leadId: ID | "";
}

export type EnquiryInput = Omit<Enquiry, "id" | "at" | "status" | "leadId">;

/* ---------- Phase 5: dashboard ---------- */
export interface Kpi {
  label: string;
  value: string; // already formatted (counts, "GBP 12,400", "8%")
  sub?: string;
  color: string;
  page?: PageKey; // card opens this screen when the user can see it
}

export interface Dashboard {
  kpis: Kpi[];
  alerts: { count: number; text: string; page: PageKey }[]; // managers only
  tasks: Task[]; // "Team tasks due" (managers) or "My tasks"
  tasksTitle: string;
  funnelTitle: string;
  funnel: { label: string; count: number }[];
  workload: { name: string; count: number }[]; // managers only
  requests: { id: ID; title: string; generated: number; qty: number; status: string }[]; // managers only
}

/* ---------- Phase 5: reports ---------- */
export interface Report {
  pipeline: { label: string; count: number }[];
  outcomes: { label: string; count: number }[];
  sources: { label: string; count: number }[];
  lostReasons: { label: string; count: number }[];
  requests: Record<string, string | number>[]; // table rows
  team: Record<string, string | number>[]; // table rows
}

/* ---------- Phase 5: export ---------- */
export type ExportKind = "leads" | "activities" | "tasks" | "team" | "proposals" | "clients" | "report" | "workbook";
/** Each sheet is a list of rows (column name → value). The browser turns it into an .xlsx file. */
export interface ExportResult {
  fileName: string;
  sheets: Record<string, Record<string, string | number>[]>;
}

/* ---------- Phase 5: workflow ---------- */
export interface WorkflowStep {
  title: string;
  description: string;
  count: string;
}

/* ---------- Endpoint list (Phases 3–5) ----------
 GET    /lookups/sales                               → Lookups3
 POST   /leads/{id}/activities   ActivityInput       → LeadDetail
 GET    /follow-ups                                  → Lead[]   (open leads with a next date, mine or all for managers)
 GET    /pipeline?owner=                             → PipelineColumn[]
 POST   /leads/{id}/stage        { stage }           → Lead     (server applies the ON HOLD Won rule)
 GET    /leads/{id}/deal                             → { rights: DealRights; proposals: Proposal[] }
 PATCH  /leads/{id}/deal         DealInput           → Lead
 POST   /leads/{id}/proposals    ProposalInput       → Proposal
 GET    /proposals?status=                           → Proposal[]
 POST   /proposals/{id}/status   { action: "Approved" | "Sent" | "Accepted" | "Changes requested" | "Rejected" } → Proposal
 GET    /clients                                     → Client[]
 POST   /clients/{leadId}/payments { amount }        → Client
 PATCH  /clients/{leadId}/checklist { index, done }  → Client
 POST   /clients/{leadId}/handover { action: "send" | "accept" | "return" } → Client
 GET    /enquiries                                   → Enquiry[]
 POST   /enquiries               EnquiryInput        → Enquiry   (website form; in production the website posts here)
 POST   /enquiries/{id}/replied                      → Enquiry
 GET    /dashboard                                   → Dashboard
 GET    /reports?from=&requestId=                    → Report
 GET    /exports/{kind}?…filters                     → ExportResult
 GET    /workflow                                    → WorkflowStep[]
-------------------------------------------------- */
