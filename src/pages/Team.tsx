import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMe } from "@/auth/AuthContext";
import { useDeleteRole, useRoleMembers, useRoles, useSaveRole, useSaveUser, useTransferWork, useUsers } from "@/api/endpoints";
import { ApiError } from "@/api/client";
import type { BuiltInRole, PageKey, Role, UserWithStats } from "@/api/contract";
import { Badge, Empty, ErrorState, Fld, FormError, Loading, Modal, Panel, QueryState, Sel, Table } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { PAGES } from "@/lib/pages";

/** Types of work a custom role can be based on (same list as the design). */
const WORK: BuiltInRole[] = ["leadgen", "research", "email", "calling", "social", "closer", "finance", "delivery"];

/** Copies server field errors into the form so they show under the right input. */
function applyFieldErrors(e: unknown, setError: (name: never, err: { message: string }) => void) {
  if (e instanceof ApiError && e.fieldErrors)
    Object.entries(e.fieldErrors).forEach(([k, m]) => m && setError(k as never, { message: m }));
}

export function Team() {
  const { can } = useMe();
  const users = useUsers();
  const roles = useRoles();
  const [form, setForm] = useState<UserWithStats | "new" | null>(null);
  const activeCount = users.data?.filter((u) => u.active).length;

  return (
    <>
      {can("roles:manage") && <CustomRoles />}
      <Panel
        title={activeCount === undefined ? "Employees" : activeCount + " active employees"}
        extra={
          can("users:manage") && (
            <button className="btn" onClick={() => setForm("new")}>
              + Add employee
            </button>
          )
        }
      >
        <QueryState q={users} empty="No employees yet." rows={6}>
          {(list) => <EmployeeTable list={list} roles={roles.data || []} onEdit={setForm} />}
        </QueryState>
      </Panel>
      {can("work:transfer") && <TransferWork />}
      {form && <EmployeeForm user={form === "new" ? null : form} roles={roles.data || []} onClose={() => setForm(null)} />}
    </>
  );
}

