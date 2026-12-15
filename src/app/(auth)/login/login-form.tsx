"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { useClientSearchParam } from "@/lib/use-search-param";
import { zodResolver } from "@hookform/resolvers/zod";
import * as Tabs from "@radix-ui/react-tabs";
import { AutoHeight } from "@/components/motion/auto-height";
import { AnimatePresence, motion } from "motion/react";
import { KeyRound, Mail, Smartphone, type LucideIcon } from "lucide-react";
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
import { EmailVerifyStep, PhoneVerifyStep, StepIndicator, StepMotion } from "@/components/auth/verification";
import { useOnHide } from "../use-on-hide";

type Method = "password" | "email" | "phone";

/** The three ways in, side by side: the icon says which channel the code (or password) comes through (dropped on the narrowest phones, where the words need the room). */
const METHODS = [
  ["password", "Password", KeyRound],
  ["email", "Email code", Mail],
  ["phone", "Phone code", Smartphone],
] as const satisfies ReadonlyArray<readonly [Method, string, LucideIcon]>;

/** Pages a signed-in visitor is bounced away from, so they can't be a post-sign-in destination. */
const AUTH_PAGES = ["/login", "/register", "/verify", "/admin/login", "/forgot-password", "/reset-password", "/oauth2"];

function destination(raw: string | null) {
  const next = safeNext(raw);
  const path = next.split(/[?#]/)[0];
  return AUTH_PAGES.some((p) => path === p || path.startsWith(`${p}/`)) ? "/dashboard" : next;
}

/** Credentials were right, but the account still has a code to confirm. `sent`: that code is already on its way. */
interface Pending {
  email: string;
  step: "email" | "phone";
  sent: boolean;
}

/** The backend answers 403 with fieldsErrors.nextStep = EMAIL | PHONE when registration isn't finished. */
function nextStep(err: unknown) {
  return err instanceof ApiError && err.status === 403 ? err.fieldErrors.nextStep : undefined;
}

export function LoginForm() {
  // Read without suspending so the whole form is in the static HTML (LCP); `next` is only used after sign-in.
  const next = destination(useClientSearchParam("next"));
  const [method, setMethod] = useState<Method>("password");
  const [pending, setPending] = useState<Pending | null>(null);
  const signIn = useSignIn();

  // Next.js keeps this page mounted (hidden) after sign-in; start clean next time.
  useOnHide(() => setPending(null));

  if (pending) {
    return (
      <>
        <RedirectIfSignedIn to={next} />
        <AuthHeading
          title="Finish setting up"
          description="Your account isn't confirmed yet. Enter the codes we send you, and you'll be signed in."
        />
        <StepIndicator steps={["Verify email", "Verify phone"]} current={pending.step === "email" ? 0 : 1} />
        <AutoHeight>
          <AnimatePresence mode="wait" initial={false}>
            {pending.step === "email" ? (
              <StepMotion stepKey="email">
                <EmailVerifyStep
                  email={pending.email}
                  onVerified={() => setPending({ ...pending, step: "phone", sent: false })}
                  onAlreadyVerified={() => setPending({ ...pending, step: "phone", sent: false })}
                />
              </StepMotion>
            ) : (
              <StepMotion stepKey="phone">
                <PhoneVerifyStep email={pending.email} autoSend={!pending.sent} onVerified={(auth) => signIn(auth, next)} />
              </StepMotion>
            )}
          </AnimatePresence>
        </AutoHeight>
        <button
          type="button"
          onClick={() => setPending(null)}
          className="mt-4 inline-flex items-center text-sm text-muted underline-offset-4 hover:text-ink hover:underline pointer-coarse:min-h-11"
        >
          Back to sign in
        </button>
      </>
    );
  }

  return (
    <>
      <RedirectIfSignedIn to={next} />
      <AuthHeading title="Sign in" description="Welcome back. Choose how you'd like to sign in." />

      <Tabs.Root value={method} onValueChange={(v) => setMethod(v as Method)}>
        <Tabs.List className="mb-7 grid grid-cols-3 gap-1 rounded-lg bg-sunk p-1" aria-label="Sign-in method">
          {METHODS.map(([value, label, Icon]) => (
            <Tabs.Trigger
              key={value}
              value={value}
              className="relative flex h-9 min-w-0 items-center justify-center rounded-md px-1.5 text-[0.8125rem] font-medium text-muted transition-colors hover:text-ink focus-visible:outline-offset-0 data-[state=active]:text-ink pointer-coarse:h-11"
            >
              {method === value && (
                <motion.span
                  layoutId="login-tab"
                  className="absolute inset-0 rounded-md border border-rule bg-surface shadow-card"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative flex min-w-0 items-center gap-1.5">
                <Icon
                  className={cn("hidden size-3.5 shrink-0 transition-colors min-[380px]:block", method === value ? "text-accent" : "text-muted")}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <AutoHeight>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={method}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
            >
              <Tabs.Content value="password" forceMount hidden={method !== "password"}>
                {method === "password" && <PasswordLogin next={next} onIncomplete={setPending} />}
              </Tabs.Content>
              <Tabs.Content value="email" forceMount hidden={method !== "email"}>
                {method === "email" && <EmailCodeLogin next={next} onIncomplete={setPending} />}
              </Tabs.Content>
              <Tabs.Content value="phone" forceMount hidden={method !== "phone"}>
                {method === "phone" && <PhoneCodeLogin next={next} />}
              </Tabs.Content>
            </motion.div>
          </AnimatePresence>
        </AutoHeight>
      </Tabs.Root>

      <Divider label="or" />
      <GoogleButton />

      <p className="mt-8 text-center text-sm text-muted">
        New to Folio?{" "}
        <Link href="/register" className="font-medium text-accent underline-offset-4 hover:underline">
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
  const needsVerification = nextStep(error) !== undefined;
  if (needsVerification) {
    const href = email && email.includes("@") ? `/verify?email=${encodeURIComponent(email)}` : "/verify";
    return (
      <div role="alert" className="rounded-md border border-warn/30 bg-warn-soft px-3.5 py-3 text-sm text-ink-soft">
        <p>You need to verify your email and phone number before signing in.</p>
        <Link href={href} className="mt-1 inline-block font-medium text-accent underline underline-offset-4">
          Finish verification
        </Link>
      </div>
    );
  }
  return <FormError message={msg} />;
}

/* ---------------- Password ---------------- */

function PasswordLogin({ next, onIncomplete }: { next: string; onIncomplete: (p: Pending) => void }) {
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
      await signIn(await authApi.login(values), next);
    } catch (err) {
      if (!nextStep(err)) return setError(err);
      // Right password, unfinished registration: send the missing code and carry on from here.
      try {
        const r = await authApi.resumeRegistration(values);
        onIncomplete({ email: r.email, step: r.emailVerified ? "phone" : "email", sent: true });
      } catch (resumeError) {
        setError(resumeError);
      }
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
          <Link href="/forgot-password" className="tap text-xs font-medium text-accent underline-offset-4 hover:underline">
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

function EmailCodeLogin({ next, onIncomplete }: { next: string; onIncomplete: (p: Pending) => void }) {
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
      await signIn(await authApi.verifyEmailLoginOtp(sentTo, code), next);
    } catch (err) {
      verifying.current = false;
      // The email is now confirmed and the backend has sent the phone code.
      if (nextStep(err) === "PHONE") return onIncomplete({ email: sentTo, step: "phone", sent: true });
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
        <Field label="Email" error={emailError} hint="We&rsquo;ll email you a 6&#8209;digit sign-in code.">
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
  // Most members sign in from India; anyone else picks their country.
  const [iso, setIso] = useState("IN");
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
      await signIn(await authApi.verifyPhoneLoginOtp(sent.dial, sent.phone, code), next);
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
        <p className="-mt-2 text-xs text-muted">We&rsquo;ll text a 6&#8209;digit sign-in code to this number.</p>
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
      <p className="text-[0.9375rem] leading-6 text-ink-soft">
        If an account matches <span className="font-medium text-ink">{destination}</span>, a 6&#8209;digit code is on its way.
        Enter it below.
      </p>
      {error}
      <OtpInput value={otp} onChange={setOtp} onComplete={(c) => onVerify(c)} autoFocus invalid={hasError} disabled={busy} />
      <Button type="submit" size="lg" className="w-full" loading={busy}>
        Verify and sign in
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <button
          type="button"
          onClick={onChange}
          className="inline-flex items-center text-muted underline-offset-4 hover:text-ink hover:underline pointer-coarse:min-h-11"
        >
          {changeLabel}
        </button>
        <button
          type="button"
          onClick={onResend}
          disabled={cooldown > 0 || busy}
          className={cn(
            "inline-flex items-center font-medium text-accent underline-offset-4 hover:underline disabled:font-normal disabled:text-muted disabled:no-underline tnum pointer-coarse:min-h-11",
          )}
        >
          {cooldown > 0 ? `Send again in ${cooldown}s` : "Send a new code"}
        </button>
      </div>
    </form>
  );
}
