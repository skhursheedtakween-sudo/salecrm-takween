/**
 * MOCK DATA + RULES for Phase 2 (lead requests, leads, research, tasks, imports).
 * Sample data is the same as the design prototype. The rules here are what the
 * real API should do; items marked "REVIEW FIX" fix problems found in the prototype review.
 */
import type { User } from "@/api/contract";
import type { HistoryItem, ImportCheckRow, ImportRecord, ImportRow, Lead, LeadRequest, Lookups, Priority, RequestStatus, Task } from "@/api/contract2";
import { addAudit, db, hasWork, isBoss, notify, permissionsFor } from "./db";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const TODAY = () => iso(new Date());
export const day = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const now = () => new Date().toISOString();
export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const norm = (s: string) => String(s || "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[^a-z0-9]/g, "");

export const LOOKUPS: Lookups = {
  stages: ["New", "In Research", "Researched", "Assigned", "Contacted", "Not Reachable", "Follow-up", "Interested", "Meeting", "Proposal", "Negotiation", "Won", "Not Interested", "Disqualified"],
  webStatuses: ["Not checked", "No website", "Social media only", "Outdated", "Broken", "Slow / poor performance", "Working well"],
  pains: ["No website", "Outdated design", "Broken pages", "Slow loading", "Not mobile friendly", "No online booking", "No online store", "Weak Google visibility", "Inactive social media"],
  services: ["Website design", "Website redesign", "E-commerce / Shopify", "SEO", "Local SEO", "Social media", "Paid ads", "Branding", "Maintenance", "Automation"],
  priorities: ["High", "Medium", "Low"],
  leadSources: ["Instagram", "Facebook", "LinkedIn", "Referral", "Website enquiry", "Manual"],
  requestSteps: ["With lead generation", "Excel received", "In research", "Ready to distribute", "In outreach"],
};

export type RawLead = Omit<Lead, "researcherName" | "ownerName"> & { history: Omit<HistoryItem, "byName">[] };
export type RawRequest = Omit<LeadRequest, "requestedByName" | "leadGenName" | "status" | "counts" | "can">;
export type RawTask = Omit<Task, "toName" | "byName" | "overdue"> & { batch?: "research" | "sales" };

export interface Db2 {
  requests: RawRequest[];
  leads: RawLead[];
  tasks: RawTask[];
  imports: Omit<ImportRecord, "byName">[];
}

const uname = (id: string) => db.users.find((u) => u.id === id)?.name || "";

/* ---------- Seed (same as design) ---------- */
function seed(): Db2 {
  const users = db.users;
  const specs: [string, string, string, string, string, string][] = [
    ["Dubai Dental Clinics", "UAE", "Dubai", "Dental", "u2", "u4"],
    ["London Fitness Studios", "UK", "London", "Fitness", "u3", "u5"],
    ["Riyadh Restaurants", "Saudi Arabia", "Riyadh", "Restaurant", "u2", "u4"],
    ["Manchester Salons", "UK", "Manchester", "Beauty Salon", "u19", "u6"],
    ["Doha Boutiques", "Qatar", "Doha", "Retail", "u20", "u4"],
    ["Lahore Law Firms", "Pakistan", "Lahore", "Legal", "u3", "u5"],
  ];
  const A = ["Bright", "Crescent", "Golden", "Pearl", "Summit", "Urban", "Blue", "Cedar", "Nova", "Royal", "Green", "Silver"];
  const B: Record<string, string[]> = { Dental: ["Smile Clinic", "Dental Care"], Fitness: ["Fitness Studio", "Gym"], Restaurant: ["Kitchen", "Cafe"], "Beauty Salon": ["Beauty Lounge", "Hair Studio"], Retail: ["Boutique", "Concept Store"], Legal: ["Law Chambers", "Associates"] };
  const { webStatuses: WEB, pains: PAINS, services: SERVICES } = LOOKUPS;
  const prios: Priority[] = ["High", "Medium", "High", "Medium", "Low", "Medium"];
  const requests: RawRequest[] = specs.map((s, i) => ({ id: "r" + (i + 1), title: s[0], country: s[1], city: s[2], industry: s[3], category: s[3], keywords: s[3].toLowerCase() + ", " + s[2].toLowerCase(), qty: i === 5 ? 80 : 30, due: day(i === 5 ? 6 : -10 + i * 3), priority: prios[i], requestedBy: s[4], leadGen: s[5], notes: "", createdAt: day(-25 + i * 3) }));
  const outreach = ["u10", "u11", "u12", "u13", "u14", "u15", "u16", "u17", "u18", "u19", "u20", "u21"];
  const researchers = ["u7", "u8", "u9", "u6"];
  const cycle = ["Assigned", "Contacted", "Follow-up", "Interested", "Not Reachable", "Not Interested", "Meeting", "Proposal", "Contacted", "Negotiation", "Won", "Follow-up", "Assigned", "Interested"];
  const CH = ["Phone call", "Email", "Instagram DM", "Facebook DM"];
  const leads: RawLead[] = [];
  let k = 0;
  requests.forEach((r, ri) => {
    const count = [30, 28, 24, 22, 16, 0][ri];
    for (let i = 0; i < count; i++, k++) {
      const name = A[(i + ri * 2) % A.length] + " " + B[r.industry][i % 2] + (i >= 24 ? " " + r.city : "");
      const stage = ri <= 1 ? cycle[(i + ri * 3) % cycle.length] : ri === 2 ? (i < 8 ? cycle[i] : "Researched") : ri === 3 ? (i < 12 ? "Researched" : "In Research") : "New";
      const researched = !["New", "In Research"].includes(stage);
      const owned = researched && stage !== "Researched";
      const web = researched ? WEB[1 + ((i + ri) % 5)] : "Not checked";
      const slug = norm(name) + ri + i;
      const l: RawLead = {
        id: "l" + (k + 1), name, contact: ["Ali", "Sara", "John", "Fatima", "David", "Noura"][i % 6], phone: "+00 " + (3e6 + k * 137),
        email: i % 5 === 4 ? "" : "hello@" + slug + ".example", website: ["No website", "Social media only", "Not checked"].includes(web) ? "" : slug + ".example",
        social: i % 2 ? "@" + norm(name) : "", city: r.city, country: r.country, industry: r.industry, requestId: r.id, source: "Lead generation", uploadedBy: r.leadGen,
        stage, researcher: stage === "New" ? "" : researchers[(i + ri) % 4], owner: owned ? outreach[(i + ri * 4) % outreach.length] : "", webStatus: web,
        pains: researched ? [PAINS[(i + ri) % 9], PAINS[(i + ri + 4) % 9]] : [], services: researched ? [SERVICES[(i + ri) % 6]] : [],
        findings: researched ? "Checked website and social pages. " + (web === "No website" ? "Business relies on social media and directory listings." : "Clear room to improve the online experience.") : "",
        priority: (["High", "Medium", "Low"] as Priority[])[(i + ri) % 3], value: ["Interested", "Meeting", "Proposal", "Negotiation", "Won"].includes(stage) ? 900 + ((i * 350 + ri * 200) % 3600) : 0,
        nextDate: ["Follow-up", "Meeting"].includes(stage) ? day((i % 6) - 2) : "", dnc: false, lostReason: "", createdAt: day(-20 + ri * 3 + (i % 3)), history: [],
      };
      const at = (d: string) => d + "T10:00:00.000Z";
      l.history.push({ at: at(l.createdAt), by: r.leadGen, type: "Imported", text: 'Uploaded for request "' + r.title + '"' });
      if (researched) l.history.push({ at: at(day(-12 + ri)), by: l.researcher, type: "Research", text: l.findings });
      if (owned) l.history.push({ at: at(day(-9 + ri)), by: r.requestedBy, type: "Assignment", text: "Assigned to " + users.find((u) => u.id === l.owner)!.name });
      if (owned && stage !== "Assigned") l.history.push({ at: at(day(-(i % 8))), by: l.owner, type: CH[i % 4], outcome: stage, text: "Spoke about " + l.services[0].toLowerCase() + "." });
      leads.push(l);
    }
  });
  const tasks: RawTask[] = [];
  const T = (title: string, to: string, by: string, due: number, extra: Partial<RawTask> = {}) =>
    tasks.push({ id: "t" + (tasks.length + 1), title, to, by, due: day(due), priority: "Medium", status: "Open", ...extra });
  T("Generate 80 leads: Lahore Law Firms", "u5", "u3", 6, { requestId: "r6", priority: "High" });
  T("Research Manchester Salons batch", "u7", "u19", 1, { requestId: "r4" });
  T("Distribute researched leads: Riyadh Restaurants", "u2", "u7", 0, { requestId: "r3", priority: "High" });
  T("Weekly outreach report", "u13", "u2", 2);
  T("Follow up on pending replies", "u10", "u2", -1, { priority: "High" });
  leads.filter((l) => l.stage === "Follow-up").slice(0, 10).forEach((l) => T("Callback: " + l.name, l.owner, l.owner, 0, { due: l.nextDate, priority: "High", leadId: l.id }));
  return { requests, leads, tasks, imports: [] };
}

export const db2: Db2 = seed();

/* ---------- Output shapes ---------- */
export const outLead = (l: RawLead): Lead => {
  const { history: _h, ...rest } = l;
  return { ...rest, researcherName: uname(l.researcher), ownerName: uname(l.owner) };
};
export const outHistory = (l: RawLead): HistoryItem[] => [...l.history].reverse().map((h) => ({ ...h, byName: uname(h.by) || "—" }));
export const outTask = (t: RawTask): Task => ({ ...t, toName: uname(t.to), byName: uname(t.by), overdue: t.status !== "Done" && !!t.due && t.due < TODAY() });

export function reqStatus(r: RawRequest): RequestStatus {
  const ls = db2.leads.filter((l) => l.requestId === r.id);
  if (!ls.length) return "With lead generation";
  const c = (s: string) => ls.filter((l) => l.stage === s).length;
  if (c("New") === ls.length) return "Excel received";
  if (c("New") + c("In Research")) return "In research";
  if (c("Researched")) return "Ready to distribute";
  if (!ls.some((l) => l.owner)) return "In research"; // REVIEW FIX: all disqualified ≠ "In outreach"
  return "In outreach";
}

export function outRequest(r: RawRequest, me: User): LeadRequest {
  const ls = db2.leads.filter((l) => l.requestId === r.id);
  const c = (s: string) => ls.filter((l) => l.stage === s).length;
  const manage = isBoss(me) || r.requestedBy === me.id;
  return {
    ...r,
    requestedByName: uname(r.requestedBy),
    leadGenName: uname(r.leadGen),
    status: reqStatus(r),
    counts: { generated: ls.length, new: c("New"), inResearch: c("In Research"), researched: c("Researched"), distributed: ls.filter((l) => l.owner).length, won: c("Won") },
    can: { manage, upload: (r.leadGen === me.id || isBoss(me)) && permissionsFor(me).includes("import:run"), delete: manage && ls.length === 0 },
  };
}

/* ---------- Visibility ---------- */
export function visibleLeads(me: User) {
  if (permissionsFor(me).includes("leads:all")) return db2.leads;
  const mine = new Set(db2.requests.filter((r) => r.requestedBy === me.id || r.leadGen === me.id).map((r) => r.id));
  const won = hasWork(me, "finance", "delivery");
  return db2.leads.filter((l) => l.owner === me.id || l.researcher === me.id || l.uploadedBy === me.id || mine.has(l.requestId) || (won && l.stage === "Won"));
}

export const leadCan = (l: RawLead, me: User) => {
  const boss = isBoss(me);
  const worker = boss || l.owner === me.id, researcher = boss || l.researcher === me.id;
  return { editResearch: researcher, editDetails: worker || researcher, logActivity: worker, assign: permissionsFor(me).includes("leads:assign") };
};

/* ---------- Duplicates ---------- */
/** REVIEW FIX: placeholder values like "N/A", "-", "none" count as empty, so they never match each other. */
const JUNK = new Set(["", "na", "nil", "none", "null", "0", "notavailable", "nophone", "noemail", "nowebsite", "unknown", "tbc", "tba"]);
const key = (s: string) => {
  const n = norm(s);
  return JUNK.has(n) || /^0+$/.test(n) ? "" : n;
};
export const clean = (s: string) => (key(s) ? String(s).trim() : "");

type DupProbe = { name: string; city?: string; email?: string; phone?: string; website?: string };
export function findDup<T extends DupProbe>(list: T[], c: DupProbe): T | undefined {
  const e = key(c.email || ""), p = key(c.phone || ""), w = key(c.website || ""), n = key(c.name), ci = key(c.city || "");
  return list.find((x) => (e && key(x.email || "") === e) || (p && key(x.phone || "") === p) || (w && key(x.website || "") === w) || (n && key(x.name) === n && key(x.city || "") === ci));
}

/* ---------- Tasks & logs ---------- */
export const logH = (l: RawLead, by: string, type: string, text: string, outcome?: string) => l.history.push({ at: now(), by, type, text, outcome });
export const addTask = (t: Partial<RawTask> & { title: string; to: string; by: string }) =>
  db2.tasks.unshift({ id: uid("t"), status: "Open", priority: "Medium", due: day(2), ...t });
/** REVIEW FIX: hand-off tasks close themselves when the next step is done. */
export const closeTasks = (requestId: string, prefix: string) =>
  db2.tasks.forEach((t) => t.requestId === requestId && t.status === "Open" && t.title.startsWith(prefix) && (t.status = "Done"));

/* ---------- Assignment ---------- */
export function assignLeads(ids: string[], to: string, me: string, kind: "research" | "sales") {
  const set = new Set(ids);
  let c = 0;
  const reqs = new Set<string>();
  db2.leads.forEach((l) => {
    if (!set.has(l.id)) return;
    if (kind === "research") {
      l.researcher = to;
      if (l.stage === "New") l.stage = "In Research";
    } else {
      l.owner = to;
      if (["New", "In Research", "Researched"].includes(l.stage)) l.stage = "Assigned";
      db2.tasks.forEach((t) => t.leadId === l.id && t.status !== "Done" && (t.to = to));
    }
    logH(l, me, "Assignment", (kind === "research" ? "Research assigned to " : "Outreach assigned to ") + uname(to));
    if (l.requestId) reqs.add(l.requestId);
    c++;
  });
  if (!c) return 0;
  reqs.forEach((r) => closeTasks(r, kind === "research" ? "Assign research" : "Distribute researched leads"));
  addTask({ title: (kind === "research" ? "Research " : "Contact ") + c + " assigned lead(s)", to, by: me, due: day(kind === "research" ? 3 : 1), requestId: reqs.size === 1 ? [...reqs][0] : undefined, batch: kind });
  notify(to, c + " lead(s) assigned to you for " + (kind === "research" ? "research" : "outreach"), kind === "research" ? "research" : "outreach", me);
  addAudit(me, "Assigned " + c + " lead(s) to " + uname(to) + " (" + kind + ")");
  return c;
}

/**
 * Split leads between people.
 * Research: equal split. Sales — REVIEW FIX: each lead goes to someone who can use its contact
 * details (email → Email Outreach, phone → Cold Calling, social → Social), least-loaded first;
 * Sales Executives can take any lead. Falls back to an equal split if nobody fits.
 */
export function distribute(ids: string[], userIds: string[], me: string, kind: "research" | "sales") {
  const plan = new Map<string, string[]>(userIds.map((u) => [u, []]));
  const people = userIds.map((id) => db.users.find((u) => u.id === id)!).filter(Boolean);
  ids.forEach((id, j) => {
    const l = db2.leads.find((x) => x.id === id)!;
    let fit = people;
    if (kind === "sales") {
      const ok = people.filter((u) => hasWork(u, "closer") || (l.email && hasWork(u, "email")) || (l.phone && hasWork(u, "calling")) || (l.social && hasWork(u, "social")));
      fit = ok.length ? ok : people;
      fit = [...fit].sort((a, b) => plan.get(a.id)!.length - plan.get(b.id)!.length);
      plan.get(fit[0].id)!.push(id);
    } else plan.get(people[j % people.length].id)!.push(id);
  });
  let total = 0;
  plan.forEach((list, u) => list.length && (total += assignLeads(list, u, me, kind)));
  return total;
}

/* ---------- Import ---------- */
const guessStage = (s: string) => {
  const t = String(s).toLowerCase();
  const exact = LOOKUPS.stages.find((x) => x.toLowerCase() === t);
  if (exact) return exact;
  return /not.*interest/.test(t) ? "Not Interested" : /no.*answer|not.*reach|unreach|could not|switched off|busy/.test(t) ? "Not Reachable" : /follow|call.?back|later/.test(t) ? "Follow-up" : /meet/.test(t) ? "Meeting" : /interest/.test(t) ? "Interested" : /contact|sent/.test(t) ? "Contacted" : "";
};

export function checkRows(rows: ImportRow[]): ImportCheckRow[] {
  const seen: ImportRow[] = [];
  return rows.map((r) => {
    if (!r.name?.trim()) return { status: "Invalid", reason: "Business name missing" };
    if (!clean(r.phone) && !clean(r.email) && !clean(r.social)) return { status: "Invalid", reason: "No phone, email or social handle" }; // REVIEW FIX
    const dup = findDup(db2.leads, r);
    if (dup) return { status: "Duplicate", reason: "Already in CRM: " + dup.name, duplicateOf: dup.id };
    if (findDup(seen, r)) return { status: "Duplicate", reason: "Repeated inside this file" };
    seen.push(r);
    return { status: "Valid", reason: "" };
  });
}

export function runImport(me: User, requestId: string, file: string, rows: ImportRow[], fill: boolean) {
  const checked = checkRows(rows);
  const req = db2.requests.find((r) => r.id === requestId);
  let added = 0;
  rows.forEach((o, i) => {
    const c = checked[i];
    if (c.status === "Valid") {
      const owner = db.users.find((u) => norm(u.name) === norm(o.assigned))?.id || "";
      const stage = guessStage(o.status) || (owner ? "Assigned" : "New");
      const l: RawLead = {
        id: uid("l"), name: o.name.trim(), contact: clean(o.contact), phone: clean(o.phone), email: clean(o.email), website: clean(o.website), social: clean(o.social),
        city: clean(o.city) || req?.city || "", country: clean(o.country) || req?.country || "", industry: clean(o.industry) || req?.industry || "",
        requestId: requestId || "", source: "Excel import", uploadedBy: me.id, stage, researcher: "", owner, webStatus: clean(o.website) ? "Not checked" : clean(o.social) ? "Social media only" : "No website",
        pains: [], services: [], findings: "", priority: "Medium", value: 0, nextDate: "", dnc: false, lostReason: "", createdAt: TODAY(), history: [],
      };
      logH(l, me.id, "Imported", "From " + file);
      if (o.notes) logH(l, owner || me.id, "Internal note", o.notes);
      db2.leads.unshift(l);
      added++;
    } else if (c.status === "Duplicate" && c.duplicateOf && fill) {
      const l = db2.leads.find((x) => x.id === c.duplicateOf)!;
      (["contact", "phone", "email", "website", "social", "city", "country", "industry"] as const).forEach((k) => {
        if (!l[k] && clean(o[k])) l[k] = clean(o[k]);
      });
      if (o.notes) logH(l, me.id, "Internal note", o.notes);
    }
  });
  if (req && added) {
    const total = db2.leads.filter((l) => l.requestId === req.id).length;
    // REVIEW FIX: "Generate" task closes only when the quantity is reached
    if (total >= req.qty) closeTasks(req.id, "Generate");
    addTask({ title: "Assign research: " + req.title, to: req.requestedBy, by: me.id, requestId: req.id });
    notify(req.requestedBy, added + " leads received for " + req.title, "requests", me.id);
  }
  const rec = { id: uid("i"), at: now(), file, by: me.id, total: rows.length, added, dup: checked.filter((c) => c.status === "Duplicate").length, invalid: checked.filter((c) => c.status === "Invalid").length };
  db2.imports.unshift(rec);
  addAudit(me.id, "Imported " + added + " lead(s) from " + file);
  return { ...rec, byName: me.name };
}
