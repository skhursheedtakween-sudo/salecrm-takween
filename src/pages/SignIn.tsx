import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { Fld, FormError } from "@/components/ui";
import { USE_MOCKS } from "@/lib/env";

const schema = z.object({
  email: z.string().trim().min(1, "Enter your email").email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type Form = z.infer<typeof schema>;

const MOCKS = USE_MOCKS;
/** Mock accounts only (same quick previews as the design). Hidden when real APIs are on. */
const PREVIEW: [string, string][] = [
  ["muhammad.ahmed", "Admin"],
  ["ayesha.khan", "Sales Manager"],
  ["kandeel", "Lead Generation"],
  ["mariam.sheikh", "Research"],
  ["bilal", "Email Outreach"],
  ["hassan.raza", "Cold Calling"],
  ["saad.farooq", "Sales Executive"],
  ["rabia.hassan", "Finance"],
  ["kashif.nadeem", "Delivery"],
];

export function SignIn() {
  const { signIn } = useAuth();
  const [err, setErr] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  const submit = handleSubmit(async (v) => {
    setErr(null);
    try {
      await signIn(v);
    } catch (e) {
      setErr(e); // email stays filled in
    }
  });

  return (
    <div className="flex min-h-screen max-[900px]:flex-col">
      <div className="flex-1 bg-[linear-gradient(160deg,#111c33,#4f46e5)] text-white p-[52px] flex flex-col justify-center gap-4 max-[900px]:p-[26px]">
        <b>Sales Workspace &amp; CRM</b>
        <h2 className="text-[30px] text-white leading-tight">One place for the whole sales operation.</h2>
        <ul className="pl-[18px] m-0 leading-[1.9] list-disc">
          <li>Lead requests, research and distribution without passing Excel sheets</li>
          <li>Calls, emails, DMs and follow-ups on one record</li>
          <li>Proposals, payments, onboarding and handover</li>
          <li>Excel import and export</li>
        </ul>
      </div>
      <div className="w-[470px] max-[900px]:w-full flex items-center justify-center p-7 bg-white">
        <form className="w-full flex flex-col gap-3" onSubmit={submit} noValidate>
          <h1>Sign in</h1>
          <p className="small m-0">Use your work email and password.</p>
          <Fld l="Email" error={errors.email?.message}>
            <input type="email" autoComplete="username" className="w-full p-2.5" aria-invalid={!!errors.email} {...register("email")} />
          </Fld>
          <Fld l="Password" error={errors.password?.message}>
            <input type="password" autoComplete="current-password" className="w-full p-2.5" aria-invalid={!!errors.password} {...register("password")} />
          </Fld>
          <FormError error={err} />
          <button className="btn btn-big" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>
          {MOCKS && (
            <>
              <div className="small">Mock data — preview a role (password demo1234):</div>
              <div className="flex gap-2 flex-wrap">
                {PREVIEW.map(([u, l]) => (
                  <button
                    key={u}
                    type="button"
                    className="chip"
                    onClick={() => {
                      setValue("email", u + "@takween.example");
                      setValue("password", "demo1234");
                      submit();
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
