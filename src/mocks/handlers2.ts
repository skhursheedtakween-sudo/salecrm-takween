/** MSW mock API — Phase 2 endpoints. See src/api/contract2.ts. */
import { http, HttpResponse } from "msw";
import type { User } from "@/api/contract";
import type { BulkAssignInput, DistributeInput, ImportInput, ImportRow, LeadInput, LeadRequestInput, ResearchInput, TaskInput } from "@/api/contract2";
import { addAudit, db, hasWork, isBoss, notify, permissionsFor } from "./db";
import { addTask, assignLeads, checkRows, closeTasks, db2, distribute, findDup, leadCan, logH, LOOKUPS, outHistory, outLead, outRequest, outTask, RawLead, runImport, TODAY, uid, visibleLeads } from "./db2";
import { err, guard } from "./handlers";

const B = "/api";
const ok = (v: unknown, status = 200) => HttpResponse.json(v as never, { status });
const none = () => new HttpResponse(null, { status: 204 });
const uname = (id: string) => db.users.find((u) => u.id === id)?.name || "";
const has = (me: User, p: string) => permissionsFor(me).includes(p as never);
const detail = (l: RawLead, me: User) => ({ ...outLead(l), history: outHistory(l), can: leadCan(l, me) });
const manages = (me: User, requestId: string) => isBoss(me) || db2.requests.find((r) => r.id === requestId)?.requestedBy === me.id;
const OUTREACH_WORK = ["email", "calling", "social", "closer"] as const;

const TABS: Record<string, [string, string, (l: RawLead) => boolean][]> = {
  research: [["pending", "Pending", (l) => l.stage === "In Research"], ["returned", "Returned to requester", (l) => l.stage === "Researched"], ["all", "All researched by team", () => true]],
  outreach: [
    ["all", "All", () => true], ["new", "Not contacted", (l) => l.stage === "Assigned"], ["contacted", "Contacted", (l) => l.stage === "Contacted"], ["followup", "Follow-up", (l) => l.stage === "Follow-up"],
    ["interested", "Interested", (l) => l.stage === "Interested"], ["meeting", "Meeting", (l) => l.stage === "Meeting"], ["unreachable", "Not reachable", (l) => l.stage === "Not Reachable"], ["lost", "Not interested", (l) => l.stage === "Not Interested"],
  ],
  all: [],
};

function validRequest(b: LeadRequestInput) {
  const fe: Record<string, string> = {};
  if (!b.country?.trim()) fe.country = "Enter the country";
  if (!b.city?.trim()) fe.city = "Enter the city";
  if (!b.industry?.trim()) fe.industry = "Enter the industry";
  if (!(Number(b.qty) > 0)) fe.qty = "Enter a quantity above 0";
  const lg = db.users.find((u) => u.id === b.leadGen);
  if (!lg || !lg.active || !hasWork(lg, "leadgen")) fe.leadGen = "Choose a lead generator";
  return Object.keys(fe).length ? err(400, "Country, city, industry, quantity and lead generator are required.", fe) : null;
}

