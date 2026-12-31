import { useState } from "react";
import { useSettings } from "@/api/endpoints";
import { useRequests } from "@/api/endpoints2";
import { useReport } from "@/api/endpoints3";
import { Bars, Empty, ErrorState, Fld, Loading, Panel, Sel, Table } from "@/components/ui";
import { ExportButton } from "@/components/ui/Export";

export function Reports() {
  const [from, setFrom] = useState("");
  const [rq, setRq] = useState("");
  const reqs = useRequests();
  const rep = useReport(from, rq);
  const settings = useSettings();
  const cur = settings.data?.currency || "";
  const tbl = (rows: Record<string, string | number>[]) =>
    rows.length ? (
      <Table head={Object.keys(rows[0])} rowCount={rows.length}>
        {rows.map((r, i) => (
          <tr key={i}>
            {Object.entries(r).map(([k, v]) => (
              <td key={k} className="td">
                {typeof v === "number" ? (k === "Revenue" ? cur + " " : "") + v.toLocaleString() : v}
              </td>
            ))}
          </tr>
        ))}
      </Table>
    ) : (
      <Empty t="No data for this filter." />
    );
  const chart = (rows: { label: string; count: number }[]) => (rows.length ? <Bars rows={rows} /> : <Empty t="No data for this filter." />);
  return (
    <>
      <div className="flex gap-2 flex-wrap items-end">
        <Fld l="Leads added since">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Fld>
        <Fld l="Lead request">
          <Sel value={rq} onChange={(e) => setRq(e.target.value)} all="All requests" list={(reqs.data || []).map((r) => [r.id, r.title])} />
        </Fld>
        <ExportButton kind="report" label="Export report to Excel" className="btn btn-grn" />
      </div>
      {rep.isPending ? (
        <Loading rows={8} />
      ) : rep.isError ? (
        <ErrorState error={rep.error} onRetry={() => rep.refetch()} />
      ) : (
        <div className={rep.isFetching ? "opacity-60 flex flex-col gap-3.5" : "flex flex-col gap-3.5"}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(360px,100%),1fr))] gap-3.5 items-start">
            <Panel title="Sales pipeline by stage">{chart(rep.data.pipeline)}</Panel>
            <Panel title="Outreach outcomes">{chart(rep.data.outcomes)}</Panel>
            <Panel title="Lead sources">{chart(rep.data.sources)}</Panel>
            <Panel title="Lost reasons">{chart(rep.data.lostReasons)}</Panel>
          </div>
          <Panel title="Lead request performance">{tbl(rep.data.requests)}</Panel>
          <Panel title="Individual performance">{tbl(rep.data.team)}</Panel>
        </div>
      )}
    </>
  );
}
