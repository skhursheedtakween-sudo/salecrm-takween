import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

const Ctx = createContext<(msg: string) => void>(() => {});

/** Small message in the bottom-right corner, same as the design. Only shown after the API confirms. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(""), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  const toast = useCallback((m: string) => setMsg(m), []);
  return (
    <Ctx.Provider value={toast}>
      {children}
      <div role="status" aria-live="polite" className="fixed bottom-[18px] right-[18px] max-w-[calc(100vw-36px)] z-[60]">
        {msg && <div className="bg-navy text-white px-4 py-2.5 rounded-[9px]">{msg}</div>}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
