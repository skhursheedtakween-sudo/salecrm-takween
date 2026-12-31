import type { ApiErrorBody } from "./contract";
import { USE_MOCKS } from "@/lib/env";

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "/api";

/**
 * SESSION SECURITY
 * - Production: the API keeps the session in an httpOnly, Secure, SameSite cookie, so JavaScript
 *   can never read it (protects against token theft by XSS). Every request is sent with credentials.
 * - If the API also returns a token, it is held in memory only — never in localStorage or
 *   sessionStorage — and is gone when the tab is closed or reloaded. (Only in local mock mode is the
 *   fake mock token kept in sessionStorage, so QA can reload pages; that code is not in production builds.)
 * - CSRF: if the API sets a readable "XSRF-TOKEN" cookie, its value is sent back in the
 *   "X-XSRF-TOKEN" header on every change (double-submit cookie pattern).
 */
let memoryToken: string | null = null;
const DEV_KEY = "tds-crm-mock-session"; // local mock mode only: keeps the fake mock user signed in across reloads
export const tokenStore = {
  get: () => memoryToken ?? (USE_MOCKS ? sessionStorage.getItem(DEV_KEY) : null),
  set: (t: string | null) => {
    memoryToken = t || null;
    if (USE_MOCKS) t ? sessionStorage.setItem(DEV_KEY, t) : sessionStorage.removeItem(DEV_KEY);
  },
};

const xsrf = () => document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))?.slice(11);

/** Encodes one URL path segment so an id can never change which endpoint is called (e.g. "../users"). */
export const seg = (v: string | number) => encodeURIComponent(String(v));

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  constructor(status: number, body: ApiErrorBody) {
    super(body.message || "Something went wrong");
    this.status = status;
    this.fieldErrors = body.fieldErrors;
  }
}

/** Called when the API says the session has expired (401). */
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method || "GET";
  const token = tokenStore.get();
  const csrf = method !== "GET" ? xsrf() : undefined;
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(csrf ? { "X-XSRF-TOKEN": decodeURIComponent(csrf) } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, { message: "Can't reach the server. Check your connection and try again." });
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    throw new ApiError(res.status, { message: res.ok ? "The server sent a reply the app couldn't read." : "The server had a problem (" + res.status + "). Please try again." });
  }
  if (!res.ok) {
    if (res.status === 401 && path !== "/auth/login") onUnauthorized();
    const body = json as Partial<ApiErrorBody> | undefined;
    throw new ApiError(res.status, { message: typeof body?.message === "string" ? body.message : res.statusText || "Request failed", fieldErrors: body?.fieldErrors });
  }
  return json as T;
}
