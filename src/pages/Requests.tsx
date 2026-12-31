import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMe } from "@/auth/AuthContext";
import { useRoles } from "@/api/endpoints";
import {
  useAddRequestLead,
  useAssignLead,
  useAssignments,
  useChangeAssignment,
  useDeleteLeads,
  useDeleteRequest,
  useDistribute,
  useLookups,
  useRemoveAssignment,
  useRequestLeads,
  useRequests,
  useSaveRequest,
  useStaff,
} from "@/api/endpoints2";
import { ApiError } from "@/api/client";
import type { LeadRequest } from "@/api/contract2";
import { Badge, ErrorState, Fld, FormError, Loading, Modal, Panel, QueryState, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { ExportButton } from "@/components/ui/Export";
import { useOpenLead } from "@/lib/useOpenLead";
import { addDays } from "@/lib/dates";

const RESEARCH = ["research"];
const SALES = ["email", "calling", "social", "closer"];

export function Requests() {
  const { can } = useMe();
  const reqs = useRequests();
  const [form, setForm] = useState<LeadRequest | "new" | null>(null);
  const [manage, setManage] = useState<string | null>(null);
  return (
    <>
      <div className="flex justify-between items-center gap-2 flex-wrap">
        <p className="small m-0">Target identification → lead generation → research → distribution → outreach. No Excel sheets need to be passed around.</p>
        {can("requests:create") && (
          <button className="btn" onClick={() => setForm("new")}>
            + New lead request
          </button>
        )}
      </div>
      <QueryState q={reqs} empty="No lead requests involve you yet." rows={5}>
        {(list) => list.map((r) => <RequestCard key={r.id} r={r} onEdit={() => setForm(r)} onManage={() => setManage(r.id)} />)}
      </QueryState>
      {form && <RequestForm r={form === "new" ? null : form} onClose={() => setForm(null)} />}
      {manage && reqs.data?.find((r) => r.id === manage) && <RequestManager r={reqs.data.find((r) => r.id === manage)!} onClose={() => setManage(null)} />}
    </>
  );
}

function RequestCard({ r, onEdit, onManage }: { r: LeadRequest; onEdit: () => void; onManage: () => void }) {
  const { canPage } = useMe();
  const lookups = useLookups();
  const del = useDeleteRequest();
  const toast = useToast();
  const nav = useNavigate();
  const [ask, setAsk] = useState(false);
  const steps = lookups.data?.requestSteps || [];
  const step = steps.indexOf(r.status);
  return (
    <Panel
      title={r.title}
      extra={
        <>
          <Badge t={r.priority} />
          <Badge t={r.status} />
        </>
      }
    >
      <div className="small">
        {r.city}, {r.country} · {r.industry} · keywords: {r.keywords || "—"} · due {r.due}
        <br />
        Requested by <b>{r.requestedByName}</b> · Lead generation: <b>{r.leadGenName}</b>
        {r.notes && <> · {r.notes}</>}
      </div>
      <ol className="flex gap-1 flex-wrap list-none p-0 m-0" aria-label="Progress">
        {steps.map((s, i) => (
          <li
            key={s}
            aria-current={i === step ? "step" : undefined}
            className={"flex-1 min-w-[120px] px-2 py-[5px] rounded-md text-xs " + (i < step ? "bg-emerald-100 text-emerald-800" : i === step ? "bg-brand text-white" : "bg-line-soft text-muted")}
          >
            {i < step ? "✓ " : ""}
            {i + 1}. {s}
          </li>
        ))}
      </ol>
      <div className="flex gap-[18px] flex-wrap text-[13px]">
        <span>
          <b>{r.counts.generated}</b>/{r.qty} generated
        </span>
        <span>
          <b>{r.counts.inResearch}</b> in research
        </span>
        <span>
          <b>{r.counts.researched}</b> ready
        </span>
        <span>
          <b>{r.counts.distributed}</b> distributed
        </span>
        <span>
          <b>{r.counts.won}</b> won
        </span>
      </div>
      <div className="flex gap-2 flex-wrap items-center">
        {r.can.upload && canPage("data") && (
          <button className="btn btn-alt" onClick={() => nav("/excel?request=" + r.id)}>
            Upload Excel for this request
          </button>
        )}
        {r.can.manage && (
          <>
            <button className="btn" onClick={onManage}>
              Manage assignments &amp; leads
            </button>
            <button className="btn btn-alt" onClick={onEdit}>
              Edit request
            </button>
            {r.counts.generated > 0 ? (
              <span className="small">To delete this request, first delete its leads.</span>
            ) : ask ? (
              <>
                <button className="btn btn-red" disabled={del.isPending} onClick={() => del.mutate(r.id, { onSuccess: () => toast("Request deleted"), onError: (e) => toast(e.message), onSettled: () => setAsk(false) })}>
                  Yes, delete
                </button>
                <button className="btn btn-alt" onClick={() => setAsk(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button className="btn btn-alt btn-danger" onClick={() => setAsk(true)}>
                Delete
              </button>
            )}
          </>
        )}
        <ExportButton kind="leads" params={{ requestId: r.id }} />
      </div>
      {r.can.manage && r.counts.new > 0 && <Picker r={r} kind="research" label={r.counts.new + " new lead(s) waiting for research"} />}
      {r.can.manage && r.counts.researched > 0 && <Picker r={r} kind="sales" label={r.counts.researched + " researched lead(s) returned, ready for outreach"} />}
    </Panel>
  );
}

/** Choose people; the API splits the waiting leads between them. */
function Picker({ r, kind, label }: { r: LeadRequest; kind: "research" | "sales"; label: string }) {
  const work = kind === "research" ? RESEARCH : SALES;
  const staff = useStaff(work);
  const roles = useRoles();
  const dist = useDistribute();
  const toast = useToast();
  const [p, setP] = useState<string[]>([]);
  const teams = (roles.data || []).filter((c) => !c.builtIn && c.base && work.includes(c.base));
  const flip = (id: string) => setP(p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);
  return (
    <div className="bg-[#f8faff] border border-dashed border-brand-200 rounded-[10px] p-2.5 flex flex-col gap-[7px] items-start">
      <b>{label}</b>
      <div className="small">Select one or more people; leads are split equally.</div>
      {teams.length > 0 && (
        <div className="flex gap-2 flex-wrap items-center">
          <span className="small">Teams:</span>
          {teams.map((c) => (
            <button key={c.id} className="chip" onClick={() => setP([...new Set([...p, ...(staff.data || []).filter((u) => u.roles.includes(c.id)).map((u) => u.id)])])}>
              + {c.name}
            </button>
          ))}
        </div>
      )}
      {staff.isPending ? (
        <Loading rows={1} />
      ) : staff.isError ? (
        <ErrorState error={staff.error} onRetry={() => staff.refetch()} />
      ) : (
        <div className="flex gap-2 flex-wrap" role="group" aria-label="People">
          {staff.data.map((u) => (
            <button key={u.id} className={"chip" + (p.includes(u.id) ? " chip-on" : "")} aria-pressed={p.includes(u.id)} onClick={() => flip(u.id)}>
              {u.name}
            </button>
          ))}
        </div>
      )}
      <button
        className="btn"
        disabled={dist.isPending}
        onClick={() => {
          if (!p.length) return toast("Choose at least one person");
          dist.mutate(
            { id: r.id, kind, userIds: p },
            {
              onSuccess: (x) => {
                toast((kind === "research" ? "Sent to research: " : "Distributed to sales team: ") + x.assigned + " lead(s)");
                setP([]);
              },
              onError: (e) => toast(e.message),
            },
          );
        }}
      >
        {dist.isPending ? "Assigning…" : kind === "research" ? "Assign for research" : "Distribute leads"}
      </button>
    </div>
  );
}

/* ---------- New / edit request ---------- */
const reqSchema = z.object({
  title: z.string(),
  country: z.string().trim().min(1, "Enter the country"),
  city: z.string().trim().min(1, "Enter the city"),
  industry: z.string().trim().min(1, "Enter the industry"),
  category: z.string(),
  keywords: z.string(),
  qty: z.number({ error: "Enter a quantity above 0" }).int("Whole number").min(1, "Enter a quantity above 0"),
  due: z.string().min(1, "Choose a deadline"),
  priority: z.enum(["High", "Medium", "Low"]),
  leadGen: z.string().min(1, "Choose a lead generator"),
  notes: z.string(),
});
type ReqForm = z.infer<typeof reqSchema>;

function RequestForm({ r, onClose }: { r: LeadRequest | null; onClose: () => void }) {
  const gens = useStaff(["leadgen"]);
  const lookups = useLookups();
  const save = useSaveRequest();
  const toast = useToast();
  const { register, handleSubmit, setError, setValue, getValues, formState: { errors } } = useForm<ReqForm>({
    resolver: zodResolver(reqSchema),
    defaultValues: r
      ? { title: r.title, country: r.country, city: r.city, industry: r.industry, category: r.category, keywords: r.keywords, qty: r.qty, due: r.due, priority: r.priority, leadGen: r.leadGen, notes: r.notes }
      : { title: "", country: "", city: "", industry: "", category: "", keywords: "", qty: 50, due: addDays(5), priority: "Medium", leadGen: "", notes: "" },
  });
  // Pre-select the first lead generator once the list loads (new requests only).
  useEffect(() => {
    if (!r && gens.data?.length && !getValues("leadGen")) setValue("leadGen", gens.data[0].id);
  }, [gens.data, r, getValues, setValue]);
  const submit = handleSubmit((v) =>
    save.mutate(
      { id: r?.id, ...v },
      {
        onSuccess: (x) => {
          toast(r ? "Request updated" : "Request sent to " + x.leadGenName);
          onClose();
        },
        onError: (e) => e instanceof ApiError && e.fieldErrors && Object.entries(e.fieldErrors).forEach(([k, m]) => setError(k as keyof ReqForm, { message: m })),
      },
    ),
  );
  const txt = (k: keyof ReqForm, l: string) => (
    <Fld key={k} l={l} error={errors[k]?.message}>
      <input aria-invalid={!!errors[k]} {...register(k)} />
    </Fld>
  );
  return (
    <Modal title={r ? "Edit lead request" : "New lead request"} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <div className="flex flex-wrap gap-2.5 items-start">
          <Fld l="Request name (optional)" wide>
            <input {...register("title")} />
          </Fld>
          {txt("country", "Country *")}
          {txt("city", "City *")}
          {txt("industry", "Industry *")}
          {txt("category", "Business category")}
          {txt("keywords", "Keywords")}
          <Fld l="Quantity *" error={errors.qty?.message}>
            <input type="number" min={1} aria-invalid={!!errors.qty} {...register("qty", { valueAsNumber: true })} />
          </Fld>
          <Fld l="Deadline" error={errors.due?.message}>
            <input type="date" {...register("due")} />
          </Fld>
          <Fld l="Priority">
            <Sel list={lookups.data?.priorities || ["High", "Medium", "Low"]} {...register("priority")} />
          </Fld>
          <Fld l="Lead generator *" error={errors.leadGen?.message}>
            <Sel all={gens.isPending ? "Loading…" : "Choose…"} list={(gens.data || []).map((u) => [u.id, u.name])} aria-invalid={!!errors.leadGen} {...register("leadGen")} />
          </Fld>
          <Fld l="Instructions" wide>
            <textarea rows={2} {...register("notes")} />
          </Fld>
        </div>
        <FormError error={save.error} />
        <button className="btn self-start" type="submit" disabled={save.isPending || gens.isPending}>
          {save.isPending ? "Saving…" : r ? "Save changes" : "Send request"}
        </button>
      </form>
    </Modal>
  );
}

/* ---------- Manage assignments & leads ---------- */
function RequestManager({ r, onClose }: { r: LeadRequest; onClose: () => void }) {
  const groups = useAssignments(r.id);
  const leads = useRequestLeads(r.id);
  const researchers = useStaff(RESEARCH);
  const sellers = useStaff(SALES);
  const gens = useStaff(["leadgen"]);
  const change = useChangeAssignment();
  const remove = useRemoveAssignment();
  const one = useAssignLead();
  const add = useAddRequestLead();
  const del = useDeleteLeads();
  const toast = useToast();
  const { open } = useOpenLead();
  const [ask, setAsk] = useState("");
  const [nl, setNl] = useState({ name: "", phone: "", email: "" });
  const fail = (e: Error) => toast(e.message);
  const fresh = leads.data?.filter((l) => l.stage === "New").map((l) => l.id) || [];
  const confirm = (key: string, label: string, yes: () => void) =>
    ask === key ? (
      <>
        <button className="btn btn-red" onClick={yes}>
          Yes, {label.toLowerCase()}
        </button>
        <button className="btn btn-alt" onClick={() => setAsk("")}>
          Keep
        </button>
      </>
    ) : (
      <button className="btn btn-alt btn-danger" onClick={() => setAsk(key)}>
        {label}
      </button>
    );
  const pool = (kind: string) => (kind === "leadgen" ? gens : kind === "research" ? researchers : sellers).data || [];
  const roleLabel = { leadgen: "Lead generator", research: "Researcher", sales: "Sales person" };

  return (
    <Modal title={"Manage: " + r.title} onClose={onClose}>
      <h3>Assigned people</h3>
      <p className="small m-0">"Change to" moves open work to the new person. "Remove" returns untouched leads to the previous step.</p>
      <QueryState q={groups} empty="Nobody assigned yet.">
        {(g) => (
          <Table head={["Role", "Name", "Leads", "Change", "Remove"]} rowCount={g.length}>
            {g.map((x) => (
              <tr key={x.kind + x.userId}>
                <td className="td">{roleLabel[x.kind]}</td>
                <td className="td">
                  <b>{x.name}</b>
                </td>
                <td className="td">{x.kind === "leadgen" ? x.total + " uploaded" : `${x.total} total · ${x.open} open`}</td>
                <td className="td">
                  {x.open > 0 ? (
                    <Sel
                      aria-label={"Change " + x.name}
                      value=""
                      disabled={change.isPending}
                      all="Change to…"
                      list={pool(x.kind).filter((u) => u.id !== x.userId).map((u) => [u.id, u.name])}
                      onChange={(e) => e.target.value && change.mutate({ id: r.id, kind: x.kind, fromUserId: x.userId, toUserId: e.target.value }, { onSuccess: () => toast("Changed"), onError: fail })}
                    />
                  ) : (
                    <span className="small">Work completed</span>
                  )}
                </td>
                <td className="td whitespace-nowrap">
                  {x.kind !== "leadgen" && x.removable > 0 && confirm(x.kind + x.userId, "Remove", () => remove.mutate({ id: r.id, kind: x.kind as "research" | "sales", userId: x.userId }, { onSuccess: () => toast(x.name + " removed"), onError: fail, onSettled: () => setAsk("") }))}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </QueryState>

      <h3>Leads in this request ({leads.data?.length ?? "…"})</h3>
      <form
        className="flex flex-wrap gap-2.5 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nl.name.trim() || !(nl.phone.trim() || nl.email.trim())) return toast("Business name and phone or email are required");
          add.mutate({ id: r.id, ...nl }, { onSuccess: () => (toast("Lead added"), setNl({ name: "", phone: "", email: "" })), onError: fail });
        }}
      >
        {(["name", "phone", "email"] as const).map((k) => (
          <Fld key={k} l={{ name: "Business name", phone: "Phone", email: "Email" }[k]}>
            <input value={nl[k]} onChange={(e) => setNl({ ...nl, [k]: e.target.value })} />
          </Fld>
        ))}
        <button className="btn" type="submit" disabled={add.isPending}>
          + Add lead
        </button>
      </form>
      {fresh.length > 0 && (
        <div className="flex gap-2 flex-wrap items-center">
          {confirm("fresh", "Delete " + fresh.length + " unworked lead(s)", () => del.mutate(fresh, { onSuccess: (x) => toast(x.deleted + " lead(s) deleted"), onError: fail, onSettled: () => setAsk("") }))}
          <span className="small">Use this if the wrong Excel file was uploaded.</span>
        </div>
      )}
      <QueryState q={leads} empty="No leads uploaded yet.">
        {(ls) => (
          <Table head={["Business", "Status", "Researcher", "Sales person", "Actions"]} rowCount={ls.length}>
            {ls.map((l) => (
              <tr key={l.id}>
                <td className="td">
                  <b>{l.name}</b>
                  <div className="small">{l.phone || l.email}</div>
                </td>
                <td className="td">
                  <Badge t={l.stage} />
                </td>
                <td className="td">
                  <Sel
                    aria-label={"Researcher for " + l.name}
                    value={l.researcher}
                    disabled={!["New", "In Research"].includes(l.stage) || one.isPending}
                    all="None"
                    list={(researchers.data || []).map((u) => [u.id, u.name])}
                    onChange={(e) => one.mutate({ id: l.id, kind: "research", userId: e.target.value }, { onSuccess: () => toast("Assignment updated"), onError: fail })}
                  />
                </td>
                <td className="td">
                  <Sel
                    aria-label={"Sales person for " + l.name}
                    value={l.owner}
                    disabled={["New", "In Research", "Disqualified"].includes(l.stage) || one.isPending}
                    all="None"
                    list={(sellers.data || []).map((u) => [u.id, u.name])}
                    onChange={(e) => one.mutate({ id: l.id, kind: "sales", userId: e.target.value }, { onSuccess: () => toast("Assignment updated"), onError: fail })}
                  />
                </td>
                <td className="td whitespace-nowrap">
                  <div className="flex gap-1.5">
                    <button className="btn btn-alt" onClick={() => open(l.id)}>
                      Edit
                    </button>
                    {confirm(l.id, "Delete", () => del.mutate([l.id], { onSuccess: () => toast("Lead deleted"), onError: fail, onSettled: () => setAsk("") }))}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </QueryState>
    </Modal>
  );
}
