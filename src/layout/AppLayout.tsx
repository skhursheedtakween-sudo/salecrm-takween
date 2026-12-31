import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useMe } from "@/auth/AuthContext";
import { useCounters, useRoles, useSearch } from "@/api/endpoints";
import { PAGES } from "@/lib/pages";
import { Notifications } from "./Notifications";
import { LeadDrawer } from "@/pages/LeadDrawer";
import { useOpenLead } from "@/lib/useOpenLead";

/** Signed-in shell: dark sidebar, white top bar, page title. Same as the design. */
export function AppLayout() {
  const { me, canPage, signOut } = useMe();
  const counters = useCounters();
  const roles = useRoles();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  const roleNames = me.roles.map((r) => roles.data?.find((x) => x.id === r)?.name || r).join(", ");
  const initials = me.name.split(" ").map((x) => x[0]).slice(0, 2).join("");
  const badge: Partial<Record<string, number>> = { tasks: counters.data?.tasks, enquiries: counters.data?.enquiries };
  const current = PAGES.find((p) => p.path === loc.pathname);
  const { leadId } = useOpenLead();

  return (
    <div className="flex min-h-screen">
      {menu && <div className="fixed inset-0 bg-[rgba(17,28,51,.4)] z-30 min-[901px]:hidden" onClick={() => setMenu(false)} aria-hidden />}
      <aside
        className={
          "w-[228px] bg-navy text-[#c9d3ea] px-2.5 py-3.5 shrink-0 flex flex-col h-screen overflow-auto sticky top-0 " +
          "max-[900px]:fixed max-[900px]:z-[35] max-[900px]:transition-[left] max-[900px]:duration-200 " +
          (menu ? "max-[900px]:left-0" : "max-[900px]:-left-[240px]")
        }
        aria-label="Main menu"
      >
        <div className="text-white font-bold text-[15px] px-2.5 pt-1 pb-3.5">Sales Workspace &amp; CRM</div>
        <nav className="flex flex-col">
          {PAGES.filter((p) => canPage(p.key)).map((p) => (
            <NavLink
              key={p.key}
              to={p.path}
              end
              className={({ isActive }) =>
                "flex justify-between w-full text-left px-3 py-[7px] rounded-lg text-[13.5px] no-underline " +
                (isActive ? "bg-brand-500 text-white" : "text-[#c9d3ea] hover:bg-navy-600")
              }
            >
              {p.label}
              {!!badge[p.key] && <span className="bg-white/15 rounded-full px-[7px] text-[11.5px]">{badge[p.key]}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="flex gap-2.5 items-center mt-auto p-2.5 bg-navy-700 rounded-[10px] text-white text-xs">
          <div className="w-[34px] h-[34px] rounded-full bg-brand-400 flex items-center justify-center font-bold shrink-0">{initials}</div>
          <div className="min-w-0">
            <b>{me.name}</b>
            <div>{roleNames}</div>
          </div>
        </div>
        <button className="mt-2 bg-navy-600 text-red-200 border-0 rounded-lg p-2 cursor-pointer hover:bg-red-900 hover:text-white" onClick={signOut}>
          Sign out
        </button>
      </aside>

      <div className="flex-1 min-w-0">
        <header className="flex gap-2.5 items-center bg-white px-[18px] py-[9px] border-b border-line sticky top-0 z-[15] max-[900px]:px-2.5 max-[900px]:py-2 max-[900px]:flex-wrap">
          <button className="btn btn-alt min-[901px]:hidden" onClick={() => setMenu(!menu)} aria-expanded={menu}>
            Menu
          </button>
          <GlobalSearch />
          <div className="flex-1" />
          <Notifications />
          <button className="btn btn-alt" onClick={signOut}>
            Sign out
          </button>
        </header>
        <main className="px-5 py-[18px] flex flex-col gap-3.5 max-[900px]:p-3">
          {current && current.key !== "dashboard" && <h1>{current.label}</h1>}
          <Outlet />
        </main>
      </div>
      {leadId && canPage("leads") && <LeadDrawer key={leadId} id={leadId} />}
    </div>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const { open } = useOpenLead();
  const box = useRef<HTMLDivElement>(null);
  const { canPage } = useMe();
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const off = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setQ("");
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, []);
  const hits = useSearch(debounced);
  if (!canPage("leads")) return null;
  return (
    <div className="relative flex-[0_1_320px] max-[900px]:flex-[1_1_140px]" ref={box}>
      <input
        className="w-full"
        placeholder="Search business, phone, email…"
        aria-label="Search leads"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQ("")}
      />
      {q.trim() && (
        <div className="absolute top-10 left-0 w-[340px] max-w-[90vw] bg-white border border-line rounded-[10px] shadow-[0_10px_30px_rgba(16,24,40,.16)] z-30">
          {hits.isPending || debounced !== q.trim() ? (
            <div className="text-muted p-3 text-[13px]">Searching…</div>
          ) : hits.isError ? (
            <div className="text-red-700 p-3 text-[13px]">Search failed. Try again.</div>
          ) : hits.data?.length ? (
            hits.data.map((l) => (
              <button
                key={l.id}
                className="block w-full text-left bg-transparent border-0 px-3 py-2 cursor-pointer hover:bg-[#f3f5fa]"
                onClick={() => {
                  setQ("");
                  open(l.id);
                }}
              >
                {l.name} <span className="small">{l.city} · {l.stage}</span>
              </button>
            ))
          ) : (
            <div className="text-muted p-3 text-[13px]">No match</div>
          )}
        </div>
      )}
    </div>
  );
}
