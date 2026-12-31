/** MSW mock API — Phases 3–5. See src/api/contract3.ts. */
import { http, HttpResponse } from "msw";
import type { User } from "@/api/contract";
import type { ActivityInput, Dashboard, EnquiryInput, ExportKind, ProposalInput, ProposalStatus } from "@/api/contract3";
import { addAudit, allRoles, db, hasWork, isBoss, notify, permissionsFor } from "./db";
import { addTask, db2, leadCan, logH, outHistory, outLead, outTask, RawLead, reqStatus, TODAY, visibleLeads } from "./db2";
import { captureEnquiry, createProposal, db3, LOOKUPS3, logActivity, outClient, outProposal, PIPE, proposalAction, setStage, wonRight } from "./db3";
import { err, guard } from "./handlers";

const B = "/api";
const ok = (v: unknown, status = 200) => HttpResponse.json(v as never, { status });
const uname = (id: string) => db.users.find((u) => u.id === id)?.name || "";
const has = (me: User, p: string) => permissionsFor(me).includes(p as never);
const detail = (l: RawLead, me: User) => ({ ...outLead(l), history: outHistory(l), can: leadCan(l, me) });
const lead = (id: string) => db2.leads.find((x) => x.id === id);
const money = (v: number) => db.settings.currency + " " + Math.round(v || 0).toLocaleString();
const sum = (ls: RawLead[]) => ls.reduce((s, l) => s + l.value, 0);
const worker = (l: RawLead, me: User) => isBoss(me) || l.owner === me.id;
const AFTER = ["Interested", "Meeting", "Proposal", "Negotiation", "Won"];

/* ---------- Shared calculations (dashboard, reports, exports) ---------- */
function teamStats(leads = db2.leads) {
  return db.users.filter((u) => u.active).map((u) => {
    const own = leads.filter((l) => l.owner === u.id), acts = leads.flatMap((l) => l.history.filter((h) => h.by === u.id)), won = own.filter((l) => l.stage === "Won");
    const tasks = db2.tasks.map(outTask).filter((t) => t.to === u.id && t.status === "Open");
    return {
      Employee: u.name,
      Roles: u.roles.map((r) => allRoles().find((x) => x.id === r)?.name || r).join(", "),
      "Leads assigned": own.length,
      Researched: acts.filter((h) => h.type === "Research").length,
      Calls: acts.filter((h) => h.type === "Phone call").length,
      Emails: acts.filter((h) => h.type === "Email").length,
      "Social DMs": acts.filter((h) => /DM|LinkedIn|WhatsApp/.test(h.type)).length,
      Interested: own.filter((l) => AFTER.includes(l.stage)).length,
      Won: won.length,
      Revenue: sum(won),
      "Open tasks": tasks.length,
      Overdue: tasks.filter((t) => t.overdue).length,
    };
  });
}
const count = <T,>(list: T[], fn: (x: T) => string | undefined) => {
  const m: Record<string, number> = {};
  list.forEach((x) => {
    const k = fn(x);
    if (k) m[k] = (m[k] || 0) + 1;
  });
  return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([label, c]) => ({ label, count: c }));
};
const leadRows = (list: RawLead[]) =>
  list.map((l) => ({
    "Business Name": l.name, "Contact Person": l.contact, Phone: l.phone, Email: l.email, Website: l.website, "Social Media": l.social, City: l.city, Country: l.country, Industry: l.industry,
    "Lead Request": db2.requests.find((r) => r.id === l.requestId)?.title || "", Source: l.source, Status: l.stage, "Website Status": l.webStatus, "Pain Points": l.pains.join(", "), Services: l.services.join(", "),
    Researcher: uname(l.researcher), "Assigned To": uname(l.owner), "Follow-up Date": l.nextDate, "Deal Value": l.value || "", Notes: [...l.history].reverse().find((h) => h.outcome)?.text || "",
  }));
