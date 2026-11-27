"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { useClientSearchParam } from "@/lib/use-search-param";
import { zodResolver } from "@hookform/resolvers/zod";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, motion } from "motion/react";
import { z } from "zod";
import { authApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import { emailSchema, loginSchema, otpSchema } from "@/lib/validation";
import { useSignIn } from "@/lib/auth/use-session";
import { findCountry } from "@/lib/countries";
import { cn, maskEmail, safeNext } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { OtpInput } from "@/components/ui/otp-input";
import {
  AuthHeading,
  CountrySelect,
  Divider,
  GoogleButton,
  PasswordInput,
  RedirectIfSignedIn,
  useCooldown,
} from "@/components/auth/auth-bits";
import { useOnHide } from "../use-on-hide";

type Method = "password" | "email" | "phone";

/** Pages a signed-in visitor is bounced away from, so they can't be a post-sign-in destination. */
const AUTH_PAGES = ["/login", "/register", "/verify", "/admin/login", "/forgot-password", "/reset-password", "/oauth2"];

function destination(raw: string | null) {
  const next = safeNext(raw);
  const path = next.split(/[?#]/)[0];
  return AUTH_PAGES.some((p) => path === p || path.startsWith(`${p}/`)) ? "/dashboard" : next;
}

export function LoginForm() {
  // Read without suspending so the whole form is in the static HTML (LCP); `next` is only used after sign-in.
  const next = destination(useClientSearchParam("next"));
  const [method, setMethod] = useState<Method>("password");

  return (
    <>
      <RedirectIfSignedIn to={next} />
      <AuthHeading title="Sign in" description="Welcome back. Choose how you'd like to sign in." />

      <Tabs.Root value={method} onValueChange={(v) => setMethod(v as Method)}>
        <Tabs.List className="mb-7 grid grid-cols-3 rounded-lg bg-sunk p-1" aria-label="Sign-in method">
          {(
            [
              ["password", "Password"],
              ["email", "Email code"],
              ["phone", "Phone code"],
            ] as const
          ).map(([value, label]) => (
            <Tabs.Trigger
              key={value}
              value={value}
              className="relative h-9 rounded-md text-sm font-medium text-muted pointer-coarse:h-11 transition-colors data-[state=active]:text-ink"
            >
              {method === value && (
                <motion.span
                  layoutId="login-tab"
                  className="absolute inset-0 rounded-md bg-surface shadow-[0_1px_2px_rgba(0,0,0,.08)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">{label}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={method}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <Tabs.Content value="password" forceMount hidden={method !== "password"}>
              {method === "password" && <PasswordLogin next={next} />}
            </Tabs.Content>
            <Tabs.Content value="email" forceMount hidden={method !== "email"}>
              {method === "email" && <EmailCodeLogin next={next} />}
            </Tabs.Content>
            <Tabs.Content value="phone" forceMount hidden={method !== "phone"}>
              {method === "phone" && <PhoneCodeLogin next={next} />}
            </Tabs.Content>
          </motion.div>
        </AnimatePresence>
      </Tabs.Root>

      <Divider label="or" />
      <GoogleButton />

      <p className="mt-8 text-center text-sm text-muted">
        New to Folio?{" "}
        <Link href="/register" className="font-medium text-green underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}

/** Explains the "verify first" 403 and links to the verification flow. */
function LoginError({ error, email }: { error: unknown; email?: string }) {
  if (!error) return null;
  const msg = errorMessage(error);
  const needsVerification = error instanceof ApiError && error.status === 403 && /verification/i.test(msg);
  if (needsVerification) {
    const href = email && email.includes("@") ? `/verify?email=${encodeURIComponent(email)}` : "/verify";
    return (
      <div role="alert" className="rounded-md border border-brass/30 bg-brass-soft px-3.5 py-3 text-sm text-ink-soft">
        <p>You need to verify your email and phone number before signing in.</p>
        <Link href={href} className="mt-1 inline-block font-medium text-green underline underline-offset-4">
          Finish verification
        </Link>
      </div>
    );
  }
  return <FormError message={msg} />;
}

/* ---------------- Password ---------------- */

function PasswordLogin({ next }: { next: string }) {
  const signIn = useSignIn();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { usernameOrEmail: "", password: "" },
  });
  const { register, handleSubmit, formState, getValues, setValue, clearErrors } = form;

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
      signIn(await authApi.login(values), next);
    } catch (err) {
      setError(err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <LoginError error={error} email={getValues("usernameOrEmail")} />
      <Field label="Username or email" error={formState.errors.usernameOrEmail?.message}>
        <Input autoComplete="username" autoFocus {...register("usernameOrEmail")} />
      </Field>
      <Field
        label="Password"
        error={formState.errors.password?.message}
        aside={
          <Link href="/forgot-password" className="text-xs font-medium text-green underline-offset-4 hover:underline">
            Forgot password?
          </Link>
        }
      >
        <PasswordInput autoComplete="current-password" {...register("password")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
        Sign in
      </Button>
    </form>
  );
}

/* ---------------- Email code ---------------- */

function EmailCodeLogin({ next }: { next: string }) {
  const signIn = useSignIn();
  const cooldown = useCooldown(30);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Guards against the OTP auto-submit and an Enter press firing two verifications
  // (each failed attempt uses up one of the backend's three tries).
  const verifying = useRef(false);

  useOnHide(() => {
    setEmail("");
    setEmailError(undefined);
    setSentTo(null);
    setOtp("");
    setBusy(false);
    setError(null);
    verifying.current = false;
  });

  const send = async () => {
    if (busy) return;
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) return setEmailError(parsed.error.issues[0]?.message);
    setEmailError(undefined);
    setError(null);
    setBusy(true);
    try {
      await authApi.sendEmailLoginOtp(parsed.data);
      setSentTo(parsed.data);
      setOtp("");
      cooldown.start();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (code = otp) => {
    if (!sentTo || verifying.current) return;
    if (!otpSchema.safeParse(code).success) return setError(new Error("Enter the 6-digit code."));
    verifying.current = true;
    setError(null);
    setBusy(true);
    try {
      signIn(await authApi.verifyEmailLoginOtp(sentTo, code), next);
    } catch (err) {
      verifying.current = false;
      setError(err);
      setOtp("");
      setBusy(false);
    }
  };

  if (!sentTo) {
    return (
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <LoginError error={error} email={email} />
        <Field label="Email" error={emailError} hint="We'll email you a 6-digit sign-in code.">
          <Input type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Email me a code
        </Button>
      </form>
    );
  }

  return (
    <CodeStep
      destination={maskEmail(sentTo)}
      otp={otp}
      setOtp={setOtp}
      onVerify={verify}
      onResend={send}
      onChange={() => setSentTo(null)}
      changeLabel="Use a different email"
      cooldown={cooldown.left}
      busy={busy}
      error={<LoginError error={error} email={sentTo} />}
      hasError={!!error}
    />
  );
}

/* ---------------- Phone code ---------------- */

function PhoneCodeLogin({ next }: { next: string }) {
  const signIn = useSignIn();
  const cooldown = useCooldown(30);
  const [iso, setIso] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ iso?: string; phone?: string }>({});
  const [sent, setSent] = useState<{ dial: string; phone: string } | null>(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const verifying = useRef(false);

  useOnHide(() => {
    setPhone("");
    setFieldErrors({});
    setSent(null);
    setOtp("");
    setBusy(false);
    setError(null);
    verifying.current = false;
  });

  const send = async () => {
    if (busy) return;
    const country = findCountry(iso);
    const digits = phone.replace(/\D/g, "");
    const errs: typeof fieldErrors = {};
    if (!country) errs.iso = "Choose a country";
    if (!/^[0-9]{6,15}$/.test(digits)) errs.phone = "Enter 6–15 digits";
    setFieldErrors(errs);
    if (!country || errs.phone) return;
    setError(null);
    setBusy(true);
    try {
      await authApi.sendPhoneLoginOtp(country.dial, digits);
      setSent({ dial: country.dial, phone: digits });
      setOtp("");
      cooldown.start();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (code = otp) => {
    if (!sent || verifying.current) return;
    if (!otpSchema.safeParse(code).success) return setError(new Error("Enter the 6-digit code."));
    verifying.current = true;
    setError(null);
    setBusy(true);
    try {
      signIn(await authApi.verifyPhoneLoginOtp(sent.dial, sent.phone, code), next);
    } catch (err) {
      verifying.current = false;
      setError(err);
      setOtp("");
      setBusy(false);
    }
  };

  if (!sent) {
    return (
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <LoginError error={error} />
        <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-3">
          <Field label="Country" error={fieldErrors.iso}>
            <CountrySelect value={iso} onChange={(e) => setIso(e.target.value)} autoComplete="country" />
          </Field>
          <Field label="Phone number" error={fieldErrors.phone}>
            <Input
              inputMode="numeric"
              autoComplete="tel-national"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
            />
          </Field>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Text me a code
        </Button>
      </form>
    );
  }

  return (
    <CodeStep
      destination={`${sent.dial} ${sent.phone}`}
      otp={otp}
      setOtp={setOtp}
      onVerify={verify}
      onResend={send}
      onChange={() => setSent(null)}
      changeLabel="Use a different number"
      cooldown={cooldown.left}
      busy={busy}
      error={<LoginError error={error} />}
      hasError={!!error}
    />
  );
}

/* ---------------- Shared code step ---------------- */

function CodeStep({
  destination,
  otp,
  setOtp,
  onVerify,
  onResend,
  onChange,
  changeLabel,
  cooldown,
  busy,
  error,
  hasError,
}: {
  destination: string;
  otp: string;
  setOtp: (v: string) => void;
  onVerify: (code?: string) => void;
  onResend: () => void;
  onChange: () => void;
  changeLabel: string;
  cooldown: number;
  busy: boolean;
  error: React.ReactNode;
  hasError: boolean;
}) {
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onVerify();
      }}
    >
      <p className="text-sm leading-relaxed text-ink-soft">
        If an account matches <span className="font-medium text-ink">{destination}</span>, a 6-digit code is on its way.
      </p>
      {error}
      <OtpInput value={otp} onChange={setOtp} onComplete={(c) => onVerify(c)} autoFocus invalid={hasError} disabled={busy} />
      <Button type="submit" size="lg" className="w-full" loading={busy}>
        Verify and sign in
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onChange} className="text-muted underline-offset-4 hover:text-ink hover:underline">
          {changeLabel}
        </button>
        <button
          type="button"
          onClick={onResend}
          disabled={cooldown > 0 || busy}
          className={cn("font-medium text-green underline-offset-4 hover:underline disabled:text-muted disabled:no-underline tnum")}
        >
          {cooldown > 0 ? `Send again in ${cooldown}s` : "Send a new code"}
        </button>
      </div>
    </form>
  );
}
