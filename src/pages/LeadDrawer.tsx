import { useState } from "react";
import { useAssignLead, useLead, useLookups, useSaveLeadDetails, useSaveResearch, useStaff } from "@/api/endpoints2";
import { ApiError } from "@/api/client";
import type { LeadDetail, Priority, ResearchInput } from "@/api/contract2";
import { Badge, Empty, ErrorState, Fld, fmtDateTime, FormError, Loading, Modal, Sel } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useOpenLead } from "@/lib/useOpenLead";
import { useRoles, useSettings } from "@/api/endpoints";
import { useMe } from "@/auth/AuthContext";
import { useCreateProposal, useDeal, useLogActivity, useMoveStage, useSalesLookups, useSaveDeal } from "@/api/endpoints3";
import { today } from "@/lib/dates";

const TABS = ["Activity", "Research", "Deal & proposals", "Details"] as const;
type Tab = (typeof TABS)[number];

/** Side drawer with the lead's complete record. Opened from any screen with ?lead=<id>. */
export function LeadDrawer({ id }: { id: string }) {
  const { close } = useOpenLead();
  const lead = useLead(id);
  return (
    <Modal side title={lead.data?.name || "Lead"} onClose={close}>
      {lead.isPending ? <Loading rows={8} /> : lead.isError ? <ErrorState error={lead.error} onRetry={() => lead.refetch()} /> : <Body l={lead.data} />}
    </Modal>
  );
}

function Body({ l }: { l: LeadDetail }) {
  const [tab, setTab] = useState<Tab>(l.stage === "In Research" ? "Research" : "Activity");
  const staff = useStaff();
  const assign = useAssignLead();
  const settings = useSettings();
  const toast = useToast();
  const currency = settings.data?.currency || "";
  return (
    <>
      <div className="flex gap-2 flex-wrap">
        <Badge t={l.stage} />
        <Badge t={l.webStatus} />
        <Badge t={l.priority} />
        {l.dnc && <Badge t="Do not contact · High" />}
      </div>
      <div className="small">
        {[l.contact, l.phone, l.email, l.website, l.social].filter(Boolean).join(" · ")}
        <br />
        Researcher: {l.researcherName || "—"} · Sales owner: {l.ownerName || "Unassigned"}
        {l.value > 0 && ` · Value: ${currency} ${l.value.toLocaleString()}`}
      </div>
      {l.can.assign && (
        <div className="flex gap-2 flex-wrap">
          <Sel
            aria-label="Assign sales owner"
            value={l.owner}
            disabled={assign.isPending}
            all="Assign sales owner…"
            list={(staff.data || []).map((u) => [u.id, u.name])}
            onChange={(e) => e.target.value && assign.mutate({ id: l.id, kind: "sales", userId: e.target.value }, { onSuccess: (x) => toast("Reassigned to " + x.ownerName), onError: (er) => toast(er.message) })}
          />
          <Sel
            aria-label="Assign researcher"
            value={l.researcher}
            disabled={assign.isPending}
            all="Assign researcher…"
            list={(staff.data || []).map((u) => [u.id, u.name])}
            onChange={(e) => e.target.value && assign.mutate({ id: l.id, kind: "research", userId: e.target.value }, { onSuccess: () => toast("Research assigned"), onError: (er) => toast(er.message) })}
          />
        </div>
      )}
      <div className="flex gap-2 flex-wrap" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={"chip" + (tab === t ? " chip-on" : "")} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Activity" && <Activity l={l} />}
      {tab === "Research" && <ResearchForm l={l} />}
      {tab === "Deal & proposals" && <Deal l={l} />}
      {tab === "Details" && <Details l={l} />}
    </>
  );
}

