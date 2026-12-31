/**
 * MOCK DATA + RULES for Phases 3–5. Same behaviour as the design prototype.
 * "ON HOLD" marks the Won / payment / discount-approval rules management still has to confirm.
 * "REVIEW FIX" marks fixes from the prototype review.
 */
import type { User } from "@/api/contract";
import type { Client, Enquiry, Lookups3, Proposal, ProposalStatus } from "@/api/contract3";
import { db, hasWork, isBoss, notify } from "./db";
import { addTask, db2, day, logH, now, RawLead, TODAY, uid } from "./db2";

export const LOOKUPS3: Lookups3 = {
  channels: ["Phone call", "Email", "Instagram DM", "Facebook DM", "LinkedIn", "WhatsApp", "Meeting / consultation", "Internal note"],
  outcomes: [
    { label: "Interested", needsDate: false },
    { label: "Not interested", needsDate: false },
    { label: "Could not be reached", needsDate: false },
    { label: "Follow-up / callback required", needsDate: true },
    { label: "Agreed to a meeting", needsDate: true },
    { label: "Message sent, awaiting reply", needsDate: false },
    { label: "Asked not to be contacted", needsDate: false },
  ],
  pipelineStages: [
    { stage: "Interested", label: "Interested" },
    { stage: "Meeting", label: "Meeting" },
    { stage: "Proposal", label: "Proposal" },
    { stage: "Negotiation", label: "Negotiation" },
    { stage: "Won", label: "Won" },
    { stage: "Not Interested", label: "Lost" },
  ],
  lostReasons: ["Price", "Budget", "Chose competitor", "Timing", "No response", "No need", "Other"],
  proposalStatuses: ["Draft", "Needs approval", "Sent", "Changes requested", "Accepted", "Rejected"],
  enquirySites: ["takweendigitalservices.co.uk", "thexenoagency.com"], // same as the design; the brief wants a TDS / Takween Connect label — API to confirm
};
export const OUTCOME_STAGE: Record<string, string> = {
  Interested: "Interested",
  "Not interested": "Not Interested",
  "Could not be reached": "Not Reachable",
  "Follow-up / callback required": "Follow-up",
  "Agreed to a meeting": "Meeting",
  "Message sent, awaiting reply": "Contacted",
  "Asked not to be contacted": "Not Interested",
};
export const PIPE = LOOKUPS3.pipelineStages.map((p) => p.stage);
export const ONB = ["Signed proposal / contract", "Advance payment received", "Scope confirmed", "Brand assets & content", "Domain / hosting access", "Delivery owner named", "Kickoff meeting booked"];

type RawProposal = Omit<Proposal, "leadName" | "byName" | "can">;
type RawClient = { agreed: number; paid: number; checklist: boolean[]; handover: Client["handover"]; wonAt: string };
export interface Db3 {
  proposals: RawProposal[];
  clients: Record<string, RawClient>;
  enquiries: Enquiry[];
}

function seed(): Db3 {
  const proposals: RawProposal[] = [];
  const clients: Db3["clients"] = {};
  db2.leads.forEach((l, i) => {
    if (l.stage === "Not Interested") l.lostReason = LOOKUPS3.lostReasons[i % 6];
    if (["Proposal", "Negotiation", "Won"].includes(l.stage))
      proposals.push({ id: "p" + l.id, leadId: l.id, title: (l.services[0] || "Website") + " package", amount: l.value, discount: i % 4 === 0 ? 20 : 5, status: l.stage === "Won" ? "Accepted" : i % 4 === 0 ? "Needs approval" : "Sent", by: l.owner, at: day(-4) });
    if (l.stage === "Won") clients[l.id] = { agreed: l.value, paid: Math.round(l.value / 2), checklist: [true, true, i % 2 === 0, false, false, false, false], handover: "Preparing", wonAt: day(-(i % 12)) };
  });
  const enquiries: Enquiry[] = [{ id: "e1", site: "takweendigitalservices.co.uk", name: "Imran Saeed", company: "Harbour Bakery", phone: "+00 5550101", email: "imran@harbourbakery.example", service: "E-commerce / Shopify", message: "We want online ordering.", at: TODAY() + "T09:10:00.000Z", status: "New", leadId: "" }];
  return { proposals, clients, enquiries };
}
export const db3: Db3 = seed();

