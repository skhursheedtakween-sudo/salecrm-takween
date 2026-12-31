import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { readSpreadsheet, SpreadsheetError, writeWorkbook } from "@/lib/excel";
import { useMe } from "@/auth/AuthContext";
import { checkImportRows, useImports, useRequests, useRunImport } from "@/api/endpoints2";
import type { ImportCheckRow, ImportRow } from "@/api/contract2";
import { Badge, ErrorState, Fld, fmtDateTime, FormError, Loading, Panel, QueryState, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { ExportButton } from "@/components/ui/Export";

/** Spreadsheet columns we look for, with the auto-match rule (same as the design). */
const FIELDS: [keyof ImportRow, string, RegExp][] = [
  ["name", "Business Name *", /business|company|^name/i],
  ["contact", "Contact Person", /contact|person|owner name/i],
  ["phone", "Phone", /phone|mobile|number|whatsapp/i],
  ["email", "Email", /mail/i],
  ["website", "Website", /web|url|domain/i],
  ["social", "Social Media", /social|insta|facebook/i],
  ["city", "City", /city|town/i],
  ["country", "Country", /country/i],
  ["industry", "Industry", /industry|category|niche/i],
  ["status", "Status (old sheets)", /status|outcome|response/i],
  ["notes", "Notes (old sheets)", /note|remark|comment/i],
  ["assigned", "Assigned To (old sheets)", /assign|caller|agent/i],
];
/** Blank import template: column headings only (no sample or CRM data). */
function downloadTemplate() {
  const cols = ["Business Name", "Contact Person", "Phone", "Email", "Website", "Social Media", "City", "Country", "Industry", "Status", "Notes", "Assigned To"];
  return writeWorkbook({ Leads: [Object.fromEntries(cols.map((c) => [c, ""]))] }, "lead-import-template.xlsx");
}

export function DataTools() {
  const { can } = useMe();
  return (
    <>
      {can("import:run") ? <Importer /> : <ErrorState error={new Error("Your role can't import files.")} />}
      <ExportPanel />
      {can("import:run") && <History />}
    </>
  );
}

function Importer() {
  const [sp] = useSearchParams();
  const reqs = useRequests();
  const run = useRunImport();
  const toast = useToast();
  const [rq, setRq] = useState(sp.get("request") || "");
  const [file, setFile] = useState("");
  const [raw, setRaw] = useState<Record<string, string>[]>([]);
  const [heads, setHeads] = useState<string[]>([]);
  const [map, setMap] = useState<Partial<Record<keyof ImportRow, string>>>({});
  const [merge, setMerge] = useState(false);
  const [readErr, setReadErr] = useState("");
  const [check, setCheck] = useState<{ rows: ImportCheckRow[] | null; loading: boolean; error: unknown }>({ rows: null, loading: false, error: null });

  const rows: ImportRow[] = useMemo(
    () => raw.map((r) => Object.fromEntries(FIELDS.map(([k]) => [k, map[k] ? String(r[map[k]!] ?? "").trim() : ""])) as unknown as ImportRow),
    [raw, map],
  );

  // Duplicate and validity check runs on the server every time the column match changes.
  useEffect(() => {
    if (!rows.length) return setCheck({ rows: null, loading: false, error: null });
    let live = true;
    setCheck((c) => ({ ...c, loading: true, error: null }));
    const t = setTimeout(() => {
      checkImportRows(rows)
        .then((r) => live && setCheck({ rows: r, loading: false, error: null }))
        .catch((e) => live && setCheck({ rows: null, loading: false, error: e }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [rows]);

  async function read(f: File | undefined) {
    if (!f) return;
    setReadErr("");
    try {
      const { rows: all, sheets } = await readSpreadsheet(f);
      const h = [...new Set(all.flatMap((r) => Object.keys(r)))];
      const m: typeof map = {};
      const used = new Set<string>();
      FIELDS.forEach(([k, , re]) => {
        const x = h.find((c) => !used.has(c) && re.test(c.trim()));
        if (x) {
          m[k] = x;
          used.add(x);
        }
      });
      setRaw(all);
      setHeads(h);
      setMap(m);
      setFile(f.name);
      toast(all.length + " rows read from " + sheets + " sheet(s)");
    } catch (e) {
      setReadErr(e instanceof SpreadsheetError ? e.message : "Could not read this file. Use .xlsx or .csv");
    }
  }

  const reset = () => {
    setRaw([]);
    setHeads([]);
    setMap({});
    setFile("");
    run.reset();
  };
  const count = (s: ImportCheckRow["status"]) => check.rows?.filter((x) => x.status === s).length || 0;
  const canRun = !!check.rows && !check.loading && (count("Valid") > 0 || (merge && check.rows.some((r) => r.duplicateOf)));

  return (
    <>
      <Panel
        title="1 · Upload Excel or CSV"
        extra={
          <button className="btn btn-alt" onClick={() => downloadTemplate().catch(() => toast("Could not create the template"))}>
            Download template
          </button>
        }
      >
        <p className="small m-0">Works with new lead-generation files and your existing outreach sheets (status, notes and assigned person are carried over).</p>
        <div className="flex flex-wrap gap-2.5 items-end">
          <Fld l="Lead request">
            <Sel value={rq} onChange={(e) => setRq(e.target.value)} all="No request (old data)" list={(reqs.data || []).map((r) => [r.id, r.title])} />
          </Fld>
          <Fld l="File" error={readErr || undefined}>
            <input
              type="file"
              accept=".xlsx,.csv"
              onChange={(e) => {
                read(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </Fld>
        </div>
      </Panel>
      {raw.length > 0 && (
        <>
          <Panel title={"2 · Match columns — " + file}>
            <div className="flex flex-wrap gap-2.5 items-end">
              {FIELDS.map(([k, l]) => (
                <Fld key={k} l={l}>
                  <Sel value={map[k] || ""} onChange={(e) => setMap({ ...map, [k]: e.target.value })} all="Not in file" list={heads} />
                </Fld>
              ))}
            </div>
          </Panel>
          <Panel
            title="3 · Check and import"
            extra={
              check.rows && (
                <>
                  <Badge t={"Valid " + count("Valid")} />
                  <Badge t={"Duplicate " + count("Duplicate")} />
                  <Badge t={"Invalid " + count("Invalid")} />
                </>
              )
            }
          >
            {check.loading ? (
              <Loading rows={5} label="Checking rows…" />
            ) : check.error ? (
              <ErrorState error={check.error} onRetry={() => setMap({ ...map })} />
            ) : (
              check.rows && (
                <>
                  <Table head={["Check", "Business", "Phone", "Email", "City", "Note"]} rowCount={Math.min(50, rows.length)}>
                    {rows.slice(0, 50).map((x, i) => (
                      <tr key={i}>
                        <td className="td">
                          <Badge t={check.rows![i].status} />
                        </td>
                        <td className="td">{x.name}</td>
                        <td className="td">{x.phone}</td>
                        <td className="td">{x.email}</td>
                        <td className="td">{x.city}</td>
                        <td className="td small">{check.rows![i].reason}</td>
                      </tr>
                    ))}
                  </Table>
                  {rows.length > 50 && <div className="small">Showing 50 of {rows.length} rows.</div>}
                </>
              )
            )}
            <label className="flex gap-2 items-center">
              <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
              Fill empty fields on existing records from duplicate rows (nothing is overwritten)
            </label>
            <FormError error={run.error} />
            <div className="flex gap-2 flex-wrap">
              <button
                className="btn btn-grn"
                disabled={!canRun || run.isPending}
                onClick={() =>
                  run.mutate(
                    { requestId: rq, fileName: file, rows, fillEmptyFromDuplicates: merge },
                    {
                      onSuccess: (r) => {
                        toast(r.added + " lead(s) imported");
                        reset();
                      },
                    },
                  )
                }
              >
                {run.isPending ? "Importing…" : `Import ${count("Valid")} new lead(s)`}
              </button>
              <button className="btn btn-alt" onClick={reset} disabled={run.isPending}>
                Cancel
              </button>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}

function History() {
  const imports = useImports();
  return (
    <Panel title="Import history">
      <QueryState q={imports} empty="No imports yet.">
        {(list) => (
          <Table head={["Date", "File", "By", "Rows", "Added", "Duplicates", "Invalid"]} rowCount={list.length}>
            {list.map((i) => (
              <tr key={i.id}>
                <td className="td whitespace-nowrap">{fmtDateTime(i.at)}</td>
                <td className="td">{i.file}</td>
                <td className="td">{i.byName}</td>
                <td className="td">{i.total}</td>
                <td className="td">{i.added}</td>
                <td className="td">{i.dup}</td>
                <td className="td">{i.invalid}</td>
              </tr>
            ))}
          </Table>
        )}
      </QueryState>
    </Panel>
  );
}

function ExportPanel() {
  const { can } = useMe();
  const boss = can("leads:all");
  return (
    <Panel title="Export to Excel">
      <div className="flex gap-2 flex-wrap">
        <ExportButton kind="leads" label="Leads" />
        <ExportButton kind="activities" label="Activities" />
        <ExportButton kind="tasks" label="Tasks" />
        {boss && (
          <>
            <ExportButton kind="team" label="Team performance" />
            <ExportButton kind="proposals" label="Proposals" />
            <ExportButton kind="clients" label="Clients" />
          </>
        )}
        <ExportButton kind="workbook" label="Full workbook" className="btn btn-grn" />
      </div>
    </Panel>
  );
}
