import { useState } from "react";
import { useMe } from "@/auth/AuthContext";
import { useSettings } from "@/api/endpoints";
import { useStaff } from "@/api/endpoints2";
import { useMoveStage, usePipeline, useSalesLookups } from "@/api/endpoints3";
import { ErrorState, Loading, Sel } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useOpenLead } from "@/lib/useOpenLead";

export function Pipeline() {
  const { can } = useMe();
  const [who, setWho] = useState("");
  const staff = useStaff();
  const board = usePipeline(who);
  const lookups = useSalesLookups();
  const settings = useSettings();
  const move = useMoveStage();
  const toast = useToast();
  const { open } = useOpenLead();
  const [over, setOver] = useState("");
  const cur = settings.data?.currency || "";
  const fmt = (v: number) => cur + " " + Math.round(v).toLocaleString();
  const stages = (lookups.data?.pipelineStages || []).map((p) => [p.stage, p.label] as [string, string]);
  // The API decides if a move is allowed (the Won rule is on hold); a refusal shows its reason.
  const doMove = (id: string, stage: string) => move.mutate({ id, stage }, { onSuccess: () => toast("Moved to " + stage), onError: (e) => toast(e.message) });

  return (
    <>
      {can("leads:all") && (
        <div className="flex gap-2">
          <Sel aria-label="Sales person" value={who} onChange={(e) => setWho(e.target.value)} all="All sales people" list={(staff.data || []).map((u) => [u.id, u.name])} />
        </div>
      )}
      <p className="small m-0">Drag a card to another column, or use its dropdown.</p>
      {board.isPending ? (
        <Loading rows={6} />
      ) : board.isError ? (
        <ErrorState error={board.error} onRetry={() => board.refetch()} />
      ) : (
        <div className="grid grid-cols-[repeat(6,minmax(190px,1fr))] gap-2.5 overflow-x-auto items-start pb-1">
          {board.data.map((c) => (
            <section
              key={c.stage}
              aria-label={c.label}
              className={"rounded-[10px] p-2 min-h-[200px] max-h-[68vh] overflow-auto " + (over === c.stage ? "bg-brand-100 outline-2 outline-dashed outline-brand-300" : "bg-[#eef1f8]")}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(c.stage);
              }}
              onDragLeave={() => setOver("")}
              onDrop={(e) => {
                e.preventDefault();
                setOver("");
                const id = e.dataTransfer.getData("text");
                const from = board.data.find((x) => x.leads.some((l) => l.id === id));
                if (id && from && from.stage !== c.stage) doMove(id, c.stage);
              }}
            >
              <h3>
                {c.label} ({c.count})
              </h3>
              <div className="small">{fmt(c.total)}</div>
              {c.leads.map((l) => (
                <div key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData("text", l.id)} className="bg-white border border-brand-100 rounded-lg p-2 mt-2 text-[13px] cursor-grab">
                  <button className="link" onClick={() => open(l.id)}>
                    <b>{l.name}</b>
                  </button>
                  <div className="small">{l.ownerName}</div>
                  <div>{fmt(l.value)}</div>
                  <Sel aria-label={"Stage for " + l.name} className="w-full mt-1 text-xs !p-[3px]" value={l.stage} disabled={move.isPending} onChange={(e) => doMove(l.id, e.target.value)} list={stages} />
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
