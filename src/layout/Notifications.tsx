import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMarkRead, useNotifications } from "@/api/endpoints";
import { pageOf } from "@/lib/pages";
import { Empty, ErrorState, fmtDateTime, Loading } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";

export function Notifications() {
  const [open, setOpen] = useState(false);
  const q = useNotifications();
  const mark = useMarkRead();
  const nav = useNavigate();
  const toast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const unread = q.data?.filter((n) => !n.read).length || 0;

  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box}>
      <button className="btn btn-alt" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="true">
        Notifications
        {unread > 0 && (
          <span className="bg-red-600 text-white rounded-full text-[11px] px-1.5 ml-1.5" aria-label={unread + " unread"}>
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-3.5 top-[52px] w-[360px] max-w-[calc(100vw-28px)] max-h-[70vh] overflow-auto p-2.5 bg-white border border-line rounded-[10px] shadow-[0_10px_30px_rgba(16,24,40,.16)] z-30">
          <div className="flex justify-between items-center">
            <b>Notifications</b>
            {unread > 0 && (
              <button
                className="link"
                disabled={mark.isPending}
                onClick={() => mark.mutate("all", { onError: (e) => toast(e.message) })}
              >
                Mark all read
              </button>
            )}
          </div>
          {q.isPending ? (
            <Loading rows={3} />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !q.data?.length ? (
            <Empty t="No notifications." />
          ) : (
            q.data.slice(0, 12).map((n) => (
              <button
                key={n.id}
                className={"block w-full text-left bg-transparent border-0 border-b border-line-soft px-1 py-2 cursor-pointer " + (n.read ? "" : "font-semibold")}
                onClick={() => {
                  if (!n.read) mark.mutate(n.id);
                  setOpen(false);
                  nav(pageOf(n.page)?.path || "/");
                }}
              >
                {n.text}
                <span className="block small font-normal">{fmtDateTime(n.createdAt)}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
