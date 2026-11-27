"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck } from "lucide-react";
import { z } from "zod";
import { authApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import { loginSchema } from "@/lib/validation";
import { useSignIn } from "@/lib/auth/use-session";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { AuthHeading, PasswordInput, RedirectIfSignedIn } from "@/components/auth/auth-bits";
import { useOnHide } from "../../use-on-hide";

export default function AdminLoginPage() {
  const signIn = useSignIn();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState, setValue, clearErrors } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { usernameOrEmail: "", password: "" },
  });

  // Don't leave credentials in a hidden, preserved copy of this page after sign-in.
  useOnHide(() => {
    setValue("usernameOrEmail", "");
    setValue("password", "");
    clearErrors();
    setError(null);
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      signIn(await authApi.adminLogin(values), "/dashboard");
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  return (
    <>
      <RedirectIfSignedIn />
      <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-green/25 bg-green-soft px-3 py-1 text-xs font-medium text-green">
        <ShieldCheck className="size-3.5" aria-hidden="true" />
        Administrators only
      </div>
      <AuthHeading title="Staff sign-in" description="Sign in with your administrator account to manage the catalogue." />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError message={error} />
        <Field label="Username or email" error={formState.errors.usernameOrEmail?.message}>
          <Input autoComplete="username" autoFocus {...register("usernameOrEmail")} />
        </Field>
        <Field label="Password" error={formState.errors.password?.message}>
          <PasswordInput autoComplete="current-password" {...register("password")} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Sign in as administrator
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Not staff?{" "}
        <Link href="/login" className="font-medium text-green underline-offset-4 hover:underline">
          Member sign-in
        </Link>
      </p>
    </>
  );
}
