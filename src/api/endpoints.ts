/**
 * TanStack Query hooks for every Phase 1 endpoint.
 * Screens only use these hooks — never fetch directly.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, seg } from "./client";
import type {
  AuditEvent,
  Counters,
  ID,
  LoginInput,
  Notification,
  Paginated,
  Role,
  RoleInput,
  SearchHit,
  Session,
  Settings,
  User,
  UserInput,
  UserWithStats,
  WorkTransferInput,
  WorkTransferResult,
} from "./contract";

export const keys = {
  me: ["me"] as const,
  counters: ["counters"] as const,
  notifications: ["notifications"] as const,
  search: (q: string) => ["search", q] as const,
  users: ["users"] as const,
  roles: ["roles"] as const,
  roleMembers: (id: ID) => ["roles", id, "members"] as const,
  settings: ["settings"] as const,
  audit: (page: number) => ["audit", page] as const,
};

/* ---------- Auth ---------- */
export const login = (body: LoginInput) => api<Session>("/auth/login", { method: "POST", body });
export const fetchMe = () => api<Session>("/auth/me");
export const logout = () => api<void>("/auth/logout", { method: "POST" });

/* ---------- Counters, notifications, search ---------- */
export const useCounters = () =>
  useQuery({ queryKey: keys.counters, queryFn: () => api<Counters>("/me/counters"), refetchInterval: 60_000 });

export const useNotifications = () =>
  useQuery({ queryKey: keys.notifications, queryFn: () => api<Notification[]>("/notifications"), refetchInterval: 30_000 });

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: ID | "all") =>
      api<void>(id === "all" ? "/notifications/read-all" : `/notifications/${seg(id)}/read`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.notifications }),
  });
}

export const useSearch = (q: string) =>
  useQuery({
    queryKey: keys.search(q),
    queryFn: () => api<SearchHit[]>("/search?q=" + encodeURIComponent(q)),
    enabled: q.trim().length > 0,
    staleTime: 10_000,
  });

/* ---------- Team & Roles ---------- */
export const useUsers = () => useQuery({ queryKey: keys.users, queryFn: () => api<UserWithStats[]>("/users") });
export const useRoles = () => useQuery({ queryKey: keys.roles, queryFn: () => api<Role[]>("/roles") });
export const useRoleMembers = (id: ID | null) =>
  useQuery({ queryKey: keys.roleMembers(id || ""), queryFn: () => api<ID[]>(`/roles/${seg(id!)}/members`), enabled: !!id });

function useTeamMutation<TIn, TOut>(fn: (v: TIn) => Promise<TOut>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.users });
      qc.invalidateQueries({ queryKey: keys.roles });
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
  });
}

export const useSaveUser = () =>
  useTeamMutation(({ id, ...body }: Partial<UserInput & { active: boolean }> & { id?: ID }) =>
    id ? api<User>(`/users/${seg(id)}`, { method: "PATCH", body }) : api<User>("/users", { method: "POST", body }),
  );

export const useSaveRole = () =>
  useTeamMutation(({ id, ...body }: RoleInput & { id?: ID }) =>
    id ? api<Role>(`/roles/${seg(id)}`, { method: "PATCH", body }) : api<Role>("/roles", { method: "POST", body }),
  );

export const useDeleteRole = () => useTeamMutation((id: ID) => api<void>(`/roles/${seg(id)}`, { method: "DELETE" }));

export const useTransferWork = () =>
  useTeamMutation((body: WorkTransferInput) => api<WorkTransferResult>("/work-transfers", { method: "POST", body }));

/* ---------- Settings & audit ---------- */
export const useSettings = () => useQuery({ queryKey: keys.settings, queryFn: () => api<Settings>("/settings") });

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Settings>) => api<Settings>("/settings", { method: "PATCH", body }),
    onSuccess: (s) => {
      qc.setQueryData(keys.settings, s);
      qc.invalidateQueries({ queryKey: ["audit"] });
    },
  });
}

export const useAudit = (page: number, pageSize = 25) =>
  useQuery({
    queryKey: keys.audit(page),
    queryFn: () => api<Paginated<AuditEvent>>(`/audit?page=${page}&pageSize=${pageSize}`),
    placeholderData: (prev) => prev,
  });
