import { useEffect, useState, type ReactNode } from "react";
import { useMe } from "@/auth/AuthContext";
import { useBulkAssign, useDeleteLeads, useLeads, useLookups, useRequests, useStaff } from "@/api/endpoints2";
import type { LeadQuery } from "@/api/contract2";
import { Badge, ErrorState, Loading, Empty, Pager, Panel, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { ExportButton } from "@/components/ui/Export";
import { useOpenLead } from "@/lib/useOpenLead";
import { today } from "@/lib/dates";

const PER = 25;

/** Shared lead list used by All Leads, Research Queue and (Phase 3) Outreach Desk. Filtering and paging happen on the server. */
export function LeadTable({ view, selectable, extra }: { view: LeadQuery["view"]; selectable: boolean; extra?: ReactNode }) {
  const { can } = useMe();
  const [f, setF] = useState({ q: "", stage: "", requestId: "", owner: "", webStatus: "" });
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<string[]>([]);
  const [to, setTo] = useState("");
  const [confirm, setConfirm] = useState(false);
  const lookups = useLookups();
  const reqs = useRequests();
  const staff = useStaff();
  const bulk = useBulkAssign();
  const del = useDeleteLeads();
  const toast = useToast();
  const { open } = useOpenLead();

  useEffect(() => {
    const t = setTimeout(() => setF((x) => (x.q === q ? x : { ...x, q })), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    setPage(1);
    setSel([]);
  }, [f, tab]);

  const leads = useLeads({ view, tab, ...f, page, pageSize: PER });
  const d = leads.data;
  const anyFilter = q || f.stage || f.requestId || f.owner || f.webStatus;
  const pages = d ? Math.max(1, Math.ceil(d.total / PER)) : 1;
  const pageIds = d?.items.map((l) => l.id) || [];
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => sel.includes(id));

  const assign = (kind: "research" | "sales") => {
    if (!to) return toast("Choose a team member first");
    bulk.mutate(
      { leadIds: sel, userId: to, kind },
      { onSuccess: (x) => (toast(x.assigned + " lead(s) assigned"), setSel([])), onError: (e) => toast(e.message) },
    );
  };

  return (
    <Panel
      title={d ? d.total + " lead(s)" : "Leads"}
      extra={
        <>
          {extra}
          <ExportButton kind="leads" params={sel.length ? { ids: sel.join(",") } : { requestId: f.requestId }} label={"Export " + (sel.length ? sel.length + " selected" : "Excel")} />
        </>
      }
    >
      {d && d.tabs.length > 0 && (
        <div className="flex gap-2 flex-wrap" role="tablist">
          {d.tabs.map((t, i) => {
            const on = (tab ?? d.tabs[0].key) === t.key || (!tab && i === 0);
            return (
              <button key={t.key} role="tab" aria-selected={on} className={"chip" + (on ? " chip-on" : "")} onClick={() => setTab(t.key)}>
                {t.label} ({t.count})
              </button>
            );
          })}
        </div>
      )}
      <div className="flex gap-2 flex-wrap items-center max-[640px]:[&>select]:w-full">
        <input className="flex-1 min-w-[200px]" aria-label="Search leads" placeholder="Search name, phone, email, city…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Sel aria-label="Status" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })} all="All statuses" list={lookups.data?.stages || []} />
        <Sel aria-label="Lead request" value={f.requestId} onChange={(e) => setF({ ...f, requestId: e.target.value })} all="All requests" list={(reqs.data || []).map((r) => [r.id, r.title])} />
        <Sel aria-label="Website status" value={f.webStatus} onChange={(e) => setF({ ...f, webStatus: e.target.value })} all="Any website status" list={lookups.data?.webStatuses || []} />
        {can("leads:all") && (
          <Sel aria-label="Owner" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} all="Any owner" list={[["none", "Unassigned"], ...(staff.data || []).map((u) => [u.id, u.name] as [string, string])]} />
        )}
        {anyFilter && (
          <button
            className="link"
            onClick={() => {
              setQ("");
              setF({ q: "", stage: "", requestId: "", owner: "", webStatus: "" });
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {selectable && sel.length > 0 && (
        <div className="flex gap-2 flex-wrap items-center bg-brand-50 border border-brand-200 rounded-[9px] px-2.5 py-2">
          <b>{sel.length} selected</b>
          <Sel aria-label="Assign to" value={to} onChange={(e) => setTo(e.target.value)} all="Assign to…" list={(staff.data || []).map((u) => [u.id, u.name])} />
          <button className="btn" disabled={bulk.isPending} onClick={() => assign("sales")}>
            Assign / reassign for outreach
          </button>
          <button className="btn btn-alt" disabled={bulk.isPending} onClick={() => assign("research")}>
            Assign for research
          </button>
          {can("leads:delete") &&
            (confirm ? (
              <>
                <button className="btn btn-red" disabled={del.isPending} onClick={() => del.mutate(sel, { onSuccess: (x) => (toast(x.deleted + " deleted"), setSel([])), onError: (e) => toast(e.message), onSettled: () => setConfirm(false) })}>
                  Yes, delete {sel.length}
                </button>
                <button className="btn btn-alt" onClick={() => setConfirm(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button className="btn btn-alt btn-danger" onClick={() => setConfirm(true)}>
                Delete
              </button>
            ))}
          <button className="link" onClick={() => setSel([])}>
            Clear
          </button>
        </div>
      )}

      {leads.isPending ? (
        <Loading rows={8} />
      ) : leads.isError ? (
        <ErrorState error={leads.error} onRetry={() => leads.refetch()} />
      ) : !d!.items.length ? (
        <Empty t={anyFilter ? "No leads match these filters." : "No leads here yet."} />
      ) : (
        <div className={leads.isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={leads.isFetching}>
          <Table
            rowCount={d!.items.length}
            head={[
              selectable ? (
                <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...pageIds])] : sel.filter((x) => !pageIds.includes(x)))} />
              ) : (
                "#"
              ),
              "Business",
              "Contact",
              "Location",
              "Website",
              "Status",
              "Owner",
              "Next date",
              "",
            ]}
          >
            {d!.items.map((l, i) => (
              <tr key={l.id}>
                <td className="td">
                  {selectable ? (
                    <input type="checkbox" aria-label={"Select " + l.name} checked={sel.includes(l.id)} onChange={(e) => setSel(e.target.checked ? [...sel, l.id] : sel.filter((x) => x !== l.id))} />
                  ) : (
                    (page - 1) * PER + i + 1
                  )}
                </td>
                <td className="td">
                  <button className="link" onClick={() => open(l.id)}>
                    <b>{l.name}</b>
                  </button>
                  <div className="small">
                    {l.industry} · {l.source}
                  </div>
                </td>
                <td className="td">
                  {l.phone}
                  <div className="small">{l.email || l.social}</div>
                </td>
                <td className="td">
                  {l.city}
                  <div className="small">{l.country}</div>
                </td>
                <td className="td">
                  <Badge t={l.webStatus} />
                </td>
                <td className="td">
                  <Badge t={l.stage} />
                  {l.dnc && <Badge t="Do not contact · High" />}
                </td>
                <td className="td">{l.owner ? l.ownerName : <span className="small">Unassigned</span>}</td>
                <td className={"td whitespace-nowrap" + (l.nextDate && l.nextDate < today() ? " text-red-600 font-semibold" : "")}>{l.nextDate || "—"}</td>
                <td className="td">
                  <button className="btn btn-alt" onClick={() => open(l.id)}>
                    Open
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}
      <Pager page={page} pages={pages} onPage={setPage} />
    </Panel>
  );
}
