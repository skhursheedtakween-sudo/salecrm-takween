/**
 * PROVISIONAL API CONTRACT (Phase 1)
 * ----------------------------------
 * Parveen's real contract has not arrived yet. Field names below follow the
 * approved design prototype. When the real contract arrives, update ONLY this
 * file and src/api/endpoints.ts — screens read everything through these types.
 */

/* ---------- Common ---------- */
export type ID = string;
/** ISO date-time string from the server, e.g. "2026-12-30T18:15:00Z" */
export type DateTime = string;

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Error body returned by the API for any 4xx/5xx response. */
export interface ApiErrorBody {
  message: string;
  /** Field-level validation errors, keyed by request field name. */
  fieldErrors?: Record<string, string>;
}

/* ---------- Roles & permissions ---------- */
/** Built-in role keys shown in the design. Custom roles have their own ids. */
export const BUILT_IN_ROLES = [
  "admin",
  "manager",
  "leadgen",
  "research",
  "email",
  "calling",
  "social",
  "closer",
  "finance",
  "delivery",
] as const;
export type BuiltInRole = (typeof BUILT_IN_ROLES)[number];

/** Screen keys. Same names and order as the design sidebar. */
export const PAGE_KEYS = [
  "dashboard",
  "tasks",
  "requests",
  "leads",
  "research",
  "outreach",
  "followups",
  "pipeline",
  "proposals",
  "clients",
  "enquiries",
  "reports",
  "data",
  "team",
  "process",
  "settings",
] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

/**
 * Permissions are returned by the API on sign-in. The frontend never works
 * them out from role names: it only checks whether a permission is present.
 *   page:<PageKey>   → screen is shown in the sidebar and can be opened
 *   users:manage     → add / edit employees, change roles, activate / deactivate
 *   roles:manage     → create / edit / delete custom roles and teams
 *   work:transfer    → transfer open work between employees
 *   settings:edit    → change business rules
 *   audit:view       → see the audit log
 *   requests:create  → create lead requests
 *   leads:create     → add a lead by hand
 *   leads:assign     → bulk assign / reassign leads, change researcher or sales owner on any lead
 *   leads:delete     → delete leads
 *   leads:all        → see every lead (managers); others see only leads linked to them
 *   tasks:manage     → see everyone's tasks and reassign them
 *   import:run       → import Excel / CSV
 * Per-record rights (e.g. "can this user manage THIS request") come on the record as `can`.
 */
export type Permission =
  | `page:${PageKey}`
  | "users:manage"
  | "roles:manage"
  | "work:transfer"
  | "settings:edit"
  | "audit:view"
  | "requests:create"
  | "leads:create"
  | "leads:assign"
  | "leads:delete"
  | "leads:all"
  | "tasks:manage"
  | "import:run";

export interface Role {
  id: ID; // built-in key ("calling") or custom id
  name: string; // "Cold Calling", "UK Cold Calling Team"
  builtIn: boolean;
  /** Custom roles only: the built-in type of work it is based on. */
  base: BuiltInRole | null;
  /** Custom roles only: extra screens on top of the base role's screens. */
  pages: PageKey[];
  /** Screens this role gives (worked out by the API, for display). */
  screens: PageKey[];
}

/* ---------- Users ---------- */
export interface User {
  id: ID;
  name: string;
  email: string;
  roles: ID[]; // role ids; one person can hold several
  active: boolean;
}

/** Row in Team & Roles. */
export interface UserWithStats extends User {
  leadsAssigned: number;
  openTasks: number;
  overdue: number;
}

export interface UserInput {
  name: string;
  email: string;
  roles: ID[];
}

export interface RoleInput {
  name: string;
  base: BuiltInRole;
  pages: PageKey[];
  memberIds: ID[];
}

export interface WorkTransferInput {
  fromUserId: ID;
  toUserId: ID;
}

export interface WorkTransferResult {
  leadsMoved: number;
  tasksMoved: number;
  requestsMoved: number;
}

/* ---------- Auth ---------- */
export interface LoginInput {
  email: string;
  password: string;
}

export interface Session {
  token: string;
  user: User;
  permissions: Permission[];
}

/* ---------- Notifications & counters ---------- */
export interface Notification {
  id: ID;
  text: string;
  createdAt: DateTime;
  read: boolean;
  /** Screen to open when clicked. */
  page: PageKey;
}

/** Sidebar badges. */
export interface Counters {
  tasks: number;
  enquiries: number;
}

/* ---------- Global search ---------- */
export interface SearchHit {
  id: ID; // lead id
  name: string;
  city: string;
  stage: string;
}

/* ---------- Settings & audit ---------- */
export const CURRENCIES = ["GBP", "USD", "AED", "SAR", "PKR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface Settings {
  currency: Currency;
  /** Discounts above this % need approval. (Approval rule itself is on hold.) */
  discountApprovalAbove: number;
}

export interface AuditEvent {
  id: ID;
  at: DateTime;
  actorId: ID;
  actorName: string;
  event: string;
}

/* ---------- Endpoint list (for Parveen to confirm) ----------
 POST   /auth/login                 LoginInput            → Session
 GET    /auth/me                                          → Session
 POST   /auth/logout                                      → 204
 GET    /me/counters                                      → Counters
 GET    /notifications                                    → Notification[]
 POST   /notifications/{id}/read                          → 204
 POST   /notifications/read-all                           → 204
 GET    /search?q=                                        → SearchHit[]
 GET    /users                                            → UserWithStats[]
 POST   /users                      UserInput             → User
 PATCH  /users/{id}                 Partial<UserInput & {active}> → User
 GET    /roles                                            → Role[]
 GET    /roles/{id}/members                               → ID[]
 POST   /roles                      RoleInput             → Role
 PATCH  /roles/{id}                 RoleInput             → Role
 DELETE /roles/{id}                                       → 204
 POST   /work-transfers             WorkTransferInput     → WorkTransferResult
 GET    /settings                                         → Settings
 PATCH  /settings                   Partial<Settings>     → Settings
 GET    /audit?page=&pageSize=                            → Paginated<AuditEvent>
-------------------------------------------------------------- */
