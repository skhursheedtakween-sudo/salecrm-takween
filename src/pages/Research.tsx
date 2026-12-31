import { useMe } from "@/auth/AuthContext";
import { LeadTable } from "./LeadTable";

export function Research() {
  const { can } = useMe();
  return (
    <>
      <p className="small m-0">Open a lead, record website status, pain points and service opportunities, then submit it back to the requester.</p>
      <LeadTable view="research" selectable={can("leads:assign")} />
    </>
  );
}
