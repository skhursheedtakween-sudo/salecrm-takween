/**
 * MSW mock API. Mirrors the provisional contract in src/api/contract.ts and
 * the server-side rules the real API should enforce (permissions, validation).
 *
 * QA tip: add ?mockFail=<word> to the page URL to make any endpoint whose path
 * contains <word> fail, e.g. ?mockFail=users or ?mockFail=audit — to see error states.
 * ?mockSlow=1 adds a 2-second delay to see loading states.
 */
import { delay, http, HttpResponse } from "msw";
import type { BuiltInRole, PageKey, Permission, RoleInput, Settings, UserInput, WorkTransferInput } from "@/api/contract";
import { BUILT_IN_ROLES, CURRENCIES } from "@/api/contract";
import { addAudit, allRoles, db, MOCK_PASSWORD, notify, permissionsFor } from "./db";
import { db2, logH, outTask, visibleLeads } from "./db2";
import { db3 } from "./db3";

const statsFor = (id: string) => {
  const t = db2.tasks.map(outTask).filter((x) => x.to === id && x.status === "Open");
  return { leadsAssigned: db2.leads.filter((l) => l.owner === id).length, openTasks: t.length, overdue: t.filter((x) => x.overdue).length };
};

const B = "/api";
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const err = (status: number, message: string, fieldErrors?: Record<string, string>) =>
  HttpResponse.json({ message, fieldErrors }, { status });

async function pre(request: Request) {
  const page = new URL(location.href);
  await delay(page.searchParams.get("mockSlow") ? 2000 : 250);
  const fail = page.searchParams.get("mockFail");
  if (fail && new URL(request.url).pathname.includes(fail)) return err(500, "The server had a problem. Please try again.");
  return null;
}

function me(request: Request) {
  const t = request.headers.get("Authorization")?.replace("Bearer ", "") || "";
  const u = db.users.find((x) => "mock-" + x.id === t);
  return u && u.active ? u : null;
}

/** Wraps a handler with delay, failure injection, auth and an optional permission check. */
export function guard(perm: Permission | null, fn: (ctx: { request: Request; params: Record<string, string>; user: (typeof db.users)[number] }) => Response | Promise<Response>) {
  return async ({ request, params }: { request: Request; params: Record<string, string | readonly string[] | undefined> }) => {
    const f = await pre(request);
    if (f) return f;
    const user = me(request);
    if (!user) return err(401, "Your session has ended. Please sign in again.");
    if (perm && !permissionsFor(user).includes(perm)) return err(403, "You don't have permission to do this.");
    return fn({ request, params: params as Record<string, string>, user });
  };
}

const session = (u: (typeof db.users)[number]) => ({ token: "mock-" + u.id, user: u, permissions: permissionsFor(u) });