const actRows = (list: RawLead[]) => list.flatMap((l) => l.history.map((h) => ({ Date: h.at.slice(0, 16).replace("T", " "), Business: l.name, By: uname(h.by), Type: h.type, Outcome: h.outcome || "", Notes: h.text })));
const taskRows = (me: User) => db2.tasks.map(outTask).filter((t) => isBoss(me) || t.to === me.id).map((t) => ({ Task: t.title, "Assigned To": t.toName, "Assigned By": t.byName, Due: t.due, Priority: t.priority, Status: t.overdue ? "Overdue" : t.status }));
const reqRows = () =>
  db2.requests.map((r) => {
    const x = db2.leads.filter((l) => l.requestId === r.id), won = x.filter((l) => l.stage === "Won");
    return { Request: r.title, Target: r.qty, Generated: x.length, "Sent to sales": x.filter((l) => l.owner).length, Interested: x.filter((l) => AFTER.includes(l.stage)).length, Won: won.length, Revenue: sum(won) };
  });

export const handlers3 = [
  http.get(B + "/lookups/sales", guard(null, () => ok(LOOKUPS3))),

  /* ---------- Phase 3 ---------- */
  http.post(B + "/leads/:id/activities", guard("page:leads", async ({ request, params, user }) => {
    const l = lead(params.id);
    if (!l) return err(404, "Lead not found.");
    if (!worker(l, user)) return err(403, "Only the sales owner or a manager can log outreach on this lead.");
    const a = (await request.json()) as ActivityInput;
    const note = a.channel === "Internal note";
    if (!LOOKUPS3.channels.includes(a.channel)) return err(400, "Choose the channel.", { channel: "Choose the channel" });
    if (!note && !LOOKUPS3.outcomes.some((o) => o.label === a.outcome)) return err(400, "Choose the outcome.", { outcome: "Choose the outcome" });
    if (note && !a.text?.trim()) return err(400, "Write the note.", { text: "Write the note" });
    if (!note && l.dnc) return err(409, "This business asked not to be contacted.");
    const needsDate = LOOKUPS3.outcomes.find((o) => o.label === a.outcome)?.needsDate;
    if (needsDate && !a.nextDate) return err(400, "Choose the follow-up or meeting date.", { nextDate: "Choose the date" });
    if (needsDate && a.nextDate < TODAY()) return err(400, "The date can't be in the past.", { nextDate: "The date can't be in the past" });
    logActivity(l, user, a);
    return ok(detail(l, user));
  })),
  http.get(B + "/follow-ups", guard("page:followups", ({ user }) =>
    ok(db2.leads.filter((l) => l.nextDate && !["Won", "Not Interested", "Disqualified"].includes(l.stage) && (isBoss(user) || l.owner === user.id)).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).map(outLead)),
  )),
  http.get(B + "/pipeline", guard("page:pipeline", ({ request, user }) => {
    const who = new URL(request.url).searchParams.get("owner");
    const list = db2.leads.filter((l) => PIPE.includes(l.stage) && (isBoss(user) ? !who || l.owner === who : l.owner === user.id));
    return ok(LOOKUPS3.pipelineStages.map(({ stage, label }) => {
      const x = list.filter((l) => l.stage === stage);
      return { stage, label, count: x.length, total: sum(x), leads: x.map(outLead) };
    }));
  })),
  http.post(B + "/leads/:id/stage", guard("page:leads", async ({ request, params, user }) => {
    const l = lead(params.id);
    if (!l) return err(404, "Lead not found.");
    if (!worker(l, user)) return err(403, "Only the sales owner or a manager can move this deal.");
    const { stage } = (await request.json()) as { stage: string };
    if (!PIPE.includes(stage)) return err(400, "Unknown stage.");
    if (stage === "Won") {
      const w = wonRight(l, user);
      if (!w.ok) return err(409, w.reason!);
    }
    setStage(l, stage, user.id);
    return ok(outLead(l));
  })),

  /* ---------- Phase 4: deal & proposals ---------- */
  http.get(B + "/leads/:id/deal", guard("page:leads", ({ params, user }) => {
    const l = lead(params.id);
    if (!l) return err(404, "Lead not found.");
    const w = wonRight(l, user);
    return ok({
      rights: { moveStage: worker(l, user), markWon: w.ok, markWonReason: w.reason, editValue: worker(l, user), createProposal: worker(l, user) },
      proposals: db3.proposals.filter((p) => p.leadId === l.id).map((p) => outProposal(p, user)),
    });
  })),
  http.patch(B + "/leads/:id/deal", guard("page:leads", async ({ request, params, user }) => {
    const l = lead(params.id);
    if (!l) return err(404, "Lead not found.");
    if (!worker(l, user)) return err(403, "Only the sales owner or a manager can edit this deal.");
    const b = (await request.json()) as { value?: number; lostReason?: string };
    if (b.value !== undefined) {
      if (!(b.value >= 0)) return err(400, "Enter a value of 0 or more.", { value: "Enter a value of 0 or more" });
      l.value = Math.round(b.value);
      if (db3.clients[l.id]) db3.clients[l.id].agreed = l.value;
    }
    if (b.lostReason !== undefined) {
      if (!LOOKUPS3.lostReasons.includes(b.lostReason)) return err(400, "Choose a reason.");
      l.lostReason = b.lostReason;
    }
    return ok(outLead(l));
  })),
  http.post(B + "/leads/:id/proposals", guard("page:leads", async ({ request, params, user }) => {
    const l = lead(params.id);
    if (!l) return err(404, "Lead not found.");
    if (!worker(l, user)) return err(403, "Only the sales owner or a manager can create proposals.");
    const b = (await request.json()) as ProposalInput;
    const fe: Record<string, string> = {};
    if (!b.title?.trim()) fe.title = "Enter a title";
    if (!(b.amount > 0)) fe.amount = "Enter a positive amount";
    if (!(b.discount >= 0 && b.discount <= 100)) fe.discount = "0 to 100";
    if (Object.keys(fe).length) return err(400, "Enter a title, a positive amount and a discount from 0 to 100.", fe);
    return ok(outProposal(createProposal(l, user, b.title.trim(), b.amount, b.discount), user), 201);
  })),
  http.get(B + "/proposals", guard("page:proposals", ({ request, user }) => {
    const st = new URL(request.url).searchParams.get("status");
    const mine = new Set(db2.leads.filter((l) => isBoss(user) || l.owner === user.id).map((l) => l.id));
    return ok(db3.proposals.filter((p) => mine.has(p.leadId) && (!st || p.status === st)).map((p) => outProposal(p, user)));
  })),
  http.post(B + "/proposals/:id/status", guard("page:leads", async ({ request, params, user }) => {
    const p = db3.proposals.find((x) => x.id === params.id);
    if (!p) return err(404, "Proposal not found.");
    const { action } = (await request.json()) as { action: ProposalStatus | "Approved" };
    const c = outProposal(p, user).can;
    const allowed = { Approved: c.approve, Sent: c.send, Accepted: c.accept, "Changes requested": c.requestChanges, Rejected: c.reject } as Record<string, boolean>;
    if (!allowed[action]) return err(403, "You can't do this on this proposal now.");
    proposalAction(p, user, action);
    return ok(outProposal(p, user));
  })),

  /* ---------- Phase 4: clients ---------- */
  http.get(B + "/clients", guard("page:clients", ({ user }) => ok(visibleLeads(user).filter((l) => l.stage === "Won" && db3.clients[l.id]).map((l) => outClient(l, user))))),
  http.post(B + "/clients/:id/payments", guard("page:clients", async ({ request, params, user }) => {
    const l = lead(params.id), c = db3.clients[params.id];
    if (!l || !c) return err(404, "Client not found.");
    if (!outClient(l, user).can.recordPayment) return err(403, "You can't record payments.");
    const { amount } = (await request.json()) as { amount: number };
    if (!(amount > 0) || amount > c.agreed - c.paid) return err(400, "Enter an amount between 1 and the balance.", { amount: "Between 1 and the balance" });
    c.paid += amount;
    c.checklist[1] = true;
    logH(l, user.id, "Payment", "Payment recorded: " + money(amount));
    addAudit(user.id, "Recorded payment " + money(amount) + " for " + l.name);
    return ok(outClient(l, user));
  })),
  http.patch(B + "/clients/:id/checklist", guard("page:clients", async ({ request, params, user }) => {
    const l = lead(params.id), c = db3.clients[params.id];
    if (!l || !c) return err(404, "Client not found.");
    if (!outClient(l, user).can.editChecklist) return err(403, "The checklist can't be changed now.");
    const { index, done } = (await request.json()) as { index: number; done: boolean };
    if (!(index >= 0 && index < c.checklist.length)) return err(400, "Unknown checklist item.");
    c.checklist[index] = done;
    return ok(outClient(l, user));
  })),
  http.post(B + "/clients/:id/handover", guard("page:clients", async ({ request, params, user }) => {
    const l = lead(params.id), c = db3.clients[params.id];
    if (!l || !c) return err(404, "Client not found.");
    const { action } = (await request.json()) as { action: "send" | "accept" | "return" };
    const can = outClient(l, user).can;
    if (action === "send") {
      if (!can.sendHandover) return err(403, "Complete the checklist to hand over.");
      c.handover = "Sent to delivery";
      logH(l, user.id, "Handover", "Sent to project delivery");
      db.users.filter((u) => hasWork(u, "delivery")).forEach((u) => {
        notify(u.id, "Handover to accept: " + l.name, "clients", user.id);
        addTask({ title: "Accept handover: " + l.name, to: u.id, by: user.id, leadId: l.id });
      });
    } else {
      if (!can.acceptHandover) return err(403, "Only the delivery team can do this.");
      c.handover = action === "accept" ? "Delivery accepted" : "Preparing";
      logH(l, user.id, "Handover", action === "accept" ? "Accepted by delivery" : "Returned for changes");
      if (action === "accept") db2.tasks.forEach((t) => t.leadId === l.id && /handover/i.test(t.title) && (t.status = "Done"));
      notify(l.owner, l.name + " handover " + (action === "accept" ? "accepted" : "returned"), "clients", user.id);
    }
    return ok(outClient(l, user));
  })),

  /* ---------- Phase 4: enquiries ---------- */
  http.get(B + "/enquiries", guard("page:enquiries", () => ok(db3.enquiries))),
  http.post(B + "/enquiries", guard("page:enquiries", async ({ request, user }) => {
    const f = (await request.json()) as EnquiryInput;
    if (!f.name?.trim() || !(f.email?.trim() || f.phone?.trim())) return err(400, "Name and email or phone are required.", { name: !f.name?.trim() ? "Required" : "" });
    return ok(captureEnquiry(f, user.id), 201);
  })),
  http.post(B + "/enquiries/:id/replied", guard("page:enquiries", ({ params, user }) => {
    const e = db3.enquiries.find((x) => x.id === params.id);
    if (!e) return err(404, "Enquiry not found.");
    e.status = "Replied";
    if (!e.leadId) {
      const x = captureEnquiry({ site: e.site, name: e.name, company: e.company, phone: e.phone, email: e.email, service: e.service, message: e.message }, user.id);
      db3.enquiries = db3.enquiries.filter((y) => y.id !== x.id);
      e.leadId = x.leadId;
    }
    db2.tasks.forEach((t) => t.leadId === e.leadId && t.title.startsWith("Reply to website enquiry") && (t.status = "Done"));
    return ok(e);
  })),

  /* ---------- Phase 5: dashboard ---------- */
  http.get(B + "/dashboard", guard("page:dashboard", ({ user }) => {
    const boss = isBoss(user);
    const leads = visibleLeads(user);
    const tasks = db2.tasks.map(outTask).filter((t) => (boss || t.to === user.id) && t.status === "Open").sort((a, b) => a.due.localeCompare(b.due));
    const scope = boss ? leads : leads.filter((l) => l.owner === user.id);
    const n = (s: string[]) => scope.filter((l) => s.includes(l.stage)).length;
    const won = scope.filter((l) => l.stage === "Won"), open = scope.filter((l) => ["Interested", "Meeting", "Proposal", "Negotiation"].includes(l.stage));
    const contacted = scope.filter((l) => !["New", "In Research", "Researched", "Assigned", "Disqualified"].includes(l.stage)).length;
    const overdue = tasks.filter((t) => t.overdue).length;
    const kpis: Dashboard["kpis"] = [];
    if (boss)
      kpis.push(
        { label: "Total leads", value: String(leads.length), sub: db2.requests.length + " lead requests", color: "#6366f1", page: "leads" },
        { label: "Contacted", value: String(contacted), sub: n(["Assigned"]) + " still waiting", color: "#06b6d4", page: "outreach" },
        { label: "Open pipeline", value: money(sum(open)), sub: open.length + " deals", color: "#f59e0b", page: "pipeline" },
        { label: "Revenue won", value: money(sum(won)), sub: won.length + " clients", color: "#10b981", page: "clients" },
        { label: "Conversion", value: (contacted ? Math.round((won.length / contacted) * 100) : 0) + "%", sub: "won ÷ contacted", color: "#8b5cf6", page: "reports" },
        { label: "Overdue tasks", value: String(overdue), sub: tasks.length + " open", color: "#ef4444", page: "tasks" },
      );
    else {
      kpis.push({ label: "My open tasks", value: String(tasks.length), sub: overdue + " overdue", color: "#6366f1", page: "tasks" });
      if (hasWork(user, "leadgen"))
        kpis.push(
          { label: "Requests for me", value: String(db2.requests.filter((r) => r.leadGen === user.id && reqStatus(r) === "With lead generation").length), sub: "waiting for Excel", color: "#f59e0b", page: "requests" },
          { label: "Leads I uploaded", value: String(leads.filter((l) => l.uploadedBy === user.id).length), color: "#10b981", page: "leads" },
        );
      if (hasWork(user, "research")) kpis.push({ label: "To research", value: String(leads.filter((l) => l.researcher === user.id && l.stage === "In Research").length), color: "#06b6d4", page: "research" });
      if (has(user, "page:outreach"))
        kpis.push(
          { label: "My leads", value: String(scope.length), sub: n(["Assigned"]) + " not contacted", color: "#06b6d4", page: "outreach" },
          { label: "Follow-ups due", value: String(scope.filter((l) => l.nextDate && l.nextDate <= TODAY() && !["Won", "Not Interested"].includes(l.stage)).length), sub: "today or earlier", color: "#f59e0b", page: "followups" },
          { label: "Interested", value: String(n(["Interested", "Meeting", "Proposal", "Negotiation"])), sub: money(sum(open)), color: "#10b981", page: "pipeline" },
          { label: "Won", value: String(won.length), sub: money(sum(won)), color: "#8b5cf6", page: "clients" },
        );
      if (hasWork(user, "finance")) kpis.push({ label: "Outstanding", value: money(Object.values(db3.clients).reduce((s, c) => s + c.agreed - c.paid, 0)), sub: "unpaid balance", color: "#ef4444", page: "clients" });
      if (hasWork(user, "delivery")) kpis.push({ label: "Handovers to accept", value: String(Object.values(db3.clients).filter((c) => c.handover === "Sent to delivery").length), color: "#f59e0b", page: "clients" });
    }
    const d: Dashboard = {
      kpis,
      alerts: boss
        ? [
            { count: db2.leads.filter((l) => l.stage === "Researched").length, text: "Researched leads waiting to be distributed", page: "requests" },
            { count: db3.proposals.filter((p) => p.status === "Needs approval").length, text: "Proposals waiting for approval", page: "proposals" },
            { count: db3.enquiries.filter((e) => e.status === "New").length, text: "Website enquiries not answered", page: "enquiries" },
            { count: Object.values(db3.clients).filter((c) => c.agreed > c.paid).length, text: "Clients with unpaid balance", page: "clients" },
          ]
        : [],
      tasks: tasks.slice(0, 7),
      tasksTitle: boss ? "Team tasks due" : "My tasks",
      funnelTitle: boss ? "Company funnel" : "My funnel",
      funnel: scope.length
        ? [
            { label: "Generated", count: scope.length },
            { label: "Researched", count: scope.filter((l) => !["New", "In Research", "Disqualified"].includes(l.stage)).length },
            { label: "Contacted", count: contacted },
            { label: "Interested", count: n(AFTER) },
            { label: "Meeting or later", count: n(["Meeting", "Proposal", "Negotiation", "Won"]) },
            { label: "Won", count: won.length },
          ]
        : [],
      workload: boss ? teamStats().filter((s) => s["Leads assigned"]).sort((a, b) => b["Leads assigned"] - a["Leads assigned"]).slice(0, 8).map((s) => ({ name: s.Employee, count: s["Leads assigned"] })) : [],
      requests: boss ? db2.requests.map((r) => ({ id: r.id, title: r.title, generated: db2.leads.filter((l) => l.requestId === r.id).length, qty: r.qty, status: reqStatus(r) })) : [],
    };
    return ok(d);
  })),

  /* ---------- Phase 5: reports ---------- */
  http.get(B + "/reports", guard("page:reports", ({ request }) => {
    const u = new URL(request.url).searchParams, from = u.get("from"), rq = u.get("requestId");
    const leads = db2.leads.filter((l) => (!from || l.createdAt >= from) && (!rq || l.requestId === rq));
    return ok({
      pipeline: LOOKUPS3.pipelineStages.map((p) => ({ label: p.label, count: leads.filter((l) => l.stage === p.stage).length })),
      outcomes: count(leads.flatMap((l) => l.history), (h) => h.outcome),
      sources: count(leads, (l) => l.source),
      lostReasons: count(leads.filter((l) => l.stage === "Not Interested"), (l) => l.lostReason),
      requests: reqRows(),
      team: teamStats(leads),
    });
  })),

  /* ---------- Phase 5: exports ---------- */
  http.get(B + "/exports/:kind", guard(null, ({ params, request, user }) => {
    const kind = params.kind as ExportKind;
    const u = new URL(request.url).searchParams;
    const boss = isBoss(user);
    let leads = visibleLeads(user);
    if (u.get("requestId")) leads = leads.filter((l) => l.requestId === u.get("requestId"));
    if (u.get("ids")) {
      const ids = new Set(u.get("ids")!.split(","));
      leads = leads.filter((l) => ids.has(l.id));
    }
    const day = TODAY();
    const proposals = () => db3.proposals.filter((p) => leads.some((l) => l.id === p.leadId)).map((p) => ({ Business: lead(p.leadId)?.name || "", Title: p.title, Amount: p.amount, "Discount %": p.discount, Status: p.status, Owner: uname(p.by) }));
    const clients = () => leads.filter((l) => db3.clients[l.id]).map((l) => ({ Business: l.name, Agreed: db3.clients[l.id].agreed, Received: db3.clients[l.id].paid, Handover: db3.clients[l.id].handover }));
    const managerOnly = ["team", "proposals", "clients", "report"].includes(kind);
    if (managerOnly && !boss && !(kind === "report" && has(user, "page:reports"))) return err(403, "You can't export this.");
    const sheets: Record<string, Record<string, string | number>[]> =
      kind === "leads" ? { Leads: leadRows(leads) }
      : kind === "activities" ? { Activities: actRows(leads) }
      : kind === "tasks" ? { Tasks: taskRows(user) }
      : kind === "team" ? { "Team performance": teamStats() }
      : kind === "proposals" ? { Proposals: proposals() }
      : kind === "clients" ? { Clients: clients() }
      : kind === "report" ? { "Team performance": teamStats(), "Lead requests": reqRows(), Outcomes: count(db2.leads.flatMap((l) => l.history), (h) => h.outcome).map((o) => ({ Outcome: o.label, Count: o.count })) }
      : { Leads: leadRows(leads), Activities: actRows(leads), Tasks: taskRows(user), ...(boss ? { "Team performance": teamStats(), Proposals: proposals(), Clients: clients() } : {}) };
    const base = u.get("requestId") ? (db2.requests.find((r) => r.id === u.get("requestId"))?.title || "request").replace(/[^\w]+/g, "-") : kind === "workbook" ? "crm-full-workbook" : kind === "report" ? "sales-report" : kind;
    return ok({ fileName: base + "-" + day + ".xlsx", sheets });
  })),

  /* ---------- Phase 5: workflow ---------- */
  http.get(B + "/workflow", guard("page:process", () => {
    const c = (s: string[]) => db2.leads.filter((l) => s.includes(l.stage)).length;
    return ok([
      { title: "Target identification", description: "Sales team member creates a lead request", count: db2.requests.length + " requests" },
      { title: "Lead generation", description: "Generator uploads Excel against the request", count: c(["New"]) + " new" },
      { title: "Research & qualification", description: "Researcher records pain points, returns to requester", count: c(["In Research"]) + " in research" },
      { title: "Distribution", description: "Requester splits leads across the team", count: c(["Researched"]) + " waiting" },
      { title: "Outreach", description: "Calls, emails, social DMs", count: c(["Assigned", "Contacted", "Not Reachable"]) + " active" },
      { title: "Follow-up", description: "Callbacks and meetings", count: c(["Follow-up", "Meeting"]) + " scheduled" },
      { title: "Proposal & negotiation", description: "Quotations, approvals", count: c(["Proposal", "Negotiation"]) + " open" },
      { title: "Conversion & onboarding", description: "Payment, checklist, handover", count: c(["Won"]) + " won" },
    ]);
  })),
];

