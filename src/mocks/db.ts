/**
 * MOCK DATA ONLY — used by MSW until Parveen's APIs are ready.
 * Lives in memory and resets on page reload. The app never reads this file
 * directly; it only talks to the API through src/api/.
 */
import type {
  AuditEvent,
  BuiltInRole,
  Notification,
  PageKey,
  Permission,
  Role,
  Settings,
  User,
} from "@/api/contract";
import { PAGE_KEYS } from "@/api/contract";

export const MOCK_PASSWORD = "demo1234";

/** Screens each built-in role gives (same as the design). null = everyone. */
const PAGE_ACCESS: Record<PageKey, BuiltInRole[] | null> = {
  dashboard: null,
  tasks: null,
  requests: ["manager", "leadgen", "research", "closer"],
  leads: null,
  research: ["manager", "research"],
  outreach: ["manager", "email", "calling", "social", "closer"],
  followups: ["manager", "email", "calling", "social", "closer"],
  pipeline: ["manager", "closer", "calling", "email", "social"],
  proposals: ["manager", "closer"],
  clients: ["manager", "closer", "finance", "delivery"],
  enquiries: ["manager", "closer"],
  reports: ["manager", "finance"],
  data: ["manager", "leadgen"],
  team: ["manager"],
  process: ["manager"],
  settings: [],
};

const BUILT_IN_NAMES: Record<BuiltInRole, string> = {
  admin: "Admin",
  manager: "Sales Manager",
  leadgen: "Lead Generation",
  research: "Research & Qualification",
  email: "Email Outreach",
  calling: "Cold Calling",
  social: "Social Media Outreach",
  closer: "Sales Executive",
  finance: "Finance",
  delivery: "Project Delivery",
};

export const screensFor = (base: BuiltInRole): PageKey[] =>
  base === "admin" ? [...PAGE_KEYS] : PAGE_KEYS.filter((p) => PAGE_ACCESS[p] === null || PAGE_ACCESS[p]!.includes(base));

const PEOPLE: [string, string][] = [
  ["Muhammad Ahmed", "admin"],
  ["Ayesha Khan", "manager"],
  ["Usman Tariq", "manager,closer"],
  ["Kandeel", "leadgen"],
  ["Sana Iqbal", "leadgen"],
  ["Fahad Mehmood", "leadgen,research"],
  ["Mariam Sheikh", "research"],
  ["Hamza Ali", "research"],
  ["Zainab Noor", "research,social"],
  ["Bilal", "email"],
  ["Hussain Bashir", "email"],
  ["Iqra Saleem", "email,social"],
  ["Hassan Raza", "calling"],
  ["Danish Qureshi", "calling"],
  ["Areeba Malik", "calling,email"],
  ["Talha Yousaf", "calling"],
  ["Noman Aslam", "social"],
  ["Hira Javed", "social"],
  ["Saad Farooq", "closer"],
  ["Mehwish Anwar", "closer"],
  ["Omer Siddiqui", "closer,calling"],
  ["Rabia Hassan", "finance"],
  ["Kashif Nadeem", "delivery"],
  ["Amna Shahid", "delivery"],
];

const email = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/\.$/, "") + "@takween.example";
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export interface CustomRoleRow {
  id: string;
  name: string;
  base: BuiltInRole;
  pages: PageKey[];
}

export interface Db {
  users: User[];
  customRoles: CustomRoleRow[];
  notifications: (Notification & { to: string })[];
  settings: Settings;
  audit: AuditEvent[];
}

