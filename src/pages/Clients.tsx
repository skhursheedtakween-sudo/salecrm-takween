import { useState } from "react";
import { useSettings } from "@/api/endpoints";
import { useChecklist, useClients, useHandover, useRecordPayment } from "@/api/endpoints3";
import type { Client } from "@/api/contract3";
import { Badge, Fld, Panel, QueryState } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useOpenLead } from "@/lib/useOpenLead";

/** Payment and handover buttons follow the client's `can` flags from the API (payment rule is on hold). */
export function Clients() {
  const clients = useClients();
  return (
    <QueryState q={clients} empty="No won clients yet. Move a deal to Won in the pipeline." rows={5}>
      {(list) => list.map((c) => <ClientCard key={c.leadId} c={c} />)}
    </QueryState>
  );
}

function ClientCard({ c }: { c: Client }) {
  const settings = useSettings();
  const pay = useRecordPayment();
  const check = useChecklist();
  const hand = useHandover();
  const toast = useToast();
  const { open } = useOpenLead();
  const [amt, setAmt] = useState("");
  const [amtErr, setAmtErr] = useState("");
  const cur = settings.data?.currency || "";
  const m = (v: number) => cur + " " + Math.round(v).toLocaleString();
  const done = c.checklist.filter((x) => x.done).length;
  const fail = (e: Error) => toast(e.message);
  return (
    <Panel
      title={c.name}
      extra={
        <>
          <Badge t={c.balance <= 0 ? "Paid" : c.paid ? "Needs balance" : "Needs payment"} />
          <Badge t={c.handover} />
        </>
      }
    >
      <div className="small">
        Won {c.wonAt} · Sales owner {c.ownerName} ·{" "}
        <button className="link" onClick={() => open(c.leadId)}>
          Open full history
        </button>
      </div>
      <div className="flex gap-[18px] flex-wrap text-[13px]">
        <span>
          Agreed <b>{m(c.agreed)}</b>
        </span>
        <span>
          Received <b>{m(c.paid)}</b>
        </span>
        <span>
          Balance <b>{m(c.balance)}</b>
        </span>
      </div>
      {c.can.recordPayment && (
        <form
          className="flex gap-2 flex-wrap items-start"
          onSubmit={(e) => {
            e.preventDefault();
            const v = Number(amt);
            if (!(v > 0) || v > c.balance) return setAmtErr("Enter an amount between 1 and the balance");
            setAmtErr("");
            pay.mutate({ id: c.leadId, amount: v }, { onSuccess: () => (toast("Payment recorded"), setAmt("")), onError: (er) => setAmtErr(er.message) });
          }}
        >
          <Fld l="Amount received" error={amtErr || undefined}>
            <input type="number" value={amt} aria-invalid={!!amtErr} onChange={(e) => setAmt(e.target.value)} />
          </Fld>
          <button className="btn sm:mt-[18px]" type="submit" disabled={pay.isPending}>
            {pay.isPending ? "Saving…" : "Record payment"}
          </button>
        </form>
      )}
      <b>
        Onboarding checklist ({done}/{c.checklist.length})
      </b>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-1.5">
        {c.checklist.map((o, i) => (
          <label key={o.label} className="flex gap-[7px] items-center text-[13px]">
            <input type="checkbox" checked={o.done} disabled={!c.can.editChecklist || check.isPending} onChange={(e) => check.mutate({ id: c.leadId, index: i, done: e.target.checked }, { onError: fail })} />
            {o.label}
          </label>
        ))}
      </div>
      {c.handover === "Preparing" && (
        <button className="btn self-start" disabled={!c.can.sendHandover || hand.isPending} onClick={() => hand.mutate({ id: c.leadId, action: "send" }, { onSuccess: () => toast("Sent to delivery team"), onError: fail })}>
          {done === c.checklist.length ? "Hand over to delivery" : "Complete checklist to hand over"}
        </button>
      )}
      {c.handover === "Sent to delivery" &&
        (c.can.acceptHandover ? (
          <div className="flex gap-2">
            <button className="btn btn-grn" disabled={hand.isPending} onClick={() => hand.mutate({ id: c.leadId, action: "accept" }, { onSuccess: () => toast("Handover accepted"), onError: fail })}>
              Accept handover
            </button>
            <button className="btn btn-alt" disabled={hand.isPending} onClick={() => hand.mutate({ id: c.leadId, action: "return" }, { onSuccess: () => toast("Returned to sales"), onError: fail })}>
              Return to sales
            </button>
          </div>
        ) : (
          <p className="small m-0">Waiting for the delivery team to accept.</p>
        ))}
    </Panel>
  );
}