export const handlers = [
  /* ---------- Auth ---------- */
  http.post(B + "/auth/login", async ({ request }) => {
    const f = await pre(request);
    if (f) return f;
    const body = (await request.json()) as { email?: string; password?: string };
    const u = db.users.find((x) => x.email.toLowerCase() === String(body.email || "").trim().toLowerCase());
    if (!u || body.password !== MOCK_PASSWORD) return err(401, "Email or password is incorrect.");
    if (!u.active) return err(403, "This account is deactivated. Ask an admin to activate it.");
    return HttpResponse.json(session(u));
  }),
  http.get(B + "/auth/me", guard(null, ({ user }) => HttpResponse.json(session(user)))),
  http.post(B + "/auth/logout", guard(null, () => new HttpResponse(null, { status: 204 }))),

  /* ---------- Counters, notifications, search ---------- */
  http.get(B + "/me/counters", guard(null, ({ user }) => HttpResponse.json({ tasks: statsFor(user.id).openTasks, enquiries: permissionsFor(user).includes("page:enquiries") ? db3.enquiries.filter((e) => e.status === "New").length : 0 }))),
  http.get(B + "/notifications", guard(null, ({ user }) => HttpResponse.json(db.notifications.filter((n) => n.to === user.id).slice(0, 30).map(({ to: _to, ...n }) => n)))),
  http.post(B + "/notifications/read-all", guard(null, ({ user }) => {
    db.notifications.forEach((n) => n.to === user.id && (n.read = true));
    return new HttpResponse(null, { status: 204 });
  })),
  http.post(B + "/notifications/:id/read", guard(null, ({ user, params }) => {
    const n = db.notifications.find((x) => x.id === params.id && x.to === user.id);
    if (!n) return err(404, "Notification not found.");
    n.read = true;
    return new HttpResponse(null, { status: 204 });
  })),
  http.get(B + "/search", guard(null, ({ request, user }) => {
    const q = (new URL(request.url).searchParams.get("q") || "").toLowerCase();
    return HttpResponse.json(visibleLeads(user).filter((l) => (l.name + l.phone + l.email).toLowerCase().includes(q)).slice(0, 7).map((l) => ({ id: l.id, name: l.name, city: l.city, stage: l.stage })));
  })),

  /* ---------- Users ---------- */
  http.get(B + "/users", guard("page:team", () =>
    HttpResponse.json(db.users.map((u) => ({ ...u, ...statsFor(u.id) }))),
  )),
  http.post(B + "/users", guard("users:manage", async ({ request, user }) => {
    const b = (await request.json()) as UserInput;
    const e = validateUser(b);
    if (e) return e;
    const u = { id: "u" + Date.now().toString(36), name: b.name.trim(), email: b.email.trim().toLowerCase(), roles: b.roles, active: true };
    db.users.push(u);
    addAudit(user.id, "Added employee " + u.name);
    return HttpResponse.json(u, { status: 201 });
  })),
  http.patch(B + "/users/:id", guard("users:manage", async ({ request, params, user }) => {
    const u = db.users.find((x) => x.id === params.id);
    if (!u) return err(404, "Employee not found.");
    const b = (await request.json()) as Partial<UserInput & { active: boolean }>;
    if (b.active === false && u.id === user.id) return err(400, "You cannot deactivate yourself.");
    if (b.name !== undefined || b.roles !== undefined || b.email !== undefined) {
      const next = { name: b.name ?? u.name, email: b.email ?? u.email, roles: b.roles ?? u.roles };
      const e = validateUser(next, u.id);
      if (e) return e;
      if (u.id === user.id && !next.roles.includes("admin")) return err(400, "You cannot remove your own admin role.", { roles: "You cannot remove your own admin role." });
      Object.assign(u, { name: next.name.trim(), email: next.email.trim().toLowerCase(), roles: next.roles });
      addAudit(user.id, "Updated employee " + u.name);
    }
    if (b.active !== undefined && b.active !== u.active) {
      u.active = b.active;
      addAudit(user.id, (u.active ? "Activated " : "Deactivated ") + u.name);
    }
    return HttpResponse.json(u);
  })),

  /* ---------- Roles ---------- */
  http.get(B + "/roles", guard(null, () => HttpResponse.json(allRoles()))),
  http.get(B + "/roles/:id/members", guard("page:team", ({ params }) => HttpResponse.json(db.users.filter((u) => u.roles.includes(params.id)).map((u) => u.id)))),
  http.post(B + "/roles", guard("roles:manage", async ({ request, user }) => saveRole(request, user.id))),
  http.patch(B + "/roles/:id", guard("roles:manage", async ({ request, params, user }) => saveRole(request, user.id, params.id))),
  http.delete(B + "/roles/:id", guard("roles:manage", ({ params, user }) => {
    const c = db.customRoles.find((x) => x.id === params.id);
    if (!c) return err(404, "Only custom roles can be deleted.");
    const stranded = db.users.find((u) => u.roles.length === 1 && u.roles[0] === c.id);
    if (stranded) return err(409, stranded.name + " has no other role. Give them one first.");
    db.customRoles = db.customRoles.filter((x) => x.id !== c.id);
    db.users.forEach((u) => (u.roles = u.roles.filter((r) => r !== c.id)));
    addAudit(user.id, 'Deleted role "' + c.name + '"');
    return new HttpResponse(null, { status: 204 });
  })),

  /* ---------- Work transfer ---------- */
  http.post(B + "/work-transfers", guard("work:transfer", async ({ request, user }) => {
    const b = (await request.json()) as WorkTransferInput;
    const from = db.users.find((u) => u.id === b.fromUserId), to = db.users.find((u) => u.id === b.toUserId);
    if (!from || !to) return err(400, "Choose two people.", { fromUserId: !from ? "Choose a person" : "", toUserId: !to ? "Choose a person" : "" });
    if (from.id === to.id) return err(400, "Choose two different people.", { toUserId: "Choose a different person" });
    if (!to.active) return err(400, to.name + " is deactivated.", { toUserId: "This person is deactivated" });
    const result = { leadsMoved: 0, tasksMoved: 0, requestsMoved: 0 };
    db2.leads.forEach((l) => {
      if (l.owner === from.id && !["Won", "Disqualified"].includes(l.stage)) {
        l.owner = to.id;
        logH(l, user.id, "Assignment", "Work transferred to " + to.name);
        result.leadsMoved++;
      }
      if (l.researcher === from.id && l.stage === "In Research") l.researcher = to.id;
    });
    db2.tasks.forEach((t) => t.to === from.id && t.status === "Open" && ((t.to = to.id), result.tasksMoved++));
    db2.requests.forEach((r) => {
      if (r.requestedBy === from.id || r.leadGen === from.id) result.requestsMoved++;
      if (r.requestedBy === from.id) r.requestedBy = to.id;
      if (r.leadGen === from.id) r.leadGen = to.id;
    });
    notify(to.id, "Work transferred to you from " + from.name, "tasks", user.id);
    addAudit(user.id, "Transferred work from " + from.name + " to " + to.name);
    return HttpResponse.json(result);
  })),

  /* ---------- Settings & audit ---------- */
  http.get(B + "/settings", guard(null, () => HttpResponse.json(db.settings))), // everyone needs the currency label
  http.patch(B + "/settings", guard("settings:edit", async ({ request, user }) => {
    const b = (await request.json()) as Partial<Settings>;
    if (b.currency !== undefined && !CURRENCIES.includes(b.currency)) return err(400, "Unknown currency.", { currency: "Unknown currency" });
    if (b.discountApprovalAbove !== undefined && !(b.discountApprovalAbove >= 0 && b.discountApprovalAbove <= 100))
      return err(400, "Enter a number from 0 to 100.", { discountApprovalAbove: "Enter a number from 0 to 100" });
    Object.assign(db.settings, b);
    addAudit(user.id, "Updated business rules");
    return HttpResponse.json(db.settings);
  })),
  http.get(B + "/audit", guard("audit:view", ({ request }) => {
    const u = new URL(request.url);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1), pageSize = Math.min(100, Number(u.searchParams.get("pageSize")) || 25);
    return HttpResponse.json({ items: db.audit.slice((page - 1) * pageSize, page * pageSize), total: db.audit.length, page, pageSize });
  })),
];