function seed(): Db {
  const users: User[] = PEOPLE.map(([name, r], i) => ({ id: "u" + (i + 1), name, email: email(name), roles: r.split(","), active: true }));
  const notifications: Db["notifications"] = [
    { id: "n1", to: "u1", text: "Riyadh Restaurants: researched leads are ready to distribute", createdAt: ago(12), read: false, page: "requests" },
    { id: "n2", to: "u1", text: "New website enquiry from Harbour Bakery", createdAt: ago(40), read: false, page: "enquiries" },
    { id: "n3", to: "u2", text: "Riyadh Restaurants: researched leads are ready to distribute", createdAt: ago(12), read: false, page: "requests" },
    { id: "n4", to: "u4", text: "New lead request: Lahore Law Firms", createdAt: ago(90), read: false, page: "requests" },
    { id: "n5", to: "u7", text: "12 lead(s) assigned to you for research", createdAt: ago(200), read: true, page: "research" },
    { id: "n6", to: "u13", text: "8 lead(s) assigned to you for outreach", createdAt: ago(30), read: false, page: "outreach" },
  ];
  const audit: AuditEvent[] = [
    ["u2", "Created lead request: Dubai Dental Clinics", 3000],
    ["u4", "Imported 30 lead(s) from dubai-dental.xlsx", 2600],
    ["u2", "Assigned 15 lead(s) to Mariam Sheikh (research)", 2400],
    ["u1", "Updated employee Areeba Malik", 1500],
    ["u3", "Created lead request: London Fitness Studios", 900],
  ].map(([by, event, m], i) => ({ id: "a" + (i + 1), at: ago(m as number), actorId: by as string, actorName: users.find((u) => u.id === by)!.name, event: event as string }));
  return { users, customRoles: [], notifications, settings: { currency: "GBP", discountApprovalAbove: 15 }, audit: audit.reverse() };
}

export const db: Db = seed();

/* ---------- Server-side rules the real API must also enforce ---------- */

export function allRoles(): Role[] {
  const built: Role[] = (Object.keys(BUILT_IN_NAMES) as BuiltInRole[]).map((k) => ({
    id: k,
    name: BUILT_IN_NAMES[k],
    builtIn: true,
    base: null,
    pages: [],
    screens: screensFor(k),
  }));
  const custom: Role[] = db.customRoles.map((c) => ({
    ...c,
    builtIn: false,
    screens: [...new Set([...screensFor(c.base), ...c.pages])],
  }));
  return [...built, ...custom];
}

export const baseOf = (roleId: string): BuiltInRole | undefined =>
  (BUILT_IN_NAMES as Record<string, string>)[roleId] ? (roleId as BuiltInRole) : db.customRoles.find((c) => c.id === roleId)?.base;

export function permissionsFor(user: User): Permission[] {
  const roles = allRoles().filter((r) => user.roles.includes(r.id));
  const pages = new Set<PageKey>(roles.flatMap((r) => r.screens));
  const bases = user.roles.map(baseOf);
  const isAdmin = bases.includes("admin");
  const isManager = bases.includes("manager");
  const perms: Permission[] = [...pages].map((p) => `page:${p}` as Permission);
  if (isAdmin) perms.push("users:manage", "roles:manage", "settings:edit", "audit:view");
  if (isAdmin || isManager) perms.push("work:transfer", "requests:create", "leads:assign", "leads:delete", "leads:all", "tasks:manage", "import:run");
  if (bases.includes("closer")) perms.push("requests:create");
  if (bases.includes("leadgen")) perms.push("import:run");
  perms.push("leads:create");
  return [...new Set(perms)];
}

/** Does the user hold any of these types of work (built-in or via a custom role)? */
export const hasWork = (user: User, ...keys: BuiltInRole[]) => user.roles.some((r) => keys.includes(baseOf(r) as BuiltInRole));
export const isBoss = (user: User) => hasWork(user, "admin", "manager");

export function addAudit(actorId: string, event: string) {
  const actor = db.users.find((u) => u.id === actorId);
  db.audit.unshift({ id: "a" + Date.now() + Math.random().toString(36).slice(2, 5), at: new Date().toISOString(), actorId, actorName: actor?.name || "—", event });
}

export function notify(to: string, text: string, page: PageKey, from: string) {
  if (to === from) return;
  db.notifications.unshift({ id: "n" + Date.now() + Math.random().toString(36).slice(2, 5), to, text, createdAt: new Date().toISOString(), read: false, page });
}

