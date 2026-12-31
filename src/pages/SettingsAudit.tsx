import { useEffect, useState } from "react";
import { z } from "zod";
import { useMe } from "@/auth/AuthContext";
import { useAudit, useSaveSettings, useSettings } from "@/api/endpoints";
import { CURRENCIES, type Currency, type Settings } from "@/api/contract";
import { Fld, fmtDateTime, Pager, Panel, QueryState, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

const discountSchema = z.coerce.number({ error: "Enter a number" }).min(0, "Enter a number from 0 to 100").max(100, "Enter a number from 0 to 100");

export function SettingsAudit() {
  const { can } = useMe();
  const settings = useSettings();
  return (
    <>
      <Panel title="Business rules">
        <QueryState q={settings} empty="" isEmpty={() => false} rows={2}>
          {(s) => <RulesForm s={s} editable={can("settings:edit")} />}
        </QueryState>
      </Panel>
      {can("audit:view") && <AuditLog />}
    </>
  );
}

function RulesForm({ s, editable }: { s: Settings; editable: boolean }) {
  const save = useSaveSettings();
  const toast = useToast();
  const [disc, setDisc] = useState(String(s.discountApprovalAbove));
  const [discErr, setDiscErr] = useState("");
  useEffect(() => setDisc(String(s.discountApprovalAbove)), [s.discountApprovalAbove]);

  const saveDiscount = () => {
    if (disc === String(s.discountApprovalAbove)) return;
    const r = discountSchema.safeParse(disc);
    if (!r.success) return setDiscErr(r.error.issues[0].message);
    setDiscErr("");
    save.mutate(
      { discountApprovalAbove: r.data },
      { onSuccess: () => toast("Discount limit updated"), onError: (e) => setDiscErr(e.message) }, // typed value stays so it can be retried
    );
  };

  return (
    <div className="flex flex-wrap gap-2.5 items-start">
      <Fld l="Currency">
        <Sel
          value={s.currency}
          disabled={!editable || save.isPending}
          list={[...CURRENCIES]}
          onChange={(e) =>
            save.mutate(
              { currency: e.target.value as Currency },
              { onSuccess: () => toast("Currency label updated (no conversion)"), onError: (er) => toast("Not saved: " + er.message) },
            )
          }
        />
      </Fld>
      <Fld l="Discount needing approval above (%)" error={discErr}>
        <input
          type="number"
          min={0}
          max={100}
          value={disc}
          disabled={!editable}
          aria-invalid={!!discErr}
          onChange={(e) => setDisc(e.target.value)}
          onBlur={saveDiscount}
          onKeyDown={(e) => e.key === "Enter" && saveDiscount()}
        />
      </Fld>
    </div>
  );
}

function AuditLog() {
  const [page, setPage] = useState(1);
  const audit = useAudit(page);
  const pages = audit.data ? Math.max(1, Math.ceil(audit.data.total / audit.data.pageSize)) : 1;
  return (
    <Panel title="Audit log">
      <QueryState q={audit} empty="Actions you take will appear here." isEmpty={(d) => d.items.length === 0}>
        {(d) => (
          <>
            <Table head={["When", "Who", "What"]} rowCount={d.items.length}>
              {d.items.map((a) => (
                <tr key={a.id}>
                  <td className="td whitespace-nowrap">{fmtDateTime(a.at)}</td>
                  <td className="td">{a.actorName}</td>
                  <td className="td">{a.event}</td>
                </tr>
              ))}
            </Table>
            <Pager page={page} pages={pages} onPage={setPage} />
          </>
        )}
      </QueryState>
    </Panel>
  );
}
