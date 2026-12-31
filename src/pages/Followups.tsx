import { useFollowups } from "@/api/endpoints3";
import { Badge, Empty, ErrorState, Loading, Panel } from "@/components/ui";
import { useOpenLead } from "@/lib/useOpenLead";
import { addDays, today } from "@/lib/dates";
import type { Lead } from "@/api/contract2";

const GROUPS: [string, (l: Lead) => boolean][] = [
  ["Overdue", (l) => l.nextDate < today()],
  ["Today", (l) => l.nextDate === today()],
  ["Next 7 days", (l) => l.nextDate > today() && l.nextDate <= addDays(7)],
  ["Later", (l) => l.nextDate > addDays(7)],
];

export function Followups() {
  const q = useFollowups();
  const { open } = useOpenLead();
  if (q.isPending) return <Loading rows={6} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(360px,100%),1fr))] gap-3.5 items-start">
      {GROUPS.map(([g, fn]) => {
        const x = q.data.filter(fn);
        return (
          <Panel key={g} title={g + " (" + x.length + ")"}>
            {x.length ? (
              x.map((l) => (
                <div key={l.id} className="flex gap-2.5 items-center py-[7px] px-0.5 border-b border-line-soft">
                  <div className="flex-1 min-w-0">
                    <button className="link" onClick={() => open(l.id)}>
                      <b>{l.name}</b>
                    </button>
                    <div className="small">
                      {l.ownerName} · {l.nextDate}
                    </div>
                  </div>
                  <Badge t={l.stage} />
                </div>
              ))
            ) : (
              <Empty t="Nothing scheduled." />
            )}
          </Panel>
        );
      })}
    </div>
  );
}
