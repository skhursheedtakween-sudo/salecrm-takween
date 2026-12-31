import { useWorkflow } from "@/api/endpoints3";
import { Badge, Panel, QueryState, Table } from "@/components/ui";

/** Review notes for management (content, not data). Counts on the steps come from the API. */
const GAPS: [string, string, string][] = [
  ["Duplicate outreach", "Two people can contact the same business from separate sheets.", "Central duplicate check on import and manual entry. Included."],
  ["No accountability after handover", "A sheet sent back has no deadline or owner.", "Every handover creates a task and notification. Included."],
  ["Missed callbacks", "Follow-up dates sit inside cells.", "Follow-up date is mandatory for callbacks and meetings. Included."],
  ["Consent and opt-outs", "Cold email and calls are regulated (e.g. UK PECR and GDPR).", "Do-not-contact flag is included; get legal advice on lawful basis and suppression lists."],
  ["Stages after meeting not defined", "Proposal, discount and payment rules are not yet agreed.", "Management to approve pipeline stages, discount limit and handover checklist."],
  ["Response-time target", "Website enquiries can go cold.", "Agree a reply target; production should escalate automatically."],
  ["Production needs", "Prototype keeps data in one browser.", "Server database, secure login, server-side permissions, backups, email and calendar integration, telephony."],
];

export function Process() {
  const flow = useWorkflow();
  return (
    <>
      <Panel title="Actual operating workflow">
        <QueryState q={flow} empty="No workflow data." rows={3}>
          {(steps) => (
            <ol className="list-none p-0 m-0 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
              {steps.map((s, i) => (
                <li key={s.title} className="border border-brand-100 rounded-[10px] p-3 flex flex-col gap-[5px] items-start">
                  <i className="not-italic bg-brand text-white w-6 h-6 rounded-full flex items-center justify-center text-xs" aria-hidden>
                    {i + 1}
                  </i>
                  <b>{s.title}</b>
                  <span className="text-[12.5px] text-muted">{s.description}</span>
                  <Badge t={s.count} />
                </li>
              ))}
            </ol>
          )}
        </QueryState>
      </Panel>
      <Panel title="Operational gaps and recommendations">
        <Table head={["Gap", "Risk", "Recommendation"]} rowCount={GAPS.length}>
          {GAPS.map((g) => (
            <tr key={g[0]}>
              <td className="td">
                <b>{g[0]}</b>
              </td>
              <td className="td">{g[1]}</td>
              <td className="td">{g[2]}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