function EmployeeTable({ list, roles, onEdit }: { list: UserWithStats[]; roles: Role[]; onEdit: (u: UserWithStats) => void }) {
  const { me, can } = useMe();
  const save = useSaveUser();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const name = (id: string) => roles.find((r) => r.id === id)?.name || id;
  const toggle = (u: UserWithStats) => {
    setBusy(u.id);
    save.mutate(
      { id: u.id, active: !u.active },
      {
        onSuccess: () => toast(u.active ? u.name + " deactivated. Transfer their open work below." : u.name + " activated"),
        onError: (e) => toast(e.message),
        onSettled: () => setBusy(""),
      },
    );
  };
  return (
    <Table head={["Employee", "Roles (one person can hold several)", "Leads", "Open tasks", "Overdue", "Status", ""]} rowCount={list.length}>
      {list.map((u) => (
        <tr key={u.id}>
          <td className="td">
            <b>{u.name}</b>
            <div className="small">{u.email}</div>
          </td>
          <td className="td">
            {u.roles.map((r) => (
              <Badge key={r} t={name(r)} />
            ))}
          </td>
          <td className="td">{u.leadsAssigned}</td>
          <td className="td">{u.openTasks}</td>
          <td className="td">{u.overdue}</td>
          <td className="td">
            <Badge t={u.active ? "Active" : "Inactive"} />
          </td>
          <td className="td whitespace-nowrap">
            {can("users:manage") && (
              <div className="flex gap-1.5">
                <button className="btn btn-alt" onClick={() => onEdit(u)}>
                  Edit roles
                </button>
                {u.id !== me.id && (
                  <button className="btn btn-alt" disabled={busy === u.id} onClick={() => toggle(u)}>
                    {busy === u.id ? "Saving…" : u.active ? "Deactivate" : "Activate"}
                  </button>
                )}
              </div>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}

const employeeSchema = z.object({
  name: z.string().trim().min(1, "Enter the full name"),
  email: z.string().trim().email("Enter a valid email"),
  roles: z.array(z.string()).min(1, "Choose at least one role"),
});
type EmployeeForm = z.infer<typeof employeeSchema>;

function EmployeeForm({ user, roles, onClose }: { user: UserWithStats | null; roles: Role[]; onClose: () => void }) {
  const save = useSaveUser();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EmployeeForm>({ resolver: zodResolver(employeeSchema), defaultValues: { name: user?.name || "", email: user?.email || "", roles: user?.roles || [] } });
  const submit = handleSubmit((v) =>
    save.mutate(
      { id: user?.id, ...v },
      {
        onSuccess: () => {
          toast("Employee saved");
          onClose();
        },
        onError: (e) => applyFieldErrors(e, setError),
      },
    ),
  );
  return (
    <Modal title={user ? "Edit employee" : "Add employee"} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <div className="flex flex-wrap gap-2.5 items-end">
          <Fld l="Full name" error={errors.name?.message}>
            <input aria-invalid={!!errors.name} {...register("name")} />
          </Fld>
          <Fld l="Work email (used to sign in)" error={errors.email?.message}>
            <input type="email" aria-invalid={!!errors.email} {...register("email")} />
          </Fld>
        </div>
        <fieldset className="border-0 p-0 m-0 flex flex-col gap-1.5">
          <legend className="font-bold mb-1.5">Roles</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-1.5">
            {roles.map((r) => (
              <label key={r.id} className="flex gap-[7px] items-center text-[13px]">
                <input type="checkbox" value={r.id} {...register("roles")} />
                {r.name}
              </label>
            ))}
          </div>
          {errors.roles && (
            <span className="text-[11.5px] text-red-700" role="alert">
              {errors.roles.message}
            </span>
          )}
        </fieldset>
        <FormError error={save.error} />
        <button className="btn self-start" type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
      </form>
    </Modal>
  );
}

/* ---------- Custom roles & teams (admin) ---------- */
function CustomRoles() {
  const roles = useRoles();
  const users = useUsers();
  const del = useDeleteRole();
  const toast = useToast();
  const [edit, setEdit] = useState<Role | "new" | null>(null);
  const [ask, setAsk] = useState("");
  const custom = roles.data?.filter((r) => !r.builtIn) || [];
  const builtName = (k: string | null) => roles.data?.find((r) => r.id === k)?.name || k || "";
  const members = (id: string) => users.data?.filter((u) => u.roles.includes(id)).map((u) => u.name) || [];

  return (
    <Panel
      title={"Custom roles & teams (" + custom.length + ")"}
      extra={
        <button className="btn" onClick={() => setEdit("new")} disabled={!roles.data}>
          + Create role / team
        </button>
      }
    >
      <QueryState q={roles} empty="" isEmpty={() => false}>
        {() =>
          custom.length ? (
            <Table head={["Role / team", "Type of work", "Members", "Actions"]} rowCount={custom.length}>
              {custom.map((c) => (
                <tr key={c.id}>
                  <td className="td">
                    <b>{c.name}</b>
                  </td>
                  <td className="td">{builtName(c.base)}</td>
                  <td className="td">{members(c.id).join(", ") || <span className="small">No members</span>}</td>
                  <td className="td">
                    <div className="flex gap-1.5">
                      <button className="btn btn-alt" onClick={() => setEdit(c)}>
                        Edit
                      </button>
                      {ask === c.id ? (
                        <>
                          <button
                            className="btn btn-red"
                            disabled={del.isPending}
                            onClick={() =>
                              del.mutate(c.id, {
                                onSuccess: () => toast("Role deleted"),
                                onError: (e) => toast(e.message),
                                onSettled: () => setAsk(""),
                              })
                            }
                          >
                            Yes, delete
                          </button>
                          <button className="btn btn-alt" onClick={() => setAsk("")}>
                            Keep
                          </button>
                        </>
                      ) : (
                        <button className="btn btn-alt btn-danger" onClick={() => setAsk(c.id)}>
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty t="No custom roles yet. Create one, for example “UK Cold Calling Team”." />
          )
        }
      </QueryState>
      {edit && <RoleForm role={edit === "new" ? null : edit} roles={roles.data || []} onClose={() => setEdit(null)} />}
    </Panel>
  );
}

const roleSchema = z.object({
  name: z.string().trim().min(1, "Enter a role or team name"),
  base: z.enum(["leadgen", "research", "email", "calling", "social", "closer", "finance", "delivery"]),
  pages: z.array(z.string()),
  memberIds: z.array(z.string()),
});
type RoleForm = z.infer<typeof roleSchema>;

function RoleForm({ role, roles, onClose }: { role: Role | null; roles: Role[]; onClose: () => void }) {
  const users = useUsers();
  const membersQ = useRoleMembers(role?.id || null);
  const save = useSaveRole();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm<RoleForm>({
    resolver: zodResolver(roleSchema),
    defaultValues: { name: role?.name || "", base: (role?.base as RoleForm["base"]) || "calling", pages: role?.pages || [], memberIds: [] },
  });
  useEffect(() => {
    if (membersQ.data) reset((v) => ({ ...v, memberIds: membersQ.data }));
  }, [membersQ.data, reset]);
  const base = watch("base");
  const memberIds = watch("memberIds");
  const baseScreens = roles.find((r) => r.id === base)?.screens || [];
  const extra = PAGES.filter((p) => !baseScreens.includes(p.key) && !["team", "settings"].includes(p.key));

  const submit = handleSubmit((v) =>
    save.mutate(
      { id: role?.id, ...v, pages: v.pages as PageKey[] },
      {
        onSuccess: () => {
          toast(role ? "Role updated" : "Role and team created");
          onClose();
        },
        onError: (e) => applyFieldErrors(e, setError),
      },
    ),
  );

  if (role && membersQ.isPending)
    return (
      <Modal title="Edit role / team" onClose={onClose}>
        <Loading rows={4} />
      </Modal>
    );

  return (
    <Modal title={role ? "Edit role / team" : "Create role / team"} onClose={onClose}>
      {role && membersQ.isError ? (
        <ErrorState error={membersQ.error} onRetry={() => membersQ.refetch()} />
      ) : (
        <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
          <div className="flex flex-wrap gap-2.5 items-end">
            <Fld l="Role / team name" error={errors.name?.message}>
              <input placeholder="e.g. UK Cold Calling Team" aria-invalid={!!errors.name} {...register("name")} />
            </Fld>
            <Fld l="Type of work" error={errors.base?.message}>
              <Sel list={WORK.map((k) => [k, roles.find((r) => r.id === k)?.name || k])} {...register("base")} />
            </Fld>
          </div>
          <div className="small">
            This type of work gives these screens: {PAGES.filter((p) => baseScreens.includes(p.key)).map((p) => p.label).join(", ")}.
          </div>
          <fieldset className="border-0 p-0 m-0">
            <legend className="font-bold mb-1.5">Extra screens</legend>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-1.5">
              {extra.map((p) => (
                <label key={p.key} className="flex gap-[7px] items-center text-[13px]">
                  <input type="checkbox" value={p.key} {...register("pages")} />
                  {p.label}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="border-0 p-0 m-0">
            <legend className="font-bold mb-1.5">Team members ({memberIds.length})</legend>
            {users.isPending ? (
              <Loading rows={2} />
            ) : users.isError ? (
              <ErrorState error={users.error} onRetry={() => users.refetch()} />
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-1.5">
                {users.data
                  .filter((u) => u.active)
                  .map((u) => (
                    <label key={u.id} className="flex gap-[7px] items-center text-[13px]">
                      <input type="checkbox" value={u.id} {...register("memberIds")} />
                      {u.name}
                    </label>
                  ))}
              </div>
            )}
          </fieldset>
          <FormError error={save.error} />
          <button className="btn self-start" type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </form>
      )}
    </Modal>
  );
}

/* ---------- Transfer work ---------- */
const transferSchema = z
  .object({ fromUserId: z.string().min(1, "Choose a person"), toUserId: z.string().min(1, "Choose a person") })
  .refine((v) => v.fromUserId !== v.toUserId, { path: ["toUserId"], message: "Choose two different people" });
type TransferForm = z.infer<typeof transferSchema>;

function TransferWork() {
  const users = useUsers();
  const transfer = useTransferWork();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<TransferForm>({ resolver: zodResolver(transferSchema), defaultValues: { fromUserId: "", toUserId: "" } });
  const submit = handleSubmit((v) =>
    transfer.mutate(v, {
      onSuccess: (r) => {
        toast(`Work transferred: ${r.leadsMoved} lead(s), ${r.tasksMoved} task(s), ${r.requestsMoved} request(s)`);
        reset();
      },
      onError: (e) => applyFieldErrors(e, setError),
    }),
  );
  return (
    <Panel title="Transfer work between employees">
      <p className="small m-0">For leave, role changes or leavers. Moves open leads, open tasks and lead requests. History keeps the original author.</p>
      {users.isPending ? (
        <Loading rows={1} />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => users.refetch()} />
      ) : (
        <form className="flex flex-wrap gap-2 items-start" onSubmit={submit} noValidate>
          <Fld l="From" error={errors.fromUserId?.message}>
            <Sel all="From…" list={users.data.map((u) => [u.id, u.name])} aria-invalid={!!errors.fromUserId} {...register("fromUserId")} />
          </Fld>
          <Fld l="To" error={errors.toUserId?.message}>
            <Sel all="To…" list={users.data.filter((u) => u.active).map((u) => [u.id, u.name])} aria-invalid={!!errors.toUserId} {...register("toUserId")} />
          </Fld>
          <button className="btn sm:mt-[18px]" type="submit" disabled={transfer.isPending}>
            {transfer.isPending ? "Transferring…" : "Transfer work"}
          </button>
          {transfer.error && !(transfer.error instanceof ApiError && transfer.error.fieldErrors) && (
            <div className="basis-full">
              <FormError error={transfer.error} />
            </div>
          )}
        </form>
      )}
    </Panel>
  );
}
