import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { setUnauthorizedHandler, tokenStore } from "@/api/client";
import { fetchMe, login as apiLogin, logout as apiLogout } from "@/api/endpoints";
import type { LoginInput, PageKey, Permission, Session } from "@/api/contract";

interface AuthValue {
  session: Session | null;
  /** true while checking a saved sign-in on first load */
  booting: boolean;
  bootError: string | null;
  retryBoot: () => void;
  signIn: (body: LoginInput) => Promise<void>;
  signOut: () => Promise<void>;
  /** Permission check. Screens and buttons use only this — never role names. */
  can: (p: Permission) => boolean;
  canPage: (p: PageKey) => boolean;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const clear = useCallback(() => {
    tokenStore.set(null);
    setSession(null);
    qc.clear();
  }, [qc]);

  const boot = useCallback(() => {
    setBooting(true);
    setBootError(null);
    fetchMe()
      .then(setSession)
      .catch((e) => {
        if (e?.status === 401 || e?.status === 403) clear();
        else setBootError(e?.message || "Could not load your workspace.");
      })
      .finally(() => setBooting(false));
  }, [clear]);

  useEffect(() => {
    setUnauthorizedHandler(clear);
    boot();
  }, [boot, clear]);

  const signIn = async (body: LoginInput) => {
    const s = await apiLogin(body);
    tokenStore.set(s.token);
    qc.clear();
    setSession(s);
    navigate("/", { replace: true }); // every sign-in starts on the Dashboard, as in the design
  };

  const signOut = async () => {
    try {
      await apiLogout();
    } catch {
      /* sign out locally even if the server call fails */
    }
    clear();
  };

  const can = (p: Permission) => !!session?.permissions.includes(p);
  const canPage = (p: PageKey) => can(`page:${p}`);

  return <Ctx.Provider value={{ session, booting, bootError, retryBoot: boot, signIn, signOut, can, canPage }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be inside AuthProvider");
  return v;
}

/** Signed-in user and helpers. Only use inside the signed-in layout. */
export function useMe() {
  const a = useAuth();
  if (!a.session) throw new Error("Not signed in");
  return { ...a, me: a.session.user };
}
