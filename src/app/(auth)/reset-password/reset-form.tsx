"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck } from "lucide-react";
import { motion } from "motion/react";
import { z } from "zod";
import { authApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import { passwordSchema } from "@/lib/validation";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { AuthHeading, PasswordInput } from "@/components/auth/auth-bits";
import { useOnHide } from "../use-on-hide";

/**
 * The backend revokes every refresh token as part of a reset and rolls the whole
 * reset back (409) when the account has none, i.e. it isn't signed in anywhere.
 */
function resetErrorMessage(err: unknown) {
  if (err instanceof ApiError && err.status === 409 && /refresh token/i.test(err.message)) {
    return "Your password couldn't be changed because this account isn't signed in on any device, which the library service currently requires. Sign in once with an email or phone code, then open this link again. If you can't sign in, ask a library administrator for help.";
  }
  return errorMessage(err);
}

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

export function ResetPasswordForm() {
  const params = useSearchParams();
  const [token] = useState(() => params.get("token") ?? "");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkProblem, setLinkProblem] = useState(false);
  const { register, handleSubmit, formState, setValue, clearErrors } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirm: "" },
  });

  // Never leave a typed password in a hidden, preserved copy of this page.
  useOnHide(() => {
    setValue("password", "");
    setValue("confirm", "");
    clearErrors();
  });

  // Remove the one-time token from the address bar and browser history.
  useEffect(() => {
    if (params.get("token")) window.history.replaceState(null, "", "/reset-password");
  }, [params]);

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null);
    setLinkProblem(false);
    try {
      await authApi.resetPassword(token, password);
      setValue("password", "");
      setValue("confirm", "");
      setDone(true);
    } catch (err) {
      setError(resetErrorMessage(err));
      // 400s here mean the token is invalid, expired or already used.
      setLinkProblem(err instanceof ApiError && err.status === 400);
    }
  });

  if (done) {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <span className="mb-6 flex size-12 items-center justify-center rounded-full bg-ok-soft text-ok" aria-hidden="true">
          <CircleCheck className="size-6" strokeWidth={1.75} />
        </span>
        <AuthHeading
          title="Password changed"
          description="Your new password is set, and you've been signed out of all devices. Your email is now confirmed too."
        />
        <ButtonLink href="/login" size="lg" className="w-full">
          Sign in
        </ButtonLink>
      </motion.div>
    );
  }

  if (!token) {
    return (
      <>
        <AuthHeading
          title="This link isn't complete"
          description="Open the reset link from your email again, or request a new one."
        />
        <ButtonLink href="/forgot-password" size="lg" className="w-full">
          Request a new link
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Set a new password" description="Choose a new password for your account, 8–72 characters long." />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError message={error} />
        {linkProblem && (
          <p className="-mt-2 text-sm text-muted">
            Links expire after a while.{" "}
            <Link href="/forgot-password" className="font-medium text-accent underline underline-offset-4">
              Request a new link
            </Link>
          </p>
        )}
        <Field label="New password" error={formState.errors.password?.message}>
          <PasswordInput autoComplete="new-password" autoFocus {...register("password")} />
        </Field>
        <Field label="Confirm new password" error={formState.errors.confirm?.message}>
          <PasswordInput autoComplete="new-password" {...register("confirm")} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Change password
        </Button>
      </form>
    </>
  );
}
