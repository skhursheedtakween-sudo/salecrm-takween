import { useSearchParams } from "react-router-dom";

/** The lead drawer is opened with ?lead=<id> on any screen, so links and Back work. */
export function useOpenLead() {
  const [sp, setSp] = useSearchParams();
  const open = (id: string) => {
    const n = new URLSearchParams(sp);
    n.set("lead", id);
    setSp(n);
  };
  const close = () => {
    const n = new URLSearchParams(sp);
    n.delete("lead");
    setSp(n);
  };
  return { leadId: sp.get("lead"), open, close };
}
