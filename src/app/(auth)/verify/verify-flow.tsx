"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { emailSchema } from "@/lib/validation";
import { useSignIn } from "@/lib/auth/use-session";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { AuthHeading, RedirectIfSignedIn } from "@/components/auth/auth-bits";
import { EmailVerifyStep, PhoneVerifyStep, StepIndicator, StepMotion } from "@/components/auth/verification";
import { useOnHide } from "../use-on-hide";

const STEPS = ["Your email", "Verify email", "Verify phone"];

/** Resume an unfinished registration (login returns 403 until both are verified). */
export function VerifyFlow() {
  const params = useSearchParams();
  const signIn = useSignIn();
  const initialEmail = params.get("email") ?? "";
  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState<string>();
  const [step, setStep] = useState(0);
  const completed = useRef(false);

  // Next.js keeps this page mounted (hidden) after the redirect to the dashboard.
  // Once verification has finished, start over next time instead of showing a
  // stale, still-loading final step.
  useOnHide(() => {
    if (!completed.current) return;
    completed.current = false;
    setStep(0);
    setEmail(initialEmail);
    setEmailError(undefined);
  });

  return (
    <>
      <RedirectIfSignedIn />
      <AuthHeading
        title="Finish verification"
        description="Confirm your email and phone number to start using your account."
      />
      <StepIndicator steps={STEPS} current={step} />
      <AnimatePresence mode="wait" initial={false}>
        {step === 0 && (
          <StepMotion stepKey="email-input">
            <form
              noValidate
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                const r = emailSchema.safeParse(email);
                if (!r.success) return setEmailError(r.error.issues[0]?.message);
                setEmail(r.data);
                setEmailError(undefined);
                setStep(1);
              }}
            >
              <Field label="Email you registered with" error={emailError}>
                <Input type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Button type="submit" size="lg" className="w-full">
                Continue
              </Button>
              <p className="text-center text-sm text-muted">
                Already verified?{" "}
                <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">
                  Sign in
                </Link>
              </p>
            </form>
          </StepMotion>
        )}
        {step === 1 && (
          <StepMotion stepKey="email">
            <EmailVerifyStep email={email} justSent={false} onVerified={() => setStep(2)} onAlreadyVerified={() => setStep(2)} />
            <button
              type="button"
              onClick={() => setStep(2)}
              className="mt-4 inline-flex items-center text-sm text-muted underline-offset-4 hover:text-ink hover:underline pointer-coarse:min-h-11"
            >
              My email is already verified
            </button>
          </StepMotion>
        )}
        {step === 2 && (
          <StepMotion stepKey="phone">
            <PhoneVerifyStep
              email={email}
              autoSend
              onVerified={(auth) => {
                completed.current = true;
                signIn(auth, "/dashboard");
              }}
            />
          </StepMotion>
        )}
      </AnimatePresence>
    </>
  );
}
