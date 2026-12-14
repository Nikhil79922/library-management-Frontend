"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { motion } from "motion/react";
import { z } from "zod";
import { authApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import { emailSchema } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { AuthHeading } from "@/components/auth/auth-bits";

const schema = z.object({ email: emailSchema });

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      await authApi.forgotPassword(email);
      setSentTo(email);
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  if (sentTo) {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <span className="mb-6 flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent" aria-hidden="true">
          <MailCheck className="size-6" strokeWidth={1.75} />
        </span>
        <AuthHeading
          title="Check your inbox"
          description={
            <>
              If an account exists for <span className="font-medium text-ink">{sentTo}</span>, we&rsquo;ve sent a link to
              set a new password.
            </>
          }
        />
        <div className="flex flex-col gap-3">
          <Button variant="secondary" size="lg" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
          <Link
            href="/login"
            className="inline-flex items-center justify-center self-center text-sm font-medium text-accent underline-offset-4 hover:underline pointer-coarse:min-h-11"
          >
            Back to sign in
          </Link>
        </div>
      </motion.div>
    );
  }

  return (
    <>
      <AuthHeading
        title="Reset your password"
        description="Enter the email on your account and we'll send you a link to set a new password."
      />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError message={error} />
        <Field label="Email" error={formState.errors.email?.message}>
          <Input type="email" autoComplete="email" autoFocus {...register("email")} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
