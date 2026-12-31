import type { PageKey } from "@/api/contract";

/** Sidebar screens: same names and order as the design. `phase` = build order. */
export const PAGES: { key: PageKey; label: string; path: string; phase: number }[] = [
  { key: "dashboard", label: "Dashboard", path: "/", phase: 5 },
  { key: "tasks", label: "Tasks", path: "/tasks", phase: 2 },
  { key: "requests", label: "Lead Requests", path: "/lead-requests", phase: 2 },
  { key: "leads", label: "All Leads", path: "/leads", phase: 2 },
  { key: "research", label: "Research Queue", path: "/research", phase: 2 },
  { key: "outreach", label: "Outreach Desk", path: "/outreach", phase: 3 },
  { key: "followups", label: "Follow-ups & Meetings", path: "/follow-ups", phase: 3 },
  { key: "pipeline", label: "Sales Pipeline", path: "/pipeline", phase: 3 },
  { key: "proposals", label: "Proposals", path: "/proposals", phase: 4 },
  { key: "clients", label: "Clients & Handover", path: "/clients", phase: 4 },
  { key: "enquiries", label: "Website Enquiries", path: "/enquiries", phase: 4 },
  { key: "reports", label: "Reports", path: "/reports", phase: 5 },
  { key: "data", label: "Excel Import / Export", path: "/excel", phase: 2 },
  { key: "team", label: "Team & Roles", path: "/team", phase: 1 },
  { key: "process", label: "Workflow & Gaps", path: "/workflow", phase: 5 },
  { key: "settings", label: "Settings & Audit", path: "/settings", phase: 1 },
];

export const pageOf = (key: PageKey) => PAGES.find((p) => p.key === key);