function Activity({ l }: { l: LeadDetail }) {
  return (
    <>
      {l.can.logActivity ? <LogActivity l={l} /> : <p className="small m-0">Only the sales owner or a manager can log outreach on this lead.</p>}
      <h3>Complete history</h3>
      {l.history.length ? (
        <ol className="list-none p-0 m-0">
          {l.history.map((h, i) => (
            <li key={i} className="flex gap-2.5 py-1.5 border-b border-line-soft">
              <span className="w-[9px] h-[9px] rounded-full bg-brand-400 mt-1.5 shrink-0" aria-hidden />
              <div>
                <b>{h.type}</b> {h.outcome && <Badge t={h.outcome} />}
                <div>{h.text}</div>
                <div className="small">
                  {h.byName} · {fmtDateTime(h.at)}
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty t="No activity yet." />
      )}
    </>
  );
}

function ResearchForm({ l }: { l: LeadDetail }) {
  const lookups = useLookups();
  const save = useSaveResearch();
  const toast = useToast();
  const [r, setR] = useState<Omit<ResearchInput, "result">>({ webStatus: l.webStatus, priority: l.priority, pains: l.pains, services: l.services, findings: l.findings });
  const [fe, setFe] = useState<Record<string, string>>({});
  const ro = !l.can.editResearch;
  const open = ["New", "In Research"].includes(l.stage);
  const toggle = (k: "pains" | "services", v: string) => setR({ ...r, [k]: r[k].includes(v) ? r[k].filter((x) => x !== v) : [...r[k], v] });

  const send = (result?: ResearchInput["result"]) => {
    if (result === "Researched") {
      const e: Record<string, string> = {};
      if (r.webStatus === "Not checked") e.webStatus = "Set the website status";
      if (!r.findings.trim()) e.findings = "Write your findings";
      setFe(e);
      if (Object.keys(e).length) return;
    }
    save.mutate(
      { id: l.id, ...r, result },
      {
        onSuccess: () => toast(result === "Researched" ? "Returned to requester" : result ? "Lead disqualified" : "Research saved"),
        onError: (e) => e instanceof ApiError && e.fieldErrors && setFe(e.fieldErrors),
      },
    );
  };

  if (lookups.isPending) return <Loading rows={4} />;
  if (lookups.isError) return <ErrorState error={lookups.error} onRetry={() => lookups.refetch()} />;
  return (
    <div className="bg-[#f8faff] border border-brand-100 rounded-[10px] p-3 flex flex-col gap-[9px] items-start">
      <div className="flex flex-wrap gap-2.5 items-start">
        <Fld l="Website status" error={fe.webStatus || undefined}>
          <Sel value={r.webStatus} disabled={ro} aria-invalid={!!fe.webStatus} onChange={(e) => setR({ ...r, webStatus: e.target.value })} list={lookups.data.webStatuses} />
        </Fld>
        <Fld l="Priority">
          <Sel value={r.priority} disabled={ro} onChange={(e) => setR({ ...r, priority: e.target.value as Priority })} list={lookups.data.priorities} />
        </Fld>
      </div>
      <b>Pain points</b>
      <div className="flex gap-2 flex-wrap" role="group" aria-label="Pain points">
        {lookups.data.pains.map((x) => (
          <button key={x} disabled={ro} aria-pressed={r.pains.includes(x)} className={"chip" + (r.pains.includes(x) ? " chip-on" : "")} onClick={() => toggle("pains", x)}>
            {x}
          </button>
        ))}
      </div>
      <b>Service opportunities</b>
      <div className="flex gap-2 flex-wrap" role="group" aria-label="Service opportunities">
        {lookups.data.services.map((x) => (
          <button key={x} disabled={ro} aria-pressed={r.services.includes(x)} className={"chip" + (r.services.includes(x) ? " chip-on" : "")} onClick={() => toggle("services", x)}>
            {x}
          </button>
        ))}
      </div>
      <Fld l="Findings and talking points for outreach" wide error={fe.findings || undefined}>
        <textarea rows={4} disabled={ro} aria-invalid={!!fe.findings} value={r.findings} onChange={(e) => setR({ ...r, findings: e.target.value })} />
      </Fld>
      <FormError error={save.error && !(save.error instanceof ApiError && save.error.fieldErrors) ? save.error : null} />
      {!ro && (
        <div className="flex gap-2 flex-wrap">
          {open && (
            <button className="btn btn-grn" disabled={save.isPending} onClick={() => send("Researched")}>
              Submit to requester
            </button>
          )}
          <button className="btn btn-alt" disabled={save.isPending} onClick={() => send()}>
            Save
          </button>
          {open && (
            <button className="btn btn-alt btn-danger" disabled={save.isPending} onClick={() => send("Disqualified")}>
              Disqualify
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const DETAIL_FIELDS = ["name", "contact", "phone", "email", "website", "social", "city", "country"] as const;

function Details({ l }: { l: LeadDetail }) {
  const save = useSaveLeadDetails();
  const toast = useToast();
  const [info, setInfo] = useState(() => Object.fromEntries(DETAIL_FIELDS.map((k) => [k, l[k]])) as Record<(typeof DETAIL_FIELDS)[number], string>);
  const [err, setErr] = useState("");
  const ro = !l.can.editDetails;
  return (
    <form
      className="bg-[#f8faff] border border-brand-100 rounded-[10px] p-3 flex flex-col gap-[9px] items-start"
      onSubmit={(e) => {
        e.preventDefault();
        if (!info.name.trim()) return setErr("Business name is required");
        setErr("");
        save.mutate({ id: l.id, ...info }, { onSuccess: () => toast("Details saved") });
      }}
    >
      <div className="flex flex-wrap gap-2.5 items-start">
        {DETAIL_FIELDS.map((k) => (
          <Fld key={k} l={k[0].toUpperCase() + k.slice(1)} error={k === "name" ? err || undefined : undefined}>
            <input disabled={ro} value={info[k]} onChange={(e) => setInfo({ ...info, [k]: e.target.value })} />
          </Fld>
        ))}
      </div>
      <FormError error={save.error} />
      {!ro && (
        <button className="btn" type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save details"}
        </button>
      )}
    </form>
  );
}

/* ---------- Phase 3: log a call / email / DM ---------- */
function LogActivity({ l }: { l: LeadDetail }) {
  const { me } = useMe();
  const roles = useRoles();
  const lookups = useSalesLookups();
  const log = useLogActivity();
  const toast = useToast();
  const base = (id: string) => roles.data?.find((r) => r.id === id)?.base || id;
  const mine = me.roles.map(base);
  const [a, setA] = useState({ channel: mine.includes("email") ? "Email" : mine.includes("social") ? "Instagram DM" : "Phone call", outcome: "", text: "", nextDate: "" });
  const [fe, setFe] = useState<Record<string, string>>({});
  if (lookups.isPending) return <Loading rows={3} />;
  if (lookups.isError) return <ErrorState error={lookups.error} onRetry={() => lookups.refetch()} />;
  const note = a.channel === "Internal note";
  const needsDate = !!lookups.data.outcomes.find((o) => o.label === a.outcome)?.needsDate;
  const submit = () => {
    const e: Record<string, string> = {};
    if (!note && !a.outcome) e.outcome = "Choose the outcome";
    if (note && !a.text.trim()) e.text = "Write the note";
    if (needsDate && !a.nextDate) e.nextDate = "Choose the follow-up or meeting date";
    setFe(e);
    if (Object.keys(e).length) return;
    log.mutate(
      { id: l.id, channel: a.channel, outcome: note ? "" : a.outcome, text: a.text, nextDate: needsDate ? a.nextDate : "" },
      { onSuccess: () => (toast("Activity saved"), setA({ ...a, outcome: "", text: "", nextDate: "" })), onError: (er) => (er instanceof ApiError && er.fieldErrors ? setFe(er.fieldErrors) : toast(er.message)) },
    );
  };
  return (
    <div className="bg-[#f8faff] border border-brand-100 rounded-[10px] p-3 flex flex-col gap-[9px] items-start">
      <div className="flex flex-wrap gap-2.5 items-start">
        <Fld l="Channel" error={fe.channel}>
          <Sel value={a.channel} onChange={(e) => setA({ ...a, channel: e.target.value })} list={lookups.data.channels} />
        </Fld>
        {!note && (
          <Fld l="Outcome" error={fe.outcome}>
            <Sel value={a.outcome} aria-invalid={!!fe.outcome} onChange={(e) => setA({ ...a, outcome: e.target.value })} all="Choose outcome…" list={lookups.data.outcomes.map((o) => o.label)} />
          </Fld>
        )}
        {!note && (
          <Fld l="Follow-up / meeting date" error={fe.nextDate}>
            <input type="date" min={today()} disabled={!needsDate} aria-invalid={!!fe.nextDate} value={needsDate ? a.nextDate : ""} onChange={(e) => setA({ ...a, nextDate: e.target.value })} />
          </Fld>
        )}
        <Fld l="Conversation notes and customer requirements" wide error={fe.text}>
          <textarea rows={3} aria-invalid={!!fe.text} value={a.text} onChange={(e) => setA({ ...a, text: e.target.value })} />
        </Fld>
      </div>
      <button className="btn" disabled={log.isPending} onClick={submit}>
        {log.isPending ? "Saving…" : "Save activity"}
      </button>
    </div>
  );
}

/* ---------- Phase 4: deal & proposals ---------- */
function Deal({ l }: { l: LeadDetail }) {
  const deal = useDeal(l.id);
  const lookups = useSalesLookups();
  const settings = useSettings();
  const move = useMoveStage();
  const save = useSaveDeal();
  const create = useCreateProposal();
  const toast = useToast();
  const [value, setValue] = useState(String(l.value || ""));
  const [pr, setPr] = useState({ title: "", amount: "", discount: "0" });
  const [fe, setFe] = useState<Record<string, string>>({});
  if (deal.isPending || lookups.isPending) return <Loading rows={4} />;
  if (deal.isError) return <ErrorState error={deal.error} onRetry={() => deal.refetch()} />;
  if (lookups.isError) return <ErrorState error={lookups.error} onRetry={() => lookups.refetch()} />;
  const { rights, proposals } = deal.data;
  const cur = settings.data?.currency || "";
  const inPipe = lookups.data.pipelineStages.some((p) => p.stage === l.stage);
  const fail = (e: Error) => toast(e.message);
  return (
    <>
      {rights.moveStage && (
        <div className="bg-[#f8faff] border border-brand-100 rounded-[10px] p-3 flex flex-wrap gap-2.5 items-start">
          <Fld l="Pipeline stage">
            <Sel
              value={inPipe ? l.stage : ""}
              disabled={move.isPending}
              all="Not in pipeline yet"
              list={lookups.data.pipelineStages.map((p) => [p.stage, p.label])}
              onChange={(e) => e.target.value && move.mutate({ id: l.id, stage: e.target.value }, { onSuccess: () => toast("Moved to " + e.target.value), onError: fail })}
            />
          </Fld>
          {rights.editValue && (
            <Fld l={"Deal value (" + cur + ")"}>
              <input
                type="number"
                min={0}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onBlur={() => Number(value || 0) !== l.value && save.mutate({ id: l.id, value: Number(value || 0) }, { onSuccess: () => toast("Deal value saved"), onError: fail })}
              />
            </Fld>
          )}
          {l.stage === "Not Interested" && (
            <Fld l="Lost reason">
              <Sel value={l.lostReason} all="Choose…" list={lookups.data.lostReasons} onChange={(e) => e.target.value && save.mutate({ id: l.id, lostReason: e.target.value }, { onSuccess: () => toast("Saved"), onError: fail })} />
            </Fld>
          )}
        </div>
      )}
      <h3>Proposals</h3>
      {proposals.length ? (
        proposals.map((p) => (
          <div key={p.id} className="flex gap-2.5 items-center py-[7px] border-b border-line-soft">
            <div className="flex-1 min-w-0">
              <b>{p.title}</b>
              <div className="small">
                {cur} {p.amount.toLocaleString()} · {p.discount}% discount · {p.byName}
              </div>
            </div>
            <Badge t={p.status} />
          </div>
        ))
      ) : (
        <Empty t="No proposals yet." />
      )}
      {rights.createProposal && (
        <form
          className="bg-[#f8faff] border border-brand-100 rounded-[10px] p-3 flex flex-col gap-[9px] items-start"
          onSubmit={(e) => {
            e.preventDefault();
            const amount = Number(pr.amount), discount = Number(pr.discount);
            const v: Record<string, string> = {};
            if (!pr.title.trim()) v.title = "Enter a title";
            if (!(amount > 0)) v.amount = "Enter a positive amount";
            if (!(discount >= 0 && discount <= 100)) v.discount = "0 to 100";
            setFe(v);
            if (Object.keys(v).length) return;
            create.mutate({ id: l.id, title: pr.title.trim(), amount, discount }, { onSuccess: (x) => (toast(x.status === "Needs approval" ? "Proposal sent for approval" : "Proposal created"), setPr({ title: "", amount: "", discount: "0" })), onError: (er) => er instanceof ApiError && er.fieldErrors && setFe(er.fieldErrors) });
          }}
        >
          <div className="flex flex-wrap gap-2.5 items-start">
            <Fld l="Proposal title" error={fe.title}>
              <input value={pr.title} aria-invalid={!!fe.title} onChange={(e) => setPr({ ...pr, title: e.target.value })} />
            </Fld>
            <Fld l="Amount" error={fe.amount}>
              <input type="number" value={pr.amount} aria-invalid={!!fe.amount} onChange={(e) => setPr({ ...pr, amount: e.target.value })} />
            </Fld>
            <Fld l="Discount %" error={fe.discount}>
              <input type="number" value={pr.discount} aria-invalid={!!fe.discount} onChange={(e) => setPr({ ...pr, discount: e.target.value })} />
            </Fld>
          </div>
          <div className="small">Discounts above {settings.data?.discountApprovalAbove ?? "…"}% need manager approval.</div>
          <FormError error={create.error && !(create.error instanceof ApiError && create.error.fieldErrors) ? create.error : null} />
          <button className="btn" type="submit" disabled={create.isPending}>
            {create.isPending ? "Saving…" : "Create proposal"}
          </button>
        </form>
      )}
    </>
  );
}
