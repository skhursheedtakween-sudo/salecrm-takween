import { useState } from "react";
import { useMe } from "@/auth/AuthContext";
import { LeadTable } from "./LeadTable";
import { AddLead } from "./Leads";

export function Outreach() {
  const { can } = useMe();
  const [add, setAdd] = useState(false);
  return (
    <>
      <LeadTable
        view="outreach"
        selectable={can("leads:assign")}
        extra={
          can("leads:create") && (
            <button className="btn" onClick={() => setAdd(true)}>
              + Self-sourced lead
            </button>
          )
        }
      />
      {add && <AddLead onClose={() => setAdd(false)} />}
    </>
  );
}
