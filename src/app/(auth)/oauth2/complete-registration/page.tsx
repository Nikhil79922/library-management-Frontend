"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence } from "motion/react";
import { z } from "zod";
import { authApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import { phoneRegistrationSchema } from "@/lib/validation";
import { findCountry } from "@/lib/countries";
import { applyFieldErrors } from "@/lib/hooks";
import { useSignIn } from "@/lib/auth/use-session";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { AuthHeading, CountrySelect, GoogleButton } from "@/components/auth/auth-bits";
import { PhoneVerifyStep, StepIndicator, StepMotion } from "@/components/auth/verification";
import { useOnHide } from "../../use-on-hide";

type Values = z.infer<typeof phoneRegistrationSchema>;

/** Google accounts without a verified phone are redirected here by the backend. */
export default function CompleteRegistrationPage() {
  const signIn = useSignIn();
  const [pending, setPending] = useState<{ email: string; phoneLabel: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const completed = useRef(false);
  const { register, handleSubmit, formState, setError: setFieldError } = useForm<Values>({
    resolver: zodResolver(phoneRegistrationSchema),
    defaultValues: { countryIso: "", phone: "" },
  });

  // Next.js keeps this page mounted (hidden) after the redirect to the dashboard.
  useOnHide(() => {
    if (!completed.current) return;
    completed.current = false;
    setPending(null);
    setError(null);
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    const country = findCountry(v.countryIso);
    if (!country) return setFieldError("countryIso", { message: "Choose a country" });
    try {
      const res = await authApi.registerGooglePhone({
        country: country.name,
        countryCode: country.dial,
        countrySortCode: country.iso,
        phone: v.phone,
      });
      setPending({ email: res.email, phoneLabel: `${country.dial} ${v.phone}` });
    } catch (err) {
      // The Google session (JSESSIONID) is missing/expired: 401, redirect to Google, or a network error.
      if (err instanceof ApiError && (err.status === 401 || err.status === 0 || /google/i.test(err.message))) {
        setSessionExpired(true);
        return;
      }
      if (!applyFieldErrors(err, setFieldError, ["phone"], { countryCode: "countryIso", country: "countryIso", countrySortCode: "countryIso" }))
        setError(errorMessage(err));
    }
  });

  if (sessionExpired) {
    return (
      <>
        <AuthHeading
          title="Sign in with Google again"
          description="Your Google session has expired. Continue with Google again, then add your phone number."
        />
        <GoogleButton />
      </>
    );
  }

  return (
    <>
      <AuthHeading
        title="One more step"
        description="Add a phone number to finish setting up the account linked to your Google sign-in."
      />
      <StepIndicator steps={["Phone number", "Verify phone"]} current={pending ? 1 : 0} />
      <AnimatePresence mode="wait" initial={false}>
        {!pending ? (
          <StepMotion stepKey="phone-form">
            <form onSubmit={onSubmit} noValidate className="space-y-5">
              <FormError message={error} />
              <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-3">
                <Field label="Country" error={formState.errors.countryIso?.message}>
                  <CountrySelect autoComplete="country" {...register("countryIso")} />
                </Field>
                <Field label="Phone number" error={formState.errors.phone?.message}>
                  <Input inputMode="numeric" autoComplete="tel-national" autoFocus placeholder="9876543210" {...register("phone")} />
                </Field>
              </div>
              <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
                Send verification code
              </Button>
            </form>
          </StepMotion>
        ) : (
          <StepMotion stepKey="verify">
            <PhoneVerifyStep
              email={pending.email}
              phoneLabel={pending.phoneLabel}
              autoSend={false}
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
