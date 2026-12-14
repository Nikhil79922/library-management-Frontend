"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AutoHeight } from "@/components/motion/auto-height";
import { AnimatePresence } from "motion/react";
import { z } from "zod";
import { authApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import { registerSchema } from "@/lib/validation";
import { findCountry } from "@/lib/countries";
import { applyFieldErrors } from "@/lib/hooks";
import { useSignIn } from "@/lib/auth/use-session";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import {
  AuthHeading,
  CountrySelect,
  Divider,
  GoogleButton,
  PasswordInput,
  RedirectIfSignedIn,
} from "@/components/auth/auth-bits";
import { EmailVerifyStep, PhoneVerifyStep, StepIndicator, StepMotion } from "@/components/auth/verification";
import { setCardName } from "@/components/auth/card-name";
import { useOnHide } from "../use-on-hide";
import { useClientSearchParam } from "@/lib/use-search-param";

type Values = z.infer<typeof registerSchema>;
const STEPS = ["Your details", "Verify email", "Verify phone"];

export function RegisterFlow() {
  const signIn = useSignIn();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState("");
  const [phoneLabel, setPhoneLabel] = useState("");
  const completed = useRef(false);
  // A plan picked on the landing page (/register?plan=CODE) is waiting on the membership page afterwards.
  const plan = useClientSearchParam("plan")?.trim();
  const afterJoining = plan ? `/membership?plan=${encodeURIComponent(plan)}` : "/dashboard";

  // Next.js keeps this page mounted (hidden) after the redirect to the dashboard.
  // Once registration has finished, start over next time instead of showing a
  // stale, still-loading final step.
  useOnHide(() => {
    if (!completed.current) return;
    completed.current = false;
    setStep(0);
    setEmail("");
    setPhoneLabel("");
    setCardName("");
  });

  return (
    <>
      <RedirectIfSignedIn to={afterJoining} />
      {step === 0 && (
        <AuthHeading
          title="Create your account"
          description="Join Folio to borrow from the whole catalogue. You'll choose a plan once your account is ready."
        />
      )}
      <StepIndicator steps={STEPS} current={step} />
      <AutoHeight>
        <AnimatePresence mode="wait" initial={false}>
          {step === 0 && (
            <StepMotion stepKey="details">
              <DetailsStep
                signInHref={plan ? `/login?next=${encodeURIComponent(afterJoining)}` : "/login"}
                onDone={(e, phone) => {
                  setEmail(e);
                  setPhoneLabel(phone);
                  setStep(1);
                }}
              />
            </StepMotion>
          )}
          {step === 1 && (
            <StepMotion stepKey="email">
              <EmailVerifyStep email={email} onVerified={() => setStep(2)} onAlreadyVerified={() => setStep(2)} />
            </StepMotion>
          )}
          {step === 2 && (
            <StepMotion stepKey="phone">
              <PhoneVerifyStep
                email={email}
                phoneLabel={phoneLabel}
                autoSend
                onVerified={(auth) => {
                  completed.current = true;
                  signIn(auth, afterJoining);
                }}
              />
            </StepMotion>
          )}
        </AnimatePresence>
      </AutoHeight>
    </>
  );
}

function DetailsStep({ onDone, signInHref }: { onDone: (email: string, phoneLabel: string) => void; signInHref: string }) {
  const [error, setError] = useState<string | null>(null);
  const [existingEmail, setExistingEmail] = useState<string | null>(null);
  const { register, handleSubmit, formState, setError: setFieldError, setValue, control } = useForm<Values>({
    resolver: zodResolver(registerSchema),
    // Most members join from India; anyone else picks their country.
    defaultValues: { fullName: "", username: "", email: "", password: "", countryIso: "IN", phone: "" },
  });
  const errors = formState.errors;

  // The library card beside the form (its edge above it on phones) shows the name as it's typed.
  const fullName = useWatch({ control, name: "fullName" });
  useEffect(() => setCardName(fullName ?? ""), [fullName]);

  // Never leave a typed password in a hidden, preserved copy of this page.
  useOnHide(() => setValue("password", ""));

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    setExistingEmail(null);
    const country = findCountry(v.countryIso);
    if (!country) return setFieldError("countryIso", { message: "Choose a country" });
    try {
      const res = await authApi.signup({
        fullName: v.fullName,
        username: v.username,
        email: v.email,
        password: v.password,
        phone: v.phone,
        countryCode: country.dial,
        country: country.name,
        countrySortCode: country.iso,
      });
      onDone(res.email, `${country.dial} ${v.phone}`);
    } catch (err) {
      const msg = errorMessage(err);
      // Duplicate checks surface as plain 400 messages.
      if (/username already exists/i.test(msg)) setFieldError("username", { message: "That username is taken" });
      else if (/email already exists/i.test(msg)) {
        setFieldError("email", { message: "An account already uses this email. Sign in or verify it instead." });
        setExistingEmail(v.email);
      }
      else if (
        !applyFieldErrors(err, setFieldError, ["fullName", "username", "email", "password", "phone"], {
          countryCode: "countryIso",
          country: "countryIso",
        })
      )
        setError(msg);
    }
  });

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError message={error} />
        <Field label="Full name" error={errors.fullName?.message} hint="As you'd like it on your library card.">
          <Input autoComplete="name" autoFocus {...register("fullName")} />
        </Field>
        <Field label="Username" error={errors.username?.message} hint="3–20 letters, numbers or underscores.">
          <Input autoComplete="username" autoCapitalize="none" spellCheck={false} {...register("username")} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register("email")} />
        </Field>
        <Field label="Password" error={errors.password?.message} hint="8–72 characters.">
          <PasswordInput autoComplete="new-password" {...register("password")} />
        </Field>
        <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-3">
          <Field label="Country" error={errors.countryIso?.message}>
            <CountrySelect autoComplete="country" {...register("countryIso")} />
          </Field>
          <Field label="Phone number" error={errors.phone?.message}>
            <Input inputMode="numeric" autoComplete="tel-national" placeholder="9876543210" {...register("phone")} />
          </Field>
        </div>
        {existingEmail && (
          <p className="text-sm text-muted">
            Started signing up earlier?{" "}
            <Link
              href={`/verify?email=${encodeURIComponent(existingEmail)}`}
              className="font-medium text-accent underline underline-offset-4"
            >
              Finish verifying this email
            </Link>
          </p>
        )}
        <p className="text-xs leading-relaxed text-muted">
          We&rsquo;ll send codes to your email and phone to confirm they&rsquo;re yours.
        </p>
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Create account
        </Button>
      </form>

      <Divider label="or" />
      <GoogleButton label="Sign up with Google" />

      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={signInHref} className="font-medium text-accent underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