const uname = (id: string) => db.users.find((u) => u.id === id)?.name || "";
const worker = (l: RawLead, me: User) => isBoss(me) || l.owner === me.id;

/* ---------- Stage ---------- */
/** ON HOLD: current rule (from the design) = owner or manager, and a deal value must be set. */
export function wonRight(l: RawLead, me: User) {
  if (!worker(l, me)) return { ok: false, reason: "Only the sales owner or a manager can do this." };
  if (!l.value) return { ok: false, reason: "Enter the deal value before marking it Won." };
  return { ok: true, reason: undefined };
}

export function setStage(l: RawLead, stage: string, me: string) {
  if (l.stage === stage) return;
  logH(l, me, "Stage change", l.stage + " → " + stage);
  l.stage = stage;
  if (stage === "Won" && !db3.clients[l.id]) {
    db3.clients[l.id] = { agreed: l.value, paid: 0, checklist: ONB.map(() => false), handover: "Preparing", wonAt: TODAY() };
    db.users.filter((u) => hasWork(u, "finance")).forEach((u) => {
      notify(u.id, "New client won: " + l.name + " — record payment", "clients", me);
      addTask({ title: "Collect advance payment: " + l.name, to: u.id, by: me, leadId: l.id, priority: "High" });
    });
  }
}

/** Log one call / email / DM. Updates timeline, stage, tasks and (through them) reports in one go. */
export function logActivity(l: RawLead, me: User, a: { channel: string; outcome: string; text: string; nextDate: string }) {
  const note = a.channel === "Internal note";
  logH(l, me.id, a.channel, a.text, note ? undefined : a.outcome);
  if (note) return;
  let s = OUTCOME_STAGE[a.outcome];
  // REVIEW FIX: a later-stage deal doesn't fall back to Contacted / Not Reachable / Follow-up
  if (["Interested", "Meeting", "Proposal", "Negotiation", "Won"].includes(l.stage) && ["Contacted", "Not Reachable", "Follow-up"].includes(s)) s = l.stage;
  setStage(l, s, me.id);
  if (s === "Not Interested") l.lostReason = l.lostReason || "No need";
  if (a.outcome === "Asked not to be contacted") l.dnc = true;
  const needsDate = LOOKUPS3.outcomes.find((o) => o.label === a.outcome)?.needsDate;
  l.nextDate = needsDate ? a.nextDate : ""; // REVIEW FIX: no callback for "Not interested" etc.
  db2.tasks.forEach((t) => t.leadId === l.id && t.status === "Open" && (t.status = "Done"));
  if (needsDate) addTask({ title: (a.outcome === "Agreed to a meeting" ? "Meeting: " : "Callback: ") + l.name, to: l.owner || me.id, by: me.id, due: a.nextDate, priority: "High", leadId: l.id });
  if (["Interested", "Meeting"].includes(s) && s === OUTCOME_STAGE[a.outcome])
    db.users.filter((u) => hasWork(u, "manager")).forEach((u) => notify(u.id, l.name + " is " + (s === "Meeting" ? "ready for a meeting" : "interested"), "pipeline", me.id));
}

/* ---------- Proposals ---------- */
export function outProposal(p: RawProposal, me: User): Proposal {
  const l = db2.leads.find((x) => x.id === p.leadId)!;
  const w = !!l && worker(l, me);
  return {
    ...p,
    leadName: l?.name || "—",
    byName: uname(p.by),
    can: {
      approve: p.status === "Needs approval" && isBoss(me), // ON HOLD
      send: p.status === "Draft" && w,
      accept: ["Sent", "Changes requested"].includes(p.status) && w,
      requestChanges: p.status === "Sent" && w,
      reject: ["Sent", "Changes requested"].includes(p.status) && w,
    },
  };
}

