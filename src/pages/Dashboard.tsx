import { useNavigate } from "react-router-dom";
import { useMe } from "@/auth/AuthContext";
import { useRoles } from "@/api/endpoints";
import { useUpdateTask } from "@/api/endpoints2";
import { useDashboard } from "@/api/endpoints3";
import { Badge, Bars, Empty, ErrorState, Loading, Panel } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useOpenLead } from "@/lib/useOpenLead";
import { pageOf } from "@/lib/pages";

/** Everything on the dashboard is worked out by the API for the signed-in user's role. */
export function Dashboard() {
  const { me, canPage } = useMe();
  const roles = useRoles();
  const dash = useDashboard();
  const done = useUpdateTask();
  const toast = useToast();
  const nav = useNavigate();
  const { open } = useOpenLead();
  const names = me.roles.map((r) => roles.data?.find((x) => x.id === r)?.name || r).join(" · ");
  const d = dash.data;

  return (
    <>
      <div className="bg-[linear-gradient(120deg,#111c33_0%,#312e81_55%,#4f46e5_100%)] text-white rounded-[14px] px-6 py-5">
        <div className="text-xs opacity-75">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
        <h1 className="!text-white !text-[23px] my-[3px]">Welcome, {me.name}</h1>
        <div>{names} workspace</div>
      </div>
      {dash.isPending ? (
        <Loading rows={6} label="Loading dashboard…" />
      ) : dash.isError ? (
        <ErrorState error={dash.error} onRetry={() => dash.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(165px,1fr))] gap-3">
            {d!.kpis.map((k) => {
              const go = k.page && canPage(k.page) ? () => nav(pageOf(k.page!)?.path || "/") : undefined;
              return (
                <button
                  key={k.label}
                  disabled={!go}
                  onClick={go}
                  style={{ borderLeftColor: k.color }}
                  className="bg-white border border-line border-l-4 rounded-xl p-[13px] text-left cursor-pointer disabled:cursor-default hover:enabled:shadow-[0_8px_20px_rgba(16,24,40,.09)]"
                >
                  <div className="text-xs text-[#6b7591]">{k.label}</div>
                  <div className="text-[22px] font-bold text-[#111c33]">{k.value}</div>
                  {k.sub && <div className="text-[11.5px] text-muted">{k.sub}</div>}
                </button>
              );
            })}
          </div>
          {d!.alerts.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
              {d!.alerts.map((a) => (
                <button key={a.text} onClick={() => nav(pageOf(a.page)?.path || "/")} className="flex gap-2.5 items-center text-left bg-amber-50 border border-amber-300 text-amber-900 rounded-[10px] px-3 py-2.5 cursor-pointer">
                  <b className="text-xl">{a.count}</b>
                  <span>{a.text}</span>
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(360px,100%),1fr))] gap-3.5 items-start">
            <Panel title={d!.tasksTitle} extra={<button className="link" onClick={() => nav("/tasks")}>View all</button>}>
              {d!.tasks.length ? (
                d!.tasks.map((t) => (
                  <div key={t.id} className="flex gap-2.5 items-center py-[7px] px-0.5 border-b border-line-soft">
                    <input
                      type="checkbox"
                      aria-label={"Complete " + t.title}
                      checked={false}
                      disabled={done.isPending}
                      onChange={() => done.mutate({ id: t.id, status: "Done" }, { onSuccess: () => toast("Task completed"), onError: (e) => toast(e.message) })}
                    />
                    <div className="flex-1 min-w-0">
                      <button className="link" onClick={() => (t.leadId ? open(t.leadId) : nav(t.requestId && canPage("requests") ? "/lead-requests" : "/tasks"))}>
                        <b>{t.title}</b>
                      </button>
                      <div className="small">{t.toName}</div>
                    </div>
                    <span className={"small" + (t.overdue ? " !text-red-600 font-semibold" : "")}>
                      {t.overdue ? "Overdue " : "Due "}
                      {t.due}
                    </span>
                  </div>
                ))
              ) : (
                <Empty t="No open tasks." />
              )}
            </Panel>
            {d!.funnel.length > 0 && (
              <Panel title={d!.funnelTitle}>
                <Bars rows={d!.funnel.map((f) => ({ label: f.label, count: f.count }))} />
              </Panel>
            )}
            {d!.workload.length > 0 && (
              <Panel title="Workload by employee" extra={canPage("team") && <button className="link" onClick={() => nav("/team")}>Manage team</button>}>
                <Bars rows={d!.workload.map((w) => ({ label: w.name, count: w.count }))} />
              </Panel>
            )}
            {d!.requests.length > 0 && (
              <Panel title="Lead request progress">
                {d!.requests.map((r) => (
                  <div key={r.id} className="flex gap-2.5 items-center py-[7px] px-0.5 border-b border-line-soft">
                    <div className="flex-1 min-w-0">
                      <b>{r.title}</b>
                      <div className="small">
                        {r.generated} of {r.qty} leads
                      </div>
                    </div>
                    <Badge t={r.status} />
                  </div>
                ))}
              </Panel>
            )}
          </div>
        </>
      )}
    </>
  );
}
