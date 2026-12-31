import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMe } from "@/auth/AuthContext";
import { useAddLead, useLookups } from "@/api/endpoints2";
import { ApiError } from "@/api/client";
import { Fld, FormError, Modal, Sel } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { LeadTable } from "./LeadTable";

export function Leads() {
  const { can } = useMe();
  const [add, setAdd] = useState(false);
  return (
    <>
      <LeadTable
        view="all"
        selectable={can("leads:assign")}
        extra={
          can("leads:create") && (
            <button className="btn" onClick={() => setAdd(true)}>
              + Add lead
            </button>
          )
        }
      />
      {add && <AddLead onClose={() => setAdd(false)} />}
    </>
  );
}

const schema = z
  .object({
    name: z.string().trim().min(1, "Enter the business name"),
    contact: z.string(),
    phone: z.string(),
    email: z.string().trim().refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), "Enter a valid email"),
    website: z.string(),
    social: z.string(),
    city: z.string(),
    country: z.string(),
    industry: z.string(),
    source: z.string(),
  })
  .refine((v) => v.phone.trim() || v.email.trim() || v.social.trim(), { path: ["phone"], message: "Enter a phone, email or social handle" });
type Form = z.infer<typeof schema>;

const FIELDS: [keyof Form, string][] = [
  ["name", "Business name *"],
  ["contact", "Contact person"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["website", "Website"],
  ["social", "Social handle"],
  ["city", "City"],
  ["country", "Country"],
  ["industry", "Industry"],
];

/** Also used by the Outreach Desk ("+ Self-sourced lead") in Phase 3. */
export function AddLead({ onClose }: { onClose: () => void }) {
  const lookups = useLookups();
  const add = useAddLead();
  const toast = useToast();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", contact: "", phone: "", email: "", website: "", social: "", city: "", country: "", industry: "", source: "Instagram" },
  });
  const submit = handleSubmit((v) =>
    add.mutate(v, {
      onSuccess: () => {
        toast("Lead added");
        onClose();
      },
      onError: (e) => e instanceof ApiError && e.fieldErrors && Object.entries(e.fieldErrors).forEach(([k, m]) => m && setError(k as keyof Form, { message: m })),
    }),
  );
  return (
    <Modal title="Add a lead" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <div className="flex flex-wrap gap-2.5 items-start">
          {FIELDS.map(([k, l]) => (
            <Fld key={k} l={l} error={errors[k]?.message}>
              <input aria-invalid={!!errors[k]} {...register(k)} />
            </Fld>
          ))}
          <Fld l="Source">
            <Sel list={lookups.data?.leadSources || ["Manual"]} {...register("source")} />
          </Fld>
        </div>
        <FormError error={add.error} />
        <button className="btn self-start" type="submit" disabled={add.isPending}>
          {add.isPending ? "Saving…" : "Save lead"}
        </button>
      </form>
    </Modal>
  );
}