export function createProposal(l: RawLead, me: User, title: string, amount: number, discount: number) {
  const need = discount > db.settings.discountApprovalAbove && !isBoss(me); // ON HOLD
  const p: RawProposal = { id: uid("p"), leadId: l.id, title, amount, discount, status: need ? "Needs approval" : "Draft", by: me.id, at: TODAY() };
  db3.proposals.push(p);
  l.value = Math.round(amount * (1 - discount / 100));
  setStage(l, "Proposal", me.id);
  if (need) db.users.filter((u) => hasWork(u, "manager", "admin")).forEach((u) => notify(u.id, "Proposal needs approval: " + l.name, "proposals", me.id));
  return p;
}

export function proposalAction(p: RawProposal, me: User, action: ProposalStatus | "Approved") {
  const l = db2.leads.find((x) => x.id === p.leadId)!;
  const next: ProposalStatus = action === "Approved" ? "Draft" : action; // approved proposals go back to Draft, ready to send
  p.status = next;
  logH(l, me.id, "Proposal", p.title + ": " + action);
  if (next === "Sent") setStage(l, "Proposal", me.id);
  if (next === "Accepted") {
    l.value = Math.round(p.amount * (1 - p.discount / 100));
    setStage(l, "Won", me.id); // ON HOLD: the design marks Won as soon as a proposal is accepted
  }
  if (next === "Changes requested") setStage(l, "Negotiation", me.id);
  notify(p.by, l.name + " proposal: " + action, "proposals", me.id);
}

/* ---------- Clients ---------- */
export function outClient(l: RawLead, me: User): Client {
  const c = db3.clients[l.id];
  const done = c.checklist.every(Boolean);
  const money = isBoss(me) || hasWork(me, "finance");
  return {
    leadId: l.id,
    name: l.name,
    ownerName: uname(l.owner),
    wonAt: c.wonAt,
    agreed: c.agreed,
    paid: c.paid,
    balance: c.agreed - c.paid,
    checklist: ONB.map((label, i) => ({ label, done: c.checklist[i] })),
    handover: c.handover,
    can: {
      recordPayment: money && c.agreed - c.paid > 0, // ON HOLD
      editChecklist: c.handover === "Preparing" && (worker(l, me) || money),
      sendHandover: c.handover === "Preparing" && done && (worker(l, me) || money),
      acceptHandover: c.handover === "Sent to delivery" && (isBoss(me) || hasWork(me, "delivery")),
    },
  };
}

/* ---------- Enquiries ---------- */
export function captureEnquiry(f: Omit<Enquiry, "id" | "at" | "status" | "leadId">, me: string) {
  const name = f.company || f.name;
  const key = (s: string) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  let l = db2.leads.find((x) => (f.email && key(x.email) === key(f.email)) || (f.phone && key(x.phone) === key(f.phone)) || key(x.name) === key(name));
  if (!l) {
    const load = (id: string) => db2.leads.filter((x) => x.owner === id).length;
    const owner = db.users.filter((u) => u.active && hasWork(u, "closer")).map((u) => u.id).sort((a, b) => load(a) - load(b))[0] || me;
    l = { id: uid("l"), name, contact: f.name, phone: f.phone, email: f.email, website: "", social: "", city: "", country: "", industry: "", requestId: "", source: "Website enquiry", uploadedBy: me, stage: "Interested", researcher: "", owner, webStatus: "Not checked", pains: [], services: [f.service], findings: "", priority: "High", value: 0, nextDate: "", dnc: false, lostReason: "", createdAt: TODAY(), history: [] };
    db2.leads.unshift(l);
  }
  logH(l, me, "Website enquiry", f.service + ": " + f.message);
  addTask({ title: "Reply to website enquiry: " + name, to: l.owner || me, by: me, due: TODAY(), priority: "High", leadId: l.id });
  notify(l.owner, "New website enquiry: " + name, "enquiries", me);
  const e: Enquiry = { ...f, id: uid("e"), company: name, at: now(), status: "New", leadId: l.id };
  db3.enquiries.unshift(e);
  return e;
}
