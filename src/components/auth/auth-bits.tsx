"use client";

import { forwardRef, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { Input, Select } from "@/components/ui/field";
import { Lines } from "@/components/ui/misc";
import { COUNTRIES } from "@/lib/countries";
import { useSession } from "@/lib/auth/use-session";
import { cn } from "@/lib/utils";

/** The page's title in Literata (Inter in the staff console) and one plain line on what to do. */
export function AuthHeading({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-balance font-heading text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.015em] text-ink sm:text-[2rem] xl:text-[2.25rem]">
        <Lines lines={[title]} />
      </h1>
      {description && <p className="mt-2.5 text-[0.9375rem] leading-6 text-muted">{description}</p>}
    </div>
  );
}

export const PasswordInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function PasswordInput({ className, ...props }, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input ref={ref} type={visible ? "text" : "password"} className={cn("pr-10 pointer-coarse:pr-12", className)} {...props} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-1 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-ink pointer-coarse:right-0.5 pointer-coarse:size-10"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    );
  },
);

export const CountrySelect = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function CountrySelect(props, ref) {
    return (
      <Select ref={ref} {...props}>
        <option value="">Choose…</option>
        {COUNTRIES.map((c) => (
          <option key={c.iso} value={c.iso}>
            {c.name} ({c.dial})
          </option>
        ))}
      </Select>
    );
  },
);

export function GoogleButton({ label = "Continue with Google" }: { label?: string }) {
  // Full navigation: the backend runs the OAuth redirect dance (proxied through /oauth2/*).
  return (
    <a
      href="/oauth2/authorization/google"
      className="inline-flex h-11 w-full items-center justify-center gap-3 rounded-md border border-rule-strong bg-surface px-3 text-sm font-medium text-ink shadow-card transition-colors hover:bg-sunk"
    >
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {label}
    </a>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-[0.8125rem] text-muted">
      <span className="h-px flex-1 bg-rule" />
      {label}
      <span className="h-px flex-1 bg-rule" />
    </div>
  );
}

/** Send signed-in visitors away from sign-in/registration pages. */
export function RedirectIfSignedIn({ to = "/dashboard" }: { to?: string }) {
  const { status } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === "authenticated") router.replace(to);
  }, [status, router, to]);
  return null;
}

/** Countdown used to throttle "send code again" buttons. */
export function useCooldown(seconds = 30) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return { left, start: (s = seconds) => setLeft(s) };
}