function validateUser(b: UserInput, selfId?: string) {
  const fe: Record<string, string> = {};
  if (!b.name?.trim()) fe.name = "Enter the full name";
  if (!/^\S+@\S+\.\S+$/.test(b.email || "")) fe.email = "Enter a valid email";
  if (!b.roles?.length) fe.roles = "Choose at least one role";
  const ids = allRoles().map((r) => r.id);
  if (b.roles?.some((r) => !ids.includes(r))) fe.roles = "Unknown role";
  if (b.name && db.users.some((u) => u.id !== selfId && norm(u.name) === norm(b.name))) fe.name = "An employee with this name already exists";
  if (b.email && db.users.some((u) => u.id !== selfId && u.email.toLowerCase() === b.email.trim().toLowerCase())) fe.email = "This email is already used";
  return Object.keys(fe).length ? err(400, "Please fix the highlighted fields.", fe) : null;
}

async function saveRole(request: Request, actorId: string, id?: string) {
  const b = (await request.json()) as RoleInput;
  const name = (b.name || "").trim();
  if (!name) return err(400, "Enter a role or team name.", { name: "Enter a role or team name" });
  if (!BUILT_IN_ROLES.includes(b.base as BuiltInRole) || b.base === "admin" || b.base === "manager") return err(400, "Choose a type of work.", { base: "Choose a type of work" });
  if (allRoles().some((r) => r.id !== id && norm(r.name) === norm(name))) return err(400, "A role with this name already exists.", { name: "A role with this name already exists" });
  const existing = id ? db.customRoles.find((c) => c.id === id) : null;
  if (id && !existing) return err(404, "Only custom roles can be edited.");
  const roleId = id || "role_" + Date.now().toString(36);
  if (id) {
    const stranded = db.users.find((u) => !b.memberIds.includes(u.id) && u.roles.length === 1 && u.roles[0] === id);
    if (stranded) return err(409, stranded.name + " has no other role. Give them one before removing them.");
  }
  const row = { id: roleId, name, base: b.base, pages: (b.pages || []) as PageKey[] };
  if (existing) Object.assign(existing, row);
  else db.customRoles.push(row);
  db.users.forEach((u) => {
    const inside = u.roles.includes(roleId), wanted = b.memberIds.includes(u.id);
    if (wanted && !inside) {
      u.roles.push(roleId);
      notify(u.id, "You were added to the team: " + name, "dashboard", actorId);
    }
    if (!wanted && inside) u.roles = u.roles.filter((r) => r !== roleId);
  });
  addAudit(actorId, (id ? "Updated" : "Created") + ' role "' + name + '" (' + b.memberIds.length + " member(s))");
  return HttpResponse.json(allRoles().find((r) => r.id === roleId), { status: id ? 200 : 201 });
}

