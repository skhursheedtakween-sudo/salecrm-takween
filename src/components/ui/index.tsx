/** Shared UI pieces copied from the design prototype's look. */
import { forwardRef, useEffect, useId, useRef, type ReactNode, type SelectHTMLAttributes } from "react";
import { ApiError } from "@/api/client";

/* ---------- Badge (same colour rules as the design) ---------- */
export function tone(t: string): "ok" | "bad" | "warn" | "info" {
  if (/Won|Done|Accepted|Paid|Interested$|Active|Valid|In outreach|Delivery accepted/.test(t) && !/Not/.test(t)) return "ok";
  if (/Not Interested|Overdue|Disqualified|Rejected|Invalid|High|Inactive|Broken/.test(t)) return "bad";
  if (/Follow|Needs|Preparing|Not Reachable|Duplicate|Medium|Ready|Meeting/.test(t)) return "warn";
  return "info";
}
const TONES = {
  ok: "bg-emerald-100 text-emerald-800",
  bad: "bg-red-100 text-red-800",
  warn: "bg-amber-100 text-amber-800",
  info: "bg-brand-100 text-brand-text",
};
export const Badge = ({ t }: { t: string }) => (
  <span className={"inline-block px-2 py-0.5 rounded-full text-[11.5px] m-px whitespace-nowrap " + TONES[tone(t)]}>{t}</span>
);

/* ---------- Layout blocks ---------- */
export function Panel({ title, extra, children, className = "" }: { title: ReactNode; extra?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={"panel " + className}>
      <div className="flex justify-between items-center gap-2.5 flex-wrap">
        <h2>{title}</h2>
        {extra && <div className="flex gap-2 flex-wrap items-center">{extra}</div>}
      </div>
      {children}
    </section>
  );
}

export function Table({ head, children, rowCount }: { head: ReactNode[]; children: ReactNode; rowCount: number }) {
  if (!rowCount) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse" style={{ minWidth: head.length * 110 }}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className="th" scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_tr:hover_td]:bg-[#f8faff]">{children}</tbody>
      </table>
    </div>
  );
}

/* ---------- States: loading, empty, error ---------- */
export const Empty = ({ t }: { t: string }) => <div className="text-muted py-3 px-1 text-[13px]">{t}</div>;

export function Loading({ rows = 4, label = "Loading…" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-2 py-1">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-7 rounded-md bg-line-soft animate-pulse" style={{ width: 100 - i * 9 + "%" }} />
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong.";
  const denied = error instanceof ApiError && error.status === 403;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 bg-red-50 border border-red-200 text-red-900 rounded-[10px] px-3 py-2.5 text-[13px]">
      <span className="font-semibold">{denied ? "Access denied" : "Couldn't load this"}</span>
      <span className="flex-1 min-w-[180px]">{msg}</span>
      {onRetry && !denied && (
        <button className="btn btn-alt" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Renders loading / error / empty / content for a query in one line. */
export function QueryState<T>({
  q,
  empty,
  isEmpty,
  children,
  rows,
}: {
  q: { data: T | undefined; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  empty: string;
  isEmpty?: (d: T) => boolean;
  children: (d: T) => ReactNode;
  rows?: number;
}) {
  if (q.isPending) return <Loading rows={rows} />;
  if (q.isError || q.data === undefined) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (isEmpty ? isEmpty(q.data) : Array.isArray(q.data) && q.data.length === 0) return <Empty t={empty} />;
  return <>{children(q.data)}</>;
}

/* ---------- Form fields ---------- */
export function Fld({ l, children, wide, error, hint }: { l: ReactNode; children: ReactNode; wide?: boolean; error?: string; hint?: string }) {
  return (
    <label className={"fld flex flex-col gap-[3px] text-xs text-muted" + (wide ? " basis-full w-full" : "")}>
      {l}
      {children}
      {hint && !error && <span className="text-[11.5px]">{hint}</span>}
      {error && (
        <span className="text-[11.5px] text-red-700" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

type Opt = string | [string, string];
type SelProps = { list: Opt[]; all?: string } & SelectHTMLAttributes<HTMLSelectElement>;
/** Select with optional "all" first option. forwardRef so React Hook Form can register it. */
export const Sel = forwardRef<HTMLSelectElement, SelProps>(function Sel({ list, all, ...p }, ref) {
  return (
    <select ref={ref} {...p}>
      {all !== undefined && <option value="">{all}</option>}
      {list.map((x) =>
        Array.isArray(x) ? (
          <option key={x[0]} value={x[0]}>
            {x[1]}
          </option>
        ) : (
          <option key={x} value={x}>
            {x}
          </option>
        ),
      )}
    </select>
  );
});

/** Form-level error (e.g. save failed). Input stays in the form so nothing is lost. */
export const FormError = ({ error }: { error: unknown }) =>
  error ? (
    <div role="alert" className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-3 py-2 text-[13px]">
      {error instanceof Error ? error.message : "Save failed. Your changes are still here — try again."}
    </div>
  ) : null;

/* ---------- Modal / drawer ---------- */
export function Modal({ title, onClose, children, side }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>("input,select,textarea,button:not([data-close])");
    first?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus();
    };
  }, [onClose]);
  return (
    <div
      className={"fixed inset-0 bg-[rgba(17,28,51,.45)] flex items-center z-40 " + (side ? "justify-end" : "justify-center p-4")}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={
          "bg-white p-[18px] overflow-auto flex flex-col gap-3 [&>*]:shrink-0 " +
          (side ? "w-[min(640px,100%)] h-full" : "rounded-[14px] w-[min(760px,100%)] max-h-[88vh]")
        }
      >
        <div className="flex justify-between items-center gap-2.5">
          <h2 id={id}>{title}</h2>
          <button className="btn btn-alt" data-close onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- Pager ---------- */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex gap-2 items-center justify-center">
      <button className="btn btn-alt" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button className="btn btn-alt" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}

export const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/* ---------- Simple bar chart (same as design) ---------- */
export function Bars({ rows, fmt }: { rows: { label: string; count: number }[]; fmt?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="list-none p-0 m-0 flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(90px,160px)_1fr_48px] gap-2.5 items-center text-[13px]">
          <span>{r.label}</span>
          <div className="h-2.5 bg-line-soft rounded-lg overflow-hidden" role="img" aria-label={r.label + ": " + r.count}>
            <div className="h-full bg-[linear-gradient(90deg,#818cf8,#4f46e5)]" style={{ width: (r.count / max) * 100 + "%" }} />
          </div>
          <b className="text-right">{fmt ? fmt(r.count) : r.count}</b>
        </li>
      ))}
    </ul>
  );
}
