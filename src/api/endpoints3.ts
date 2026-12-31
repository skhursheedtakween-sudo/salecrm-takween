/** TanStack Query hooks for Phases 3–5. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { writeWorkbook } from "@/lib/excel";
import { api, seg } from "./client";
import type { ID } from "./contract";
import type { Lead, LeadDetail } from "./contract2";
import type {
  ActivityInput,
  Client,
  Dashboard,
  DealInput,
  DealRights,
  Enquiry,
  EnquiryInput,
  ExportKind,
  ExportResult,
  Lookups3,
  PipelineColumn,
  Proposal,
  ProposalInput,
  ProposalStatus,
  Report,
  WorkflowStep,
} from "./contract3";

const ALL = ["leads", "lead", "requests", "request", "tasks", "counters", "notifications", "users", "audit", "followups", "pipeline", "deal", "proposals", "clients", "enquiries", "dashboard", "reports", "workflow"];
/** Reload every list after the API confirms a change. */
function useChange<TIn, TOut>(fn: (v: TIn) => Promise<TOut>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => ALL.forEach((k) => qc.invalidateQueries({ queryKey: [k] })) });
}

export const useSalesLookups = () => useQuery({ queryKey: ["lookups3"], queryFn: () => api<Lookups3>("/lookups/sales"), staleTime: Infinity });

/* ---------- Phase 3 ---------- */
export const useLogActivity = () => useChange(({ id, ...b }: ActivityInput & { id: ID }) => api<LeadDetail>(`/leads/${seg(id)}/activities`, { method: "POST", body: b }));
export const useFollowups = () => useQuery({ queryKey: ["followups"], queryFn: () => api<Lead[]>("/follow-ups") });
export const usePipeline = (owner: string) => useQuery({ queryKey: ["pipeline", owner], queryFn: () => api<PipelineColumn[]>("/pipeline" + (owner ? "?owner=" + owner : "")), placeholderData: (p) => p });
export const useMoveStage = () => useChange(({ id, stage }: { id: ID; stage: string }) => api<Lead>(`/leads/${seg(id)}/stage`, { method: "POST", body: { stage } }));

/* ---------- Phase 4 ---------- */
export const useDeal = (id: ID) => useQuery({ queryKey: ["deal", id], queryFn: () => api<{ rights: DealRights; proposals: Proposal[] }>(`/leads/${seg(id)}/deal`) });
export const useSaveDeal = () => useChange(({ id, ...b }: DealInput & { id: ID }) => api<Lead>(`/leads/${seg(id)}/deal`, { method: "PATCH", body: b }));
export const useCreateProposal = () => useChange(({ id, ...b }: ProposalInput & { id: ID }) => api<Proposal>(`/leads/${seg(id)}/proposals`, { method: "POST", body: b }));
export const useProposals = (status: string) => useQuery({ queryKey: ["proposals", status], queryFn: () => api<Proposal[]>("/proposals" + (status ? "?status=" + encodeURIComponent(status) : "")) });
export const useProposalAction = () =>
  useChange(({ id, action }: { id: ID; action: ProposalStatus | "Approved" }) => api<Proposal>(`/proposals/${seg(id)}/status`, { method: "POST", body: { action } }));
export const useClients = () => useQuery({ queryKey: ["clients"], queryFn: () => api<Client[]>("/clients") });
export const useRecordPayment = () => useChange(({ id, amount }: { id: ID; amount: number }) => api<Client>(`/clients/${seg(id)}/payments`, { method: "POST", body: { amount } }));
export const useChecklist = () => useChange(({ id, index, done }: { id: ID; index: number; done: boolean }) => api<Client>(`/clients/${seg(id)}/checklist`, { method: "PATCH", body: { index, done } }));
export const useHandover = () => useChange(({ id, action }: { id: ID; action: "send" | "accept" | "return" }) => api<Client>(`/clients/${seg(id)}/handover`, { method: "POST", body: { action } }));
export const useEnquiries = () => useQuery({ queryKey: ["enquiries"], queryFn: () => api<Enquiry[]>("/enquiries") });
export const useSubmitEnquiry = () => useChange((b: EnquiryInput) => api<Enquiry>("/enquiries", { method: "POST", body: b }));
export const useMarkReplied = () => useChange((id: ID) => api<Enquiry>(`/enquiries/${seg(id)}/replied`, { method: "POST" }));

/* ---------- Phase 5 ---------- */
export const useDashboard = () => useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/dashboard") });
export const useReport = (from: string, requestId: string) =>
  useQuery({ queryKey: ["reports", from, requestId], queryFn: () => api<Report>("/reports?from=" + from + "&requestId=" + requestId), placeholderData: (p) => p });
export const useWorkflow = () => useQuery({ queryKey: ["workflow"], queryFn: () => api<WorkflowStep[]>("/workflow") });

/** Downloads an Excel file built from the rows the API returns. */
export function useExport() {
  return useMutation({
    mutationFn: async ({ kind, params = {} }: { kind: ExportKind; params?: Record<string, string> }) => {
      const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
      const r = await api<ExportResult>(`/exports/${kind}` + (q ? "?" + q : ""));
      await writeWorkbook(r.sheets, r.fileName);
      return r.fileName;
    },
  });
}
