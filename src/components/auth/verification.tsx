"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { authApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { AuthResponse, RegistrationResponse } from "@/lib/api/types";
import { cn, maskEmail } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { OtpInput } from "@/components/ui/otp-input";
import { useCooldown } from "./auth-bits";

/** A verification step's own title: the page's main line while registering, so it's set in the heading face. */
const stepTitle = "font-heading text-[1.5rem] font-semibold leading-tight tracking-[-0.01em] text-ink";

/**
 * Steps really are a sequence here, so they are numbered: one bar per step that fills as the visitor
 * reaches it, with the step's name under it (short enough to fit three across a 320px phone). When a
 * step changes, the form around it changes height and the centred column shifts; `layout="position"`
 * lets the indicator glide to its new place (a transform) instead of jumping.
 */
export function StepIndicator({ steps, current }: { steps: string[]; current: number }) {
  return (
    <motion.ol
      layout="position"
      transition={{ layout: { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] } }}
      className="mb-8 grid gap-2.5"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      aria-label="Registration progress"
    >
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="min-w-0" aria-current={active ? "step" : undefined}>
            {/* The bar fills from the left as the step is reached (scale, not width, so no layout work). */}
            <span className="relative block h-1 overflow-hidden rounded-full bg-rule">
              <span
                className={cn(
                  "absolute inset-0 origin-left rounded-full bg-accent transition-[scale] duration-500 ease-settle",
                  done || active ? "scale-x-100" : "scale-x-0",
                )}
              />
            </span>
            <span className="mt-2 flex min-w-0 items-center gap-1.5 text-xs leading-4">
              {done ? (
                <Check className="size-3.5 shrink-0 animate-check-in text-accent" strokeWidth={2.75} aria-hidden="true" />
              ) : (
                <span className={cn("tnum shrink-0 font-semibold", active ? "text-accent" : "text-muted")}>{i + 1}</span>
              )}
              <span className={cn("truncate", active ? "font-medium text-ink" : "text-muted")}>
                {label}
                {done && <span className="sr-only"> (done)</span>}
              </span>
            </span>
          </li>
        );
      })}
    </motion.ol>
  );
}

/**
 * Steps move forward to the left. The outgoing step leaves quickly so that, under
 * `AnimatePresence mode="wait"`, the next one is on screen in about a third of a second.
 */
export function StepMotion({ stepKey, children }: { stepKey: string | number; children: React.ReactNode }) {
  return (
    <motion.div
      key={stepKey}
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0, transition: { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] } }}
      exit={{ opacity: 0, x: -12, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }}
    >
      {children}
    </motion.div>
  );
}

/* ---------------- Email verification ---------------- */

export function EmailVerifyStep({
  email,
  onVerified,
  onAlreadyVerified,
  justSent = true,
}: {
  email: string;
  /** False when resuming later, so a new code can be requested straight away. */
  justSent?: boolean;
  onVerified: (r: RegistrationResponse) => void;
  onAlreadyVerified: () => void;
}) {
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cooldown = useCooldown(30);
  const [sending, setSending] = useState(false);

  // A code has just gone out when this step opens.
  useEffect(() => {
    if (justSent) cooldown.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resend = async () => {
    setError(null);
    setSending(true);
    try {
      await authApi.resendEmailOtp(email);
      setOtp("");
      cooldown.start();
    } catch (err) {
      const msg = errorMessage(err);
      if (/already verified/i.test(msg)) return onAlreadyVerified();
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  const verifying = useRef(false);

  const verify = async (code = otp) => {
    if (verifying.current) return; // auto-submit + Enter must not burn two of the three attempts
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code.");
    verifying.current = true;
    setError(null);
    setBusy(true);
    try {
      onVerified(await authApi.verifyEmailOtp(email, code));
    } catch (err) {
      verifying.current = false;
      const msg = errorMessage(err);
      if (err instanceof ApiError && /already verified/i.test(msg)) return onAlreadyVerified();
      setError(msg);
      setOtp("");
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void verify();
      }}
    >
      <div>
        <h2 className={stepTitle}>Check your email</h2>
        <p className="mt-2 text-[0.9375rem] leading-6 text-muted">
          We sent a 6&#8209;digit code to <span className="font-medium text-ink">{maskEmail(email)}</span>. It expires after 5
          minutes, and you have 3 tries.
        </p>
      </div>
      <FormError message={error} />
      <OtpInput value={otp} onChange={setOtp} onComplete={(c) => verify(c)} autoFocus invalid={!!error} disabled={busy} />
      <Button type="submit" size="lg" className="w-full" loading={busy}>
        Verify email
      </Button>
      <ResendButton onClick={resend} sending={sending} left={cooldown.left} busy={busy} />
    </form>
  );
}

/* ---------------- Phone verification ---------------- */

export function PhoneVerifyStep({
  email,
  phoneLabel,
  autoSend,
  onVerified,
}: {
  email: string;
  phoneLabel?: string;
  /** Request a code on mount (registration). The Google flow already generated one. */
  autoSend: boolean;
  onVerified: (auth: AuthResponse) => void;
}) {
  const cooldown = useCooldown(30);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(!autoSend);
  const [error, setError] = useState<string | null>(null);
  const autoSent = useRef(false);

  const send = async () => {
    setError(null);
    setSending(true);
    try {
      await authApi.sendPhoneOtp(email);
      setSent(true);
      setOtp("");
      cooldown.start();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (autoSend && !autoSent.current) {
      autoSent.current = true;
      void send();
    } else if (!autoSend) {
      cooldown.start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verifying = useRef(false);

  const verify = async (code = otp) => {
    if (verifying.current) return;
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code.");
    verifying.current = true;
    setError(null);
    setBusy(true);
    try {
      onVerified(await authApi.verifyPhoneOtp(email, code));
    } catch (err) {
      verifying.current = false;
      setError(errorMessage(err));
      setOtp("");
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void verify();
      }}
    >
      <div>
        <h2 className={stepTitle}>Confirm your phone</h2>
        <p className="mt-2 text-[0.9375rem] leading-6 text-muted">
          {sending && !sent
            ? "Sending a code…"
            : <>Enter the 6&#8209;digit code we sent{phoneLabel ? <> to <span className="font-medium text-ink">{phoneLabel}</span></> : " to your phone"}. It expires after 5 minutes.</>}
        </p>
      </div>
      <FormError message={error} />
      <OtpInput value={otp} onChange={setOtp} onComplete={(c) => verify(c)} autoFocus invalid={!!error} disabled={busy || !sent} />
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!sent}>
        Verify and finish
      </Button>
      <ResendButton onClick={send} sending={sending} left={cooldown.left} busy={busy} />
    </form>
  );
}

function ResendButton({ onClick, sending, left, busy }: { onClick: () => void; sending: boolean; left: number; busy: boolean }) {
  return (
    <div className="text-right text-sm">
      <button
        type="button"
        onClick={onClick}
        disabled={left > 0 || sending || busy}
        className="inline-flex items-center text-accent underline-offset-4 hover:underline disabled:text-muted disabled:no-underline pointer-coarse:min-h-11 tnum"
      >
        {sending ? "Sending…" : left > 0 ? `Send again in ${left}s` : "Send a new code"}
      </button>
    </div>
  );
}
