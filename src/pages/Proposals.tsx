import { useState } from "react";
import { useSettings } from "@/api/endpoints";
import { useProposalAction, useProposals, useSalesLookups } from "@/api/endpoints3";
import type { Proposal, ProposalStatus } from "@/api/contract3";
import { Badge, Panel, QueryState, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useOpenLead } from "@/lib/useOpenLead";

/** Buttons appear only when the proposal's `can` flags from the API allow them (approval rule is on hold). */
export function Proposals() {
  const [st, setSt] = useState("");
  const list = useProposals(st);
  const lookups = useSalesLookups();
  const settings = useSettings();
  const act = useProposalAction();
  const toast = useToast();
  const { open } = useOpenLead();
  const cur = settings.data?.currency || "";
  const run = (p: Proposal, action: ProposalStatus | "Approved", msg: string) => act.mutate({ id: p.id, action }, { onSuccess: () => toast(msg), onError: (e) => toast(e.message) });
  return (
    <Panel title="Proposals & quotations" extra={<Sel aria-label="Status" value={st} onChange={(e) => setSt(e.target.value)} all="All statuses" list={lookups.data?.proposalStatuses || []} />}>
      <p className="small m-0">Create a proposal from a lead record (Deal &amp; proposals tab).</p>
      <QueryState q={list} empty={st ? "No proposals with this status." : "No proposals yet."} rows={5}>
        {(ps) => (
          <Table head={["Business", "Proposal", "Amount", "Discount", "Owner", "Status", "Actions"]} rowCount={ps.length}>
            {ps.map((p) => (
              <tr key={p.id}>
                <td className="td">
                  <button className="link" onClick={() => open(p.leadId)}>
                    {p.leadName}
                  </button>
                </td>
                <td className="td">
                  {p.title}
                  <div className="small">{p.at}</div>
                </td>
                <td className="td">
                  {cur} {p.amount.toLocaleString()}
                </td>
                <td className="td">{p.discount}%</td>
                <td className="td">{p.byName}</td>
                <td className="td">
                  <Badge t={p.status} />
                </td>
                <td className="td whitespace-nowrap">
                  <div className="flex gap-1.5">
                    {p.status === "Needs approval" &&
                      (p.can.approve ? (
                        <button className="btn btn-grn" disabled={act.isPending} onClick={() => run(p, "Approved", "Proposal approved")}>
                          Approve
                        </button>
                      ) : (
                        <span className="small">Waiting for manager</span>
                      ))}
                    {p.can.send && (
                      <button className="btn" disabled={act.isPending} onClick={() => run(p, "Sent", "Proposal sent")}>
                        Mark sent
                      </button>
                    )}
                    {p.can.accept && (
                      <button className="btn btn-grn" disabled={act.isPending} onClick={() => run(p, "Accepted", "Proposal accepted")}>
                        Accepted
                      </button>
                    )}
                    {p.can.requestChanges && (
                      <button className="btn btn-alt" disabled={act.isPending} onClick={() => run(p, "Changes requested", "Changes requested")}>
                        Changes
                      </button>
                    )}
                    {p.can.reject && (
                      <button className="btn btn-alt btn-danger" disabled={act.isPending} onClick={() => run(p, "Rejected", "Proposal rejected")}>
                        Rejected
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </QueryState>
    </Panel>
  );
}
