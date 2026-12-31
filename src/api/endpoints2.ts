/** TanStack Query hooks for Phase 2 endpoints. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, seg } from "./client";
import type { ID, Paginated } from "./contract";
import type {
  AssignmentGroup,
  BulkAssignInput,
  DistributeInput,
  ImportCheckRow,
  ImportInput,
  ImportRecord,
  ImportRow,
  Lead,
  LeadDetail,
  LeadInput,
  LeadList,
  LeadQuery,
  LeadRequest,
  LeadRequestInput,
  Lookups,
  ResearchInput,
  StaffMember,
  Task,
  TaskInput,
} from "./contract2";

const qs = (o: object) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => k + "=" + encodeURIComponent(String(v)))
    .join("&");

/* ---------- Lookups & staff ---------- */
export const useLookups = () => useQuery({ queryKey: ["lookups"], queryFn: () => api<Lookups>("/lookups"), staleTime: Infinity });
export const useStaff = (work: string[] = []) =>
  useQuery({ queryKey: ["staff", work.join(",")], queryFn: () => api<StaffMember[]>("/staff?" + qs({ work: work.join(",") })), staleTime: 60_000 });

/**
 * After any change to leads, requests or tasks, every list that might show it reloads.
 * Nothing is updated on screen before the API confirms.
 */
function useChange<TIn, TOut>(fn: (v: TIn) => Promise<TOut>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      ["leads", "lead", "requests", "request", "tasks", "counters", "notifications", "users", "audit", "imports", "staff"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
  });
}

/* ---------- Lead requests ---------- */
export const useRequests = () => useQuery({ queryKey: ["requests"], queryFn: () => api<LeadRequest[]>("/lead-requests") });
export const useSaveRequest = () =>
  useChange(({ id, ...b }: LeadRequestInput & { id?: ID }) =>
    id ? api<LeadRequest>(`/lead-requests/${seg(id)}`, { method: "PATCH", body: b }) : api<LeadRequest>("/lead-requests", { method: "POST", body: b }),
  );
export const useDeleteRequest = () => useChange((id: ID) => api<void>(`/lead-requests/${seg(id)}`, { method: "DELETE" }));
export const useDistribute = () =>
  useChange(({ id, ...b }: DistributeInput & { id: ID }) => api<{ assigned: number }>(`/lead-requests/${seg(id)}/distribute`, { method: "POST", body: b }));
export const useAssignments = (id: ID) => useQuery({ queryKey: ["request", id, "assignments"], queryFn: () => api<AssignmentGroup[]>(`/lead-requests/${seg(id)}/assignments`) });
export const useRequestLeads = (id: ID) => useQuery({ queryKey: ["request", id, "leads"], queryFn: () => api<Lead[]>(`/lead-requests/${seg(id)}/leads`) });
export const useChangeAssignment = () =>
  useChange(({ id, ...b }: { id: ID; kind: AssignmentGroup["kind"]; fromUserId: ID; toUserId: ID }) =>
    api<{ moved: number }>(`/lead-requests/${seg(id)}/assignments/change`, { method: "POST", body: b }),
  );
export const useRemoveAssignment = () =>
  useChange(({ id, ...b }: { id: ID; kind: "research" | "sales"; userId: ID }) =>
    api<{ returned: number }>(`/lead-requests/${seg(id)}/assignments/remove`, { method: "POST", body: b }),
  );
export const useAddRequestLead = () =>
  useChange(({ id, ...b }: { id: ID; name: string; phone: string; email: string }) => api<Lead>(`/lead-requests/${seg(id)}/leads`, { method: "POST", body: b }));

/* ---------- Leads ---------- */
export const useLeads = (q: LeadQuery) =>
  useQuery({ queryKey: ["leads", q], queryFn: () => api<LeadList>("/leads?" + qs(q)), placeholderData: (prev) => prev });
export const useLead = (id: ID | null) =>
  useQuery({ queryKey: ["lead", id], queryFn: () => api<LeadDetail>(`/leads/${seg(id!)}`), enabled: !!id });
export const useAddLead = () => useChange((b: LeadInput) => api<Lead>("/leads", { method: "POST", body: b }));
export const useSaveLeadDetails = () => useChange(({ id, ...b }: Partial<LeadInput> & { id: ID }) => api<Lead>(`/leads/${seg(id)}`, { method: "PATCH", body: b }));
export const useSaveResearch = () => useChange(({ id, ...b }: ResearchInput & { id: ID }) => api<LeadDetail>(`/leads/${seg(id)}/research`, { method: "PUT", body: b }));
export const useAssignLead = () =>
  useChange(({ id, ...b }: { id: ID; kind: "research" | "sales"; userId: ID | "" }) => api<LeadDetail>(`/leads/${seg(id)}/assign`, { method: "POST", body: b }));
export const useBulkAssign = () => useChange((b: BulkAssignInput) => api<{ assigned: number }>("/leads/assign", { method: "POST", body: b }));
export const useDeleteLeads = () => useChange((leadIds: ID[]) => api<{ deleted: number }>("/leads/delete", { method: "POST", body: { leadIds } }));

/* ---------- Tasks ---------- */
export const useTasks = (q: { assignee?: string; status: string; page: number; pageSize: number }) =>
  useQuery({ queryKey: ["tasks", q], queryFn: () => api<Paginated<Task>>("/tasks?" + qs(q) + (q.status === "" ? "&status=" : "")), placeholderData: (prev) => prev });
export const useCreateTask = () => useChange((b: TaskInput) => api<{ created: number }>("/tasks", { method: "POST", body: b }));
export const useUpdateTask = () =>
  useChange(({ id, ...b }: { id: ID; status?: "Open" | "Done"; due?: string; to?: ID }) => api<Task>(`/tasks/${seg(id)}`, { method: "PATCH", body: b }));

/* ---------- Excel import ---------- */
export const checkImportRows = (rows: ImportRow[]) => api<ImportCheckRow[]>("/imports/check", { method: "POST", body: { rows } });
export const useRunImport = () => useChange((b: ImportInput) => api<ImportRecord>("/imports", { method: "POST", body: b }));
export const useImports = () => useQuery({ queryKey: ["imports"], queryFn: () => api<ImportRecord[]>("/imports") });