export const handlers2 = [
  http.get(B + "/lookups", guard(null, () => ok(LOOKUPS))),
  http.get(B + "/staff", guard(null, ({ request }) => {
    const work = (new URL(request.url).searchParams.get("work") || "").split(",").filter(Boolean);
    return ok(db.users.filter((u) => u.active && (!work.length || hasWork(u, ...(work as never[])))).map((u) => ({ id: u.id, name: u.name, roles: u.roles })));
  })),

  /* ---------- Lead requests ---------- */
  http.get(B + "/lead-requests", guard("page:requests", ({ user }) =>
    ok(db2.requests.filter((r) => isBoss(user) || r.requestedBy === user.id || r.leadGen === user.id || db2.leads.some((l) => l.requestId === r.id && l.researcher === user.id)).map((r) => outRequest(r, user))),
  )),
  http.post(B + "/lead-requests", guard("requests:create", async ({ request, user }) => {
    const b = (await request.json()) as LeadRequestInput;
    const e = validRequest(b);
    if (e) return e;
    const id = uid("r"), title = b.title?.trim() || b.city.trim() + " " + b.industry.trim();
    const r = { ...b, id, title, qty: Number(b.qty), requestedBy: user.id, createdAt: TODAY() };
    db2.requests.unshift(r);
    addTask({ title: "Generate " + r.qty + " leads: " + title, to: b.leadGen, by: user.id, due: b.due, priority: b.priority, requestId: id });
    notify(b.leadGen, "New lead request: " + title, "requests", user.id);
    addAudit(user.id, "Created lead request: " + title);
    return ok(outRequest(r, user), 201);
  })),
  http.patch(B + "/lead-requests/:id", guard("page:requests", async ({ request, params, user }) => {
    const r = db2.requests.find((x) => x.id === params.id);
    if (!r) return err(404, "Request not found.");
    if (!manages(user, r.id)) return err(403, "Only the requester or a manager can edit this request.");
    const b = (await request.json()) as LeadRequestInput;
    const e = validRequest(b);
    if (e) return e;
    const moved = r.leadGen !== b.leadGen;
    Object.assign(r, b, { title: b.title?.trim() || b.city + " " + b.industry, qty: Number(b.qty) });
    db2.tasks.forEach((t) => t.requestId === r.id && t.status === "Open" && t.title.startsWith("Generate") && Object.assign(t, { to: r.leadGen, due: r.due, priority: r.priority, title: "Generate " + r.qty + " leads: " + r.title }));
    if (moved) notify(r.leadGen, "Lead request assigned to you: " + r.title, "requests", user.id);
    addAudit(user.id, "Edited lead request: " + r.title);
    return ok(outRequest(r, user));
  })),
  http.delete(B + "/lead-requests/:id", guard("page:requests", ({ params, user }) => {
    const r = db2.requests.find((x) => x.id === params.id);
    if (!r) return err(404, "Request not found.");
    if (!manages(user, r.id)) return err(403, "Only the requester or a manager can delete this request.");
    if (db2.leads.some((l) => l.requestId === r.id)) return err(409, "To delete this request, first delete its leads.");
    db2.requests = db2.requests.filter((x) => x.id !== r.id);
    db2.tasks = db2.tasks.filter((t) => t.requestId !== r.id);
    addAudit(user.id, "Deleted lead request: " + r.title);
    return none();
  })),
  http.post(B + "/lead-requests/:id/distribute", guard("page:requests", async ({ request, params, user }) => {
    if (!manages(user, params.id)) return err(403, "Only the requester or a manager can assign these leads.");
    const b = (await request.json()) as DistributeInput;
    if (!b.userIds?.length) return err(400, "Choose at least one person.");
    const work = b.kind === "research" ? ["research"] : [...OUTREACH_WORK];
    const bad = b.userIds.find((id) => !db.users.find((u) => u.id === id && u.active && hasWork(u, ...(work as never[]))));
    if (bad) return err(400, uname(bad) + " can't take this work.");
    const ids = db2.leads.filter((l) => l.requestId === params.id && l.stage === (b.kind === "research" ? "New" : "Researched")).map((l) => l.id);
    if (!ids.length) return err(409, "There are no leads waiting for this step.");
    return ok({ assigned: distribute(ids, b.userIds, user.id, b.kind) });
  })),
  http.get(B + "/lead-requests/:id/assignments", guard("page:requests", ({ params }) => {
    const r = db2.requests.find((x) => x.id === params.id);
    if (!r) return err(404, "Request not found.");
    const ls = db2.leads.filter((l) => l.requestId === r.id);
    const groups = (kind: "research" | "sales", keyName: "researcher" | "owner", movable: (l: RawLead) => boolean, removable: (l: RawLead) => boolean) =>
      [...new Set(ls.map((l) => l[keyName]).filter(Boolean))].map((id) => {
        const all = ls.filter((l) => l[keyName] === id);
        return { kind, userId: id, name: uname(id), total: all.length, open: all.filter(movable).length, removable: all.filter(removable).length };
      });
    return ok([
      { kind: "leadgen", userId: r.leadGen, name: uname(r.leadGen), total: ls.length, open: 1, removable: 0 },
      ...groups("research", "researcher", (l) => l.stage === "In Research", (l) => l.stage === "In Research"),
      ...groups("sales", "owner", (l) => l.stage !== "Won", (l) => l.stage === "Assigned"),
    ]);
  })),
  http.post(B + "/lead-requests/:id/assignments/change", guard("page:requests", async ({ request, params, user }) => {
    const r = db2.requests.find((x) => x.id === params.id);
    if (!r) return err(404, "Request not found.");
    if (!manages(user, r.id)) return err(403, "Only the requester or a manager can change assignments.");
    const b = (await request.json()) as { kind: "leadgen" | "research" | "sales"; fromUserId: string; toUserId: string };
    const to = db.users.find((u) => u.id === b.toUserId && u.active);
    if (!to || b.toUserId === b.fromUserId) return err(400, "Choose a different person.");
    if (b.kind === "leadgen") {
      if (!hasWork(to, "leadgen")) return err(400, to.name + " is not a lead generator.");
      r.leadGen = to.id;
      db2.tasks.forEach((t) => t.requestId === r.id && t.status === "Open" && t.title.startsWith("Generate") && (t.to = to.id));
      notify(to.id, "Lead request assigned to you: " + r.title, "requests", user.id);
      addAudit(user.id, r.title + ": lead generator changed to " + to.name);
      return ok({ moved: 1 });
    }
    let c = 0;
    db2.leads.forEach((l) => {
      if (l.requestId !== r.id) return;
      if (b.kind === "research" && l.researcher === b.fromUserId && l.stage === "In Research") l.researcher = to.id;
      else if (b.kind === "sales" && l.owner === b.fromUserId && l.stage !== "Won") {
        l.owner = to.id;
        db2.tasks.forEach((t) => t.leadId === l.id && t.status === "Open" && (t.to = to.id));
      } else return;
      logH(l, user.id, "Assignment", "Changed from " + uname(b.fromUserId) + " to " + to.name);
      c++;
    });
    db2.tasks.forEach((t) => t.requestId === r.id && t.batch === b.kind && t.to === b.fromUserId && t.status === "Open" && (t.to = to.id));
    notify(to.id, c + " lead(s) moved to you: " + r.title, b.kind === "research" ? "research" : "outreach", user.id);
    addAudit(user.id, r.title + ": changed " + uname(b.fromUserId) + " to " + to.name);
    return ok({ moved: c });
  })),
  http.post(B + "/lead-requests/:id/assignments/remove", guard("page:requests", async ({ request, params, user }) => {
    const r = db2.requests.find((x) => x.id === params.id);
    if (!r) return err(404, "Request not found.");
    if (!manages(user, r.id)) return err(403, "Only the requester or a manager can change assignments.");
    const b = (await request.json()) as { kind: "research" | "sales"; userId: string };
    let c = 0;
    db2.leads.forEach((l) => {
      if (l.requestId !== r.id) return;
      if (b.kind === "research" && l.researcher === b.userId && l.stage === "In Research") {
        l.researcher = "";
        l.stage = "New";
      } else if (b.kind === "sales" && l.owner === b.userId && l.stage === "Assigned") {
        l.owner = "";
        l.stage = "Researched";
        db2.tasks.forEach((t) => t.leadId === l.id && (t.status = "Done"));
      } else return;
      logH(l, user.id, "Assignment", uname(b.userId) + " removed");
      c++;
    });
    db2.tasks.forEach((t) => t.requestId === r.id && t.batch === b.kind && t.to === b.userId && t.status === "Open" && (t.status = "Done"));
    addAudit(user.id, r.title + ": removed " + uname(b.userId));
    return ok({ returned: c });
  })),
  http.get(B + "/lead-requests/:id/leads", guard("page:requests", ({ params }) => ok(db2.leads.filter((l) => l.requestId === params.id).map(outLead)))),
  http.post(B + "/lead-requests/:id/leads", guard("page:requests", async ({ request, params, user }) => {
    const r = db2.requests.find((x) => x.id === params.id);
    if (!r) return err(404, "Request not found.");
    if (!manages(user, r.id)) return err(403, "Only the requester or a manager can add leads here.");
    const b = (await request.json()) as { name: string; phone: string; email: string };
    if (!b.name?.trim() || !(b.phone?.trim() || b.email?.trim())) return err(400, "Business name and phone or email are required.", { name: !b.name?.trim() ? "Required" : "" });
    const dup = findDup(db2.leads, { ...b, city: r.city });
    if (dup) return err(409, "Already in the CRM: " + dup.name);
    const l: RawLead = { id: uid("l"), name: b.name.trim(), contact: "", phone: b.phone.trim(), email: b.email.trim(), website: "", social: "", city: r.city, country: r.country, industry: r.industry, requestId: r.id, source: "Manual", uploadedBy: user.id, stage: "New", researcher: "", owner: "", webStatus: "Not checked", pains: [], services: [], findings: "", priority: "Medium", value: 0, nextDate: "", dnc: false, lostReason: "", createdAt: TODAY(), history: [] };
    logH(l, user.id, "Imported", 'Added manually to "' + r.title + '"');
    db2.leads.unshift(l);
    addAudit(user.id, "Added lead " + l.name);
    return ok(outLead(l), 201);
  })),

  /* ---------- Leads ---------- */
  http.get(B + "/leads", guard("page:leads", ({ request, user }) => {
    const u = new URL(request.url).searchParams;
    const view = (u.get("view") || "all") as "all" | "research" | "outreach";
    const boss = isBoss(user);
    let base = visibleLeads(user);
    if (view === "research") {
      if (!has(user, "page:research")) return err(403, "You don't have permission to see the research queue.");
      base = db2.leads.filter((l) => l.researcher && (boss || l.researcher === user.id));
    }
    if (view === "outreach") base = db2.leads.filter((l) => (boss ? l.owner : l.owner === user.id));
    const tabs = TABS[view];
    const tab = tabs.find((t) => t[0] === u.get("tab")) || tabs[0];
    const q = (u.get("q") || "").toLowerCase(), st = u.get("stage"), rq = u.get("requestId"), ow = u.get("owner"), web = u.get("webStatus");
    const list = base.filter((l) => (!tab || tab[2](l)) && (!q || (l.name + l.phone + l.email + l.city + l.website + l.contact).toLowerCase().includes(q)) && (!st || l.stage === st) && (!rq || l.requestId === rq) && (!ow || (ow === "none" ? !l.owner : l.owner === ow)) && (!web || l.webStatus === web));
    const page = Math.max(1, Number(u.get("page")) || 1), size = Math.min(100, Number(u.get("pageSize")) || 25);
    return ok({ items: list.slice((page - 1) * size, page * size).map(outLead), total: list.length, page, pageSize: size, tabs: tabs.map(([key, label, fn]) => ({ key, label, count: base.filter(fn).length })) });
  })),
  http.get(B + "/leads/:id", guard("page:leads", ({ params, user }) => {
    const l = db2.leads.find((x) => x.id === params.id);
    if (!l) return err(404, "Lead not found.");
    if (!visibleLeads(user).includes(l)) return err(403, "This lead isn't assigned to you.");
    return ok(detail(l, user));
  })),
  http.post(B + "/leads", guard("leads:create", async ({ request, user }) => {
    const f = (await request.json()) as LeadInput;
    if (!f.name?.trim() || !(f.phone?.trim() || f.email?.trim() || f.social?.trim())) return err(400, "Business name and one of phone, email or social handle are required.", { name: !f.name?.trim() ? "Enter the business name" : "" });
    const dup = findDup(db2.leads, f);
    if (dup) return err(409, "Already in the CRM: " + dup.name + " (owner: " + (uname(dup.owner) || "none") + ")");
    const self = !isBoss(user) && has(user, "page:outreach");
    const l: RawLead = { id: uid("l"), ...{ contact: "", phone: "", email: "", website: "", social: "", city: "", country: "", industry: "" }, ...f, name: f.name.trim(), requestId: "", uploadedBy: user.id, stage: self ? "Assigned" : "New", researcher: "", owner: self ? user.id : "", webStatus: f.website ? "Not checked" : f.social ? "Social media only" : "Not checked", pains: [], services: [], findings: "", priority: "Medium", value: 0, nextDate: "", dnc: false, lostReason: "", createdAt: TODAY(), history: [] };
    logH(l, user.id, "Imported", "Added manually from " + f.source);
    db2.leads.unshift(l);
    addAudit(user.id, "Added lead " + l.name);
    return ok(outLead(l), 201);
  })),
  http.patch(B + "/leads/:id", guard("page:leads", async ({ request, params, user }) => {
    const l = db2.leads.find((x) => x.id === params.id);
    if (!l) return err(404, "Lead not found.");
    if (!leadCan(l, user).editDetails) return err(403, "Only the sales owner, researcher or a manager can edit this lead.");
    const b = (await request.json()) as Partial<LeadInput>;
    if (b.name !== undefined && !b.name.trim()) return err(400, "Business name is required.", { name: "Business name is required" });
    const { source: _s, ...rest } = b;
    Object.assign(l, rest);
    addAudit(user.id, "Edited details: " + l.name);
    return ok(outLead(l));
  })),
  http.put(B + "/leads/:id/research", guard("page:leads", async ({ request, params, user }) => {
    const l = db2.leads.find((x) => x.id === params.id);
    if (!l) return err(404, "Lead not found.");
    if (!leadCan(l, user).editResearch) return err(403, "Only the researcher or a manager can edit research.");
    const r = (await request.json()) as ResearchInput;
    if (r.result === "Researched" && (r.webStatus === "Not checked" || !r.findings?.trim()))
      return err(400, "Set the website status and write your findings first.", { webStatus: r.webStatus === "Not checked" ? "Set the website status" : "", findings: !r.findings?.trim() ? "Write your findings" : "" });
    if (r.result && !["New", "In Research"].includes(l.stage)) return err(409, "This lead has already been submitted.");
    const { result, ...fields } = r;
    Object.assign(l, fields);
    if (result) {
      logH(l, user.id, "Research", r.findings || "Disqualified during research");
      l.stage = result;
      if (!l.researcher) l.researcher = user.id;
      const req = db2.requests.find((q) => q.id === l.requestId);
      if (req && !db2.leads.some((y) => y.requestId === req.id && ["New", "In Research"].includes(y.stage))) {
        closeTasks(req.id, "Research ");
        if (db2.leads.some((y) => y.requestId === req.id && y.stage === "Researched")) {
          notify(req.requestedBy, req.title + ": research complete, ready to distribute", "requests", user.id);
          addTask({ title: "Distribute researched leads: " + req.title, to: req.requestedBy, by: user.id, requestId: req.id, priority: "High" });
        }
      }
    }
    return ok(detail(l, user));
  })),
  http.post(B + "/leads/:id/assign", guard("page:leads", async ({ request, params, user }) => {
    const l = db2.leads.find((x) => x.id === params.id);
    if (!l) return err(404, "Lead not found.");
    if (!has(user, "leads:assign") && !(l.requestId && manages(user, l.requestId))) return err(403, "You can't change assignments on this lead.");
    const b = (await request.json()) as { kind: "research" | "sales"; userId: string };
    if (b.userId) assignLeads([l.id], b.userId, user.id, b.kind);
    else {
      if (b.kind === "research") {
        l.researcher = "";
        if (l.stage === "In Research") l.stage = "New";
      } else {
        l.owner = "";
        if (l.stage === "Assigned") l.stage = "Researched";
      }
      logH(l, user.id, "Assignment", (b.kind === "research" ? "Researcher" : "Sales owner") + " removed");
    }
    return ok(detail(l, user));
  })),
  http.post(B + "/leads/assign", guard("leads:assign", async ({ request, user }) => {
    const b = (await request.json()) as BulkAssignInput;
    if (!b.userId) return err(400, "Choose a team member first.");
    if (!b.leadIds?.length) return err(400, "Select at least one lead.");
    return ok({ assigned: assignLeads(b.leadIds, b.userId, user.id, b.kind) });
  })),
  http.post(B + "/leads/delete", guard("page:leads", async ({ request, user }) => {
    const { leadIds } = (await request.json()) as { leadIds: string[] };
    const ls = db2.leads.filter((l) => leadIds.includes(l.id));
    if (!has(user, "leads:delete") && !ls.every((l) => l.requestId && manages(user, l.requestId))) return err(403, "You can't delete these leads.");
    db2.leads = db2.leads.filter((l) => !leadIds.includes(l.id));
    db2.tasks = db2.tasks.filter((t) => !t.leadId || !leadIds.includes(t.leadId));
    addAudit(user.id, "Deleted " + ls.length + " lead(s)");
    return ok({ deleted: ls.length });
  })),

  /* ---------- Tasks ---------- */
  http.get(B + "/tasks", guard("page:tasks", ({ request, user }) => {
    const u = new URL(request.url).searchParams;
    const all = has(user, "tasks:manage");
    const who = u.get("assignee"), st = u.get("status") ?? "Open";
    const list = db2.tasks.map(outTask).filter((t) => (all ? !who || t.to === who : t.to === user.id || t.by === user.id) && (st === "" || (st === "Overdue" ? t.overdue : t.status === st))).sort((a, b) => a.due.localeCompare(b.due));
    const page = Math.max(1, Number(u.get("page")) || 1), size = Math.min(100, Number(u.get("pageSize")) || 25);
    return ok({ items: list.slice((page - 1) * size, page * size), total: list.length, page, pageSize: size });
  })),
  http.post(B + "/tasks", guard("page:tasks", async ({ request, user }) => {
    const b = (await request.json()) as TaskInput;
    if (!b.title?.trim() || !b.assigneeIds?.length) return err(400, "Write a task title and choose at least one person.", { title: !b.title?.trim() ? "Write a task title" : "", assigneeIds: !b.assigneeIds?.length ? "Choose at least one person" : "" });
    b.assigneeIds.forEach((to) => {
      addTask({ title: b.title.trim(), to, by: user.id, due: b.due, priority: b.priority });
      notify(to, "New task from " + user.name + ": " + b.title.trim(), "tasks", user.id);
    });
    addAudit(user.id, 'Assigned task "' + b.title.trim() + '" to ' + b.assigneeIds.length + " person(s)");
    return ok({ created: b.assigneeIds.length }, 201);
  })),
  http.patch(B + "/tasks/:id", guard("page:tasks", async ({ request, params, user }) => {
    const t = db2.tasks.find((x) => x.id === params.id);
    if (!t) return err(404, "Task not found.");
    const all = has(user, "tasks:manage");
    if (!all && t.to !== user.id && t.by !== user.id) return err(403, "This task isn't yours.");
    const b = (await request.json()) as { status?: "Open" | "Done"; due?: string; to?: string };
    if (b.to !== undefined && !all) return err(403, "Only a manager can reassign tasks.");
    if (b.to && !db.users.find((u) => u.id === b.to && u.active)) return err(400, "Choose an active person.");
    Object.assign(t, b);
    if (b.status === "Done") addAudit(user.id, "Completed task: " + t.title);
    return ok(outTask(t));
  })),

  /* ---------- Excel import ---------- */
  http.post(B + "/imports/check", guard("import:run", async ({ request }) => {
    const { rows } = (await request.json()) as { rows: ImportRow[] };
    return ok(checkRows(rows || []));
  })),
  http.post(B + "/imports", guard("import:run", async ({ request, user }) => {
    const b = (await request.json()) as ImportInput;
    if (!b.rows?.length) return err(400, "The file has no data rows.");
    if (b.requestId && !db2.requests.find((r) => r.id === b.requestId)) return err(400, "Unknown lead request.");
    return ok(runImport(user, b.requestId, b.fileName, b.rows, b.fillEmptyFromDuplicates), 201);
  })),
  http.get(B + "/imports", guard("import:run", () => ok(db2.imports.map((i) => ({ ...i, byName: uname(i.by) }))))),
];
