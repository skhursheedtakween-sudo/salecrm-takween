import { useState } from "react";
import { useLookups } from "@/api/endpoints2";
import { useEnquiries, useMarkReplied, useSalesLookups, useSubmitEnquiry } from "@/api/endpoints3";
import type { EnquiryInput } from "@/api/contract3";
import { Badge, Fld, fmtDateTime, FormError, Panel, QueryState, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useOpenLead } from "@/lib/useOpenLead";
import { USE_MOCKS } from "@/lib/env";

export function Enquiries() {
  const list = useEnquiries();
  const replied = useMarkReplied();
  const toast = useToast();
  const { open } = useOpenLead();
  return (
    <>
      <Panel title="Enquiries from our websites">
        <QueryState q={list} empty="No website enquiries yet." rows={4}>
          {(es) => (
            <Table head={["Received", "Website", "From", "Service", "Message", "Status", ""]} rowCount={es.length}>
              {es.map((e) => (
                <tr key={e.id}>
                  <td className="td whitespace-nowrap">{fmtDateTime(e.at)}</td>
                  <td className="td">{e.site}</td>
                  <td className="td">
                    <b>{e.company}</b>
                    <div className="small">
                      {e.name} · {e.email || e.phone}
                    </div>
                  </td>
                  <td className="td">{e.service}</td>
                  <td className="td">{e.message}</td>
                  <td className="td">
                    <Badge t={e.status === "New" ? "Needs reply" : "Done"} />
                  </td>
                  <td className="td whitespace-nowrap">
                    <div className="flex gap-1.5">
                      {e.leadId && (
                        <button className="btn btn-alt" onClick={() => open(e.leadId)}>
                          Open lead
                        </button>
                      )}
                      {e.status === "New" && (
                        <button className="btn" disabled={replied.isPending} onClick={() => replied.mutate(e.id, { onSuccess: () => toast("Marked as replied"), onError: (er) => toast(er.message) })}>
                          Mark replied
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </QueryState>
      </Panel>
      {USE_MOCKS && <Simulator />}
    </>
  );
}

function Simulator() {
  const sales = useSalesLookups();
  const lookups = useLookups();
  const submit = useSubmitEnquiry();
  const toast = useToast();
  const blank = (): EnquiryInput => ({ site: sales.data?.enquirySites[0] || "", name: "", company: "", phone: "", email: "", service: lookups.data?.services[0] || "", message: "" });
  const [f, setF] = useState<EnquiryInput>(blank);
  const [err, setErr] = useState("");
  const set = (k: keyof EnquiryInput) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Panel title="Website form simulator">
      <p className="small m-0">Shows what happens when a visitor submits a form. The real website connection is built in production.</p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.name.trim() || !(f.email.trim() || f.phone.trim())) return setErr("Name and email or phone are required");
          setErr("");
          submit.mutate({ ...f, site: f.site || sales.data?.enquirySites[0] || "", service: f.service || lookups.data?.services[0] || "" }, { onSuccess: () => (toast("Enquiry captured and assigned"), setF(blank())) });
        }}
      >
        <div className="flex flex-wrap gap-2.5 items-start">
          <Fld l="Website">
            <Sel value={f.site} onChange={set("site")} list={sales.data?.enquirySites || []} />
          </Fld>
          {(
            [
              ["name", "Name *"],
              ["company", "Company"],
              ["phone", "Phone"],
              ["email", "Email"],
            ] as [keyof EnquiryInput, string][]
          ).map(([k, l]) => (
            <Fld key={k} l={l} error={k === "name" ? err || undefined : undefined}>
              <input value={f[k]} onChange={set(k)} />
            </Fld>
          ))}
          <Fld l="Service">
            <Sel value={f.service} onChange={set("service")} list={lookups.data?.services || []} />
          </Fld>
          <Fld l="Message" wide>
            <textarea rows={2} value={f.message} onChange={set("message")} />
          </Fld>
        </div>
        <FormError error={submit.error} />
        <button className="btn self-start" type="submit" disabled={submit.isPending}>
          {submit.isPending ? "Submitting…" : "Submit enquiry"}
        </button>
      </form>
    </Panel>
  );
}
