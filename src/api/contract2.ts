/**
 * PROVISIONAL API CONTRACT (Phase 2) — Lead Requests, Leads, Research, Tasks, Excel Import.
 * Field names and statuses follow the approved design. Replace with Parveen's contract when it arrives.
 */
import type { DateTime, ID, Paginated } from "./contract";

/** ISO date only, e.g. "2026-12-30" */
export type DateOnly = string;
export type Priority = "High" | "Medium" | "Low";

/* ---------- Lookups (enums come from the API, not hard-coded in screens) ---------- */
export interface Lookups {
  stages: string[]; // "New","In Research","Researched","Assigned","Contacted",...
  webStatuses: string[]; // "Not checked","No website","Social media only",...
  pains: string[];
  services: string[];
  priorities: Priority[];
  leadSources: string[]; // for manual add: "Instagram","Facebook",...
  requestSteps: RequestStatus[]; // progress bar order
}

/** People who can be picked for a type of work. GET /staff?work=research,email */
export interface StaffMember {
  id: ID;
  name: string;
  roles: ID[];
}

/* ---------- Lead requests ---------- */
export type RequestStatus = "With lead generation" | "Excel received" | "In research" | "Ready to distribute" | "In outreach";

export interface LeadRequest {
  id: ID;
  title: string;
  country: string;
  city: string;
  industry: string;
  category: string;
  keywords: string;
  qty: number;
  due: DateOnly;
  priority: Priority;
  requestedBy: ID;
  requestedByName: string;
  leadGen: ID;
  leadGenName: string;
  notes: string;
  createdAt: DateOnly;
  status: RequestStatus; // worked out by the API
  counts: { generated: number; new: number; inResearch: number; researched: number; distributed: number; won: number };
  can: { manage: boolean; upload: boolean; delete: boolean };
}

export interface LeadRequestInput {
  title: string;
  country: string;
  city: string;
  industry: string;
  category: string;
  keywords: string;
  qty: number;
  due: DateOnly;
  priority: Priority;
  leadGen: ID;
  notes: string;
}

/** Split the request's waiting leads equally between people. */
export interface DistributeInput {
  kind: "research" | "sales";
  userIds: ID[];
}

export interface AssignmentGroup {
  kind: "leadgen" | "research" | "sales";
  userId: ID;
  name: string;
  total: number;
  open: number; // can be moved with "Change to"
  removable: number; // can be returned to the previous step with "Remove"
}

/* ---------- Leads ---------- */
export interface Lead {
  id: ID;
  name: string;
  contact: string;
  phone: string;
  email: string;
  website: string;
  social: string;
  city: string;
  country: string;
  industry: string;
  requestId: ID | "";
  source: string;
  uploadedBy: ID;
  stage: string;
  researcher: ID | "";
  researcherName: string;
  owner: ID | "";
  ownerName: string;
  webStatus: string;
  pains: string[];
  services: string[];
  findings: string;
  priority: Priority;
  value: number;
  nextDate: DateOnly | "";
  dnc: boolean;
  lostReason: string;
  createdAt: DateOnly;
}

export interface HistoryItem {
  at: DateTime;
  by: ID;
  byName: string;
  type: string; // "Imported","Research","Assignment","Phone call",...
  text: string;
  outcome?: string;
}

export interface LeadDetail extends Lead {
  history: HistoryItem[];
  can: { editResearch: boolean; editDetails: boolean; logActivity: boolean; assign: boolean };
}

/** GET /leads query. `view` picks the base list the design uses on each screen. */
export interface LeadQuery {
  view: "all" | "research" | "outreach";
  tab?: string; // tab key from tabCounts
  q?: string;
  stage?: string;
  requestId?: string;
  owner?: string; // user id or "none"
  webStatus?: string;
  page: number;
  pageSize: number;
}

export interface LeadList extends Paginated<Lead> {
  /** Tabs shown above the table, with counts, in order. Empty for the All Leads view. */
  tabs: { key: string; label: string; count: number }[];
}

