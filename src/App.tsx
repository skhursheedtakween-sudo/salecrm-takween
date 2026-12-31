import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { AppLayout } from "./layout/AppLayout";
import { SignIn } from "./pages/SignIn";
import { Team } from "./pages/Team";
import { SettingsAudit } from "./pages/SettingsAudit";
import { Dashboard } from "./pages/Dashboard";
import { Tasks } from "./pages/Tasks";
import { Requests } from "./pages/Requests";
import { Leads } from "./pages/Leads";
import { Research } from "./pages/Research";
import { DataTools } from "./pages/DataTools";
import { Outreach } from "./pages/Outreach";
import { Followups } from "./pages/Followups";
import { Pipeline } from "./pages/Pipeline";
import { Proposals } from "./pages/Proposals";
import { Clients } from "./pages/Clients";
import { Enquiries } from "./pages/Enquiries";
import { Reports } from "./pages/Reports";
import { Process } from "./pages/Process";
import { PAGES } from "./lib/pages";
import { ErrorState, Loading } from "./components/ui";
import { ApiError } from "./api/client";
import type { PageKey } from "./api/contract";
import type { ReactNode } from "react";

const SCREENS: Record<PageKey, ReactNode> = {
  dashboard: <Dashboard />,
  tasks: <Tasks />,
  requests: <Requests />,
  leads: <Leads />,
  research: <Research />,
  data: <DataTools />,
  outreach: <Outreach />,
  followups: <Followups />,
  pipeline: <Pipeline />,
  proposals: <Proposals />,
  clients: <Clients />,
  enquiries: <Enquiries />,
  reports: <Reports />,
  process: <Process />,
  team: <Team />,
  settings: <SettingsAudit />,
};

/** Blocks a screen when the API did not give its permission. */
function Guard({ page, children }: { page: PageKey; children: ReactNode }) {
  const { canPage } = useAuth();
  return canPage(page) ? <>{children}</> : <ErrorState error={new ApiError(403, { message: "Your role does not include this screen." })} />;
}

export function App() {
  const { session, booting, bootError, retryBoot } = useAuth();
  if (booting)
    return (
      <div className="max-w-md mx-auto mt-24 p-4">
        <Loading rows={3} label="Loading your workspace…" />
      </div>
    );
  if (bootError)
    return (
      <div className="max-w-md mx-auto mt-24 p-4">
        <ErrorState error={new Error(bootError)} onRetry={retryBoot} />
      </div>
    );
  if (!session) return <SignIn />;
  return (
    <Routes>
      <Route element={<AppLayout />}>
        {PAGES.map((p) => (
          <Route key={p.key} path={p.path} element={<Guard page={p.key}>{SCREENS[p.key]}</Guard>} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
