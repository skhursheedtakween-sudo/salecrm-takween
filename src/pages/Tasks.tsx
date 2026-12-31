import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMe } from "@/auth/AuthContext";
import { useRoles } from "@/api/endpoints";
import { useCreateTask, useLookups, useStaff, useTasks, useUpdateTask } from "@/api/endpoints2";
import type { Role } from "@/api/contract";
import type { StaffMember, Task } from "@/api/contract2";
import { Badge, Fld, FormError, Modal, Pager, Panel, QueryState, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { ExportButton } from "@/components/ui/Export";
import { useOpenLead } from "@/lib/useOpenLead";
import { addDays } from "@/lib/dates";

const PER = 25;

export function Tasks() {
  const { can } = useMe();
  const all = can("tasks:manage");
  const [who, setWho] = useState("");
  const [st, setSt] = useState("Open");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const staff = useStaff();
  const tasks = useTasks({ assignee: all ? who : undefined, status: st, page, pageSize: PER });
  const pages = tasks.data ? Math.max(1, Math.ceil(tasks.data.total / PER)) : 1;

  return (
    <>
      <Panel
        title={(tasks.data?.total ?? "…") + " task(s)"}
        extra={
          <>
            {all && (
              <Sel
                aria-label="Assigned to"
                value={who}
                onChange={(e) => {
                  setWho(e.target.value);
                  setPage(1);
                }}
                all="Everyone"
                list={(staff.data || []).map((u) => [u.id, u.name])}
              />
            )}
            <Sel
              aria-label="Status"
              value={st}
              onChange={(e) => {
                setSt(e.target.value);
                setPage(1);
              }}
              all="All statuses"
              list={["Open", "Done", "Overdue"]}
            />
            <ExportButton kind="tasks" />
            <button className="btn" onClick={() => setAdding(true)}>
              + Assign task
            </button>
          </>
        }
      >
        <QueryState q={tasks} empty="No tasks match this filter." isEmpty={(d) => d.items.length === 0} rows={6}>
          {(d) => (
            <>
              <TaskTable list={d.items} staff={staff.data || []} canReassign={all} />
              <Pager page={page} pages={pages} onPage={setPage} />
            </>
          )}
        </QueryState>
      </Panel>
      {adding && <AssignTask onClose={() => setAdding(false)} />}
    </>
  );
}

function TaskTable({ list, staff, canReassign }: { list: Task[]; staff: StaffMember[]; canReassign: boolean }) {
  const upd = useUpdateTask();
  const toast = useToast();
  const { open } = useOpenLead();
  const change = (id: string, patch: { status?: "Open" | "Done"; due?: string; to?: string }, msg: string) =>
    upd.mutate({ id, ...patch }, { onSuccess: () => toast(msg), onError: (e) => toast("Not saved: " + e.message) });
  return (
    <Table head={["Task", "Assigned to", "Assigned by", "Due", "Priority", "Status", ""]} rowCount={list.length}>
      {list.map((t) => (
        <tr key={t.id}>
          <td className="td">
            {t.leadId ? (
              <button className="link" onClick={() => open(t.leadId!)}>
                {t.title}
              </button>
            ) : (
              t.title
            )}
          </td>
          <td className="td">
            {canReassign ? (
              <Sel aria-label={"Assigned to for " + t.title} value={t.to} disabled={upd.isPending} onChange={(e) => change(t.id, { to: e.target.value }, "Task reassigned")} list={staff.map((u) => [u.id, u.name])} />
            ) : (
              t.toName
            )}
          </td>
          <td className="td">{t.byName}</td>
          <td className="td">
            <input type="date" aria-label={"Due date for " + t.title} value={t.due} disabled={upd.isPending} onChange={(e) => e.target.value && change(t.id, { due: e.target.value }, "Due date updated")} />
          </td>
          <td className="td">
            <Badge t={t.priority} />
          </td>
          <td className="td">
            <Badge t={t.overdue ? "Overdue" : t.status} />
          </td>
          <td className="td">
            <button className="btn btn-alt" disabled={upd.isPending} onClick={() => change(t.id, { status: t.status === "Done" ? "Open" : "Done" }, "Task updated")}>
              {t.status === "Done" ? "Reopen" : "Mark done"}
            </button>
          </td>
        </tr>
      ))}
    </Table>
  );
}

const schema = z.object({
  title: z.string().trim().min(1, "Write a task title"),
  due: z.string().min(1, "Choose a due date"),
  priority: z.enum(["High", "Medium", "Low"]),
  assigneeIds: z.array(z.string()).min(1, "Choose at least one person"),
});
type Form = z.infer<typeof schema>;
const CHIP_WORK = ["leadgen", "research", "email", "calling", "social", "closer"];

function AssignTask({ onClose }: { onClose: () => void }) {
  const staff = useStaff();
  const roles = useRoles();
  const lookups = useLookups();
  const create = useCreateTask();
  const toast = useToast();
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { title: "", due: addDays(1), priority: "Medium", assigneeIds: [] },
  });
  const chosen = watch("assigneeIds");
  const chipRoles = (roles.data || []).filter((r) => CHIP_WORK.includes(r.base || r.id));
  const membersOf = (r: Role) => (staff.data || []).filter((u) => u.roles.some((x) => x === r.id || (r.builtIn && (roles.data || []).find((c) => c.id === x)?.base === r.id))).map((u) => u.id);

  const submit = handleSubmit((v) =>
    create.mutate(v, {
      onSuccess: (r) => {
        toast("Task assigned to " + r.created + " person(s)");
        onClose();
      },
    }),
  );
  return (
    <Modal title="Assign a task" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <div className="flex flex-wrap gap-2.5 items-end">
          <Fld l="Task" wide error={errors.title?.message}>
            <input placeholder="e.g. Call all interested leads from Dubai" aria-invalid={!!errors.title} {...register("title")} />
          </Fld>
          <Fld l="Due date" error={errors.due?.message}>
            <input type="date" {...register("due")} />
          </Fld>
          <Fld l="Priority">
            <Sel list={lookups.data?.priorities || ["High", "Medium", "Low"]} {...register("priority")} />
          </Fld>
        </div>
        <div className="flex justify-between items-center flex-wrap gap-2">
          <b>Assign to ({chosen.length})</b>
          <div className="flex gap-2 flex-wrap">
            {chipRoles.map((r) => (
              <button key={r.id} type="button" className="chip" onClick={() => setValue("assigneeIds", [...new Set([...chosen, ...membersOf(r)])], { shouldValidate: true })}>
                All {r.name}
              </button>
            ))}
            <button type="button" className="chip" onClick={() => setValue("assigneeIds", [])}>
              Clear
            </button>
          </div>
        </div>
        <QueryState q={staff} empty="No active people." rows={3}>
          {(list) => (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-1.5">
              {list.map((u) => (
                <label key={u.id} className="flex gap-[7px] items-center text-[13px]">
                  <input type="checkbox" value={u.id} {...register("assigneeIds")} />
                  {u.name}
                </label>
              ))}
            </div>
          )}
        </QueryState>
        {errors.assigneeIds && (
          <span className="text-[11.5px] text-red-700" role="alert">
            {errors.assigneeIds.message}
          </span>
        )}
        <FormError error={create.error} />
        <button className="btn self-start" type="submit" disabled={create.isPending}>
          {create.isPending ? "Assigning…" : "Assign task"}
        </button>
      </form>
    </Modal>
  );
}