export interface LeadInput {
  name: string;
  contact: string;
  phone: string;
  email: string;
  website: string;
  social: string;
  city: string;
  country: string;
  industry: string;
  source: string;
}

export interface ResearchInput {
  webStatus: string;
  priority: Priority;
  pains: string[];
  services: string[];
  findings: string;
  /** Leave out to just save. "Researched" = Submit to requester. */
  result?: "Researched" | "Disqualified";
}

export interface BulkAssignInput {
  leadIds: ID[];
  userId: ID;
  kind: "research" | "sales";
}

/* ---------- Tasks ---------- */
export interface Task {
  id: ID;
  title: string;
  to: ID;
  toName: string;
  by: ID;
  byName: string;
  due: DateOnly;
  priority: Priority;
  status: "Open" | "Done";
  overdue: boolean; // worked out by the API (report-day time zone)
  leadId?: ID;
  requestId?: ID;
}

export interface TaskInput {
  title: string;
  assigneeIds: ID[];
  due: DateOnly;
  priority: Priority;
}

/* ---------- Excel import ---------- */
/** One spreadsheet row after the user matched columns. Parsed in the browser. */
export interface ImportRow {
  name: string;
  contact: string;
  phone: string;
  email: string;
  website: string;
  social: string;
  city: string;
  country: string;
  industry: string;
  status: string; // old sheets only
  notes: string; // old sheets only
  assigned: string; // old sheets only
}

export interface ImportCheckRow {
  status: "Valid" | "Duplicate" | "Invalid";
  reason: string;
  duplicateOf?: ID;
}

export interface ImportInput {
  requestId: ID | "";
  fileName: string;
  rows: ImportRow[];
  /** Fill empty fields on existing records from duplicate rows. Nothing is overwritten. */
  fillEmptyFromDuplicates: boolean;
}

export interface ImportRecord {
  id: ID;
  at: DateTime;
  file: string;
  by: ID;
  byName: string;
  total: number;
  added: number;
  dup: number;
  invalid: number;
}

/* ---------- Endpoint list (Phase 2) ----------
 GET    /lookups                                    → Lookups
 GET    /staff?work=research,email                  → StaffMember[]
 GET    /lead-requests                              → LeadRequest[]   (only those the user is involved in)
 POST   /lead-requests             LeadRequestInput → LeadRequest
 PATCH  /lead-requests/{id}        LeadRequestInput → LeadRequest
 DELETE /lead-requests/{id}                         → 204   (409 while it has leads)
 POST   /lead-requests/{id}/distribute DistributeInput → { assigned: number }
 GET    /lead-requests/{id}/assignments             → AssignmentGroup[]
 POST   /lead-requests/{id}/assignments/change { kind, fromUserId, toUserId } → { moved: number }
 POST   /lead-requests/{id}/assignments/remove { kind, userId }               → { returned: number }
 GET    /lead-requests/{id}/leads                   → Lead[]
 POST   /lead-requests/{id}/leads  { name, phone, email } → Lead   (409 if duplicate)
 GET    /leads?view&tab&q&stage&requestId&owner&webStatus&page&pageSize → LeadList
 GET    /leads/{id}                                 → LeadDetail
 POST   /leads                     LeadInput        → Lead     (409 if duplicate)
 PATCH  /leads/{id}                Partial<LeadInput> → Lead
 PUT    /leads/{id}/research       ResearchInput    → LeadDetail
 POST   /leads/{id}/assign         { kind, userId | "" } → LeadDetail   ("" = remove)
 POST   /leads/assign              BulkAssignInput  → { assigned: number }
 POST   /leads/delete              { leadIds }      → { deleted: number }
 GET    /tasks?assignee&status&page&pageSize        → Paginated<Task>   status: Open | Done | Overdue | ""
 POST   /tasks                     TaskInput        → { created: number }
 PATCH  /tasks/{id}                { status?, due?, to? } → Task
 POST   /imports/check             { rows }         → ImportCheckRow[]
 POST   /imports                   ImportInput      → ImportRecord
 GET    /imports                                    → ImportRecord[]
-------------------------------------------------- */
