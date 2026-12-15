"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { paymentsApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import { usePendingPayments } from "@/lib/pending-payment";
import { formatDate, formatMoney, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { MEMBER_LINES, PaymentOutcome } from "@/components/member/payment-outcome";
import { useRefreshAfterPayment } from "@/components/member/payment";
import { checkSettled, stripeVerifyRequest } from "@/components/member/settlement";

const POLL_MS = 3000;
const GIVE_UP_MS = 60_000;

/** A refusal (not paid yet, already settled another way) is final; a dropped connection is worth another try. */
const isFinal = (err: unknown) => err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429;

/**
 * Back from Stripe. The page asks the library to check the Checkout Session with Stripe straight away
 * (POST /payments/verify), then shows what it settled. If that can't be done (an old link, or Stripe is still
 * processing), it waits for Stripe's webhook to show up in the member's own records instead.
 */
export function PaymentSuccess() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const search = useSearchParams();
  const { membership, fine, clear } = usePendingPayments();
  const [record] = useState(() => [membership, fine].find((p) => p && p.paymentId === id));
  const kind = record?.kind;
  // Kept from the first render: the address is cleaned once the payment is settled.
  const [request] = useState(() => (valid ? stripeVerifyRequest(new URLSearchParams(search.toString()), record?.transactionId) : null));
  const refresh = useRefreshAfterPayment();

  // Each round of checking lasts a minute; "Check again" starts another.
  const [round, setRound] = useState(1);
  const [finished, setFinished] = useState(0);
  const waiting = finished < round;

  // A query rather than a mutation: StrictMode mounts twice, and both mounts share the one request.
  const verify = useQuery({
    queryKey: ["payment-verify", request?.gatewayReferenceId],
    queryFn: () => paymentsApi.verify(request!),
    enabled: request !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: (failures, err) => !isFinal(err) && failures < 2,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  // Whatever verify answered, the member's own records say what happened; look once it has answered.
  const verifying = request !== null && verify.isPending;

  const check = useQuery({
    queryKey: ["payment-confirm", id],
    queryFn: () => checkSettled(id, kind),
    enabled: valid && !verifying,
    refetchInterval: (q) => (waiting && !q.state.data?.settled ? POLL_MS : false),
    retry: false,
    staleTime: 0,
  });
  const result = check.data?.settled ? check.data : null;
  const settledKind = result?.kind;

  useEffect(() => {
    const t = setTimeout(() => setFinished(round), GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [round]);

  useEffect(() => {
    if (!settledKind) return;
    clear(settledKind);
    refresh();
    window.history.replaceState(null, "", window.location.pathname);
  }, [settledKind, clear, refresh]);

  if (!valid) {
    return (
      <PaymentOutcome state="stopped" lines={["No payment", "to check"]} actions={<ButtonLink href="/dashboard">Overview</ButtonLink>}>
        <p>This link doesn’t point to a payment.</p>
      </PaymentOutcome>
    );
  }

  if (result?.kind === "membership") {
    const s = result.subscription;
    return (
      <PaymentOutcome
        state="done"
        lines={MEMBER_LINES}
        actions={
          <>
            <ButtonLink href="/books">Browse the catalogue</ButtonLink>
            <ButtonLink href="/membership" variant="secondary">
              See membership
            </ButtonLink>
          </>
        }
      >
        <p>
          {s.planName} runs until {formatDate(s.endTime)}. You can have {plural(s.maxBooksAllowed, "book")} at a time, starting now.
        </p>
      </PaymentOutcome>
    );
  }

  // It came too late: the fines had been settled some other way.
  if (result?.kind === "fine" && result.amount === 0) {
    return (
      <PaymentOutcome state="done" lines={["Money on", "its way back"]} actions={<ButtonLink href="/fines">See fines</ButtonLink>}>
        <p>You didn’t need to pay this any more, so anything Stripe took is being refunded to where you paid from. Banks usually take 5 to 7 working days.</p>
      </PaymentOutcome>
    );
  }

  if (result?.kind === "fine") {
    return (
      <PaymentOutcome
        state="done"
        lines={result.part ? ["Payment", "received"] : ["Fines", "paid"]}
        actions={
          <>
            <ButtonLink href="/fines">See fines</ButtonLink>
            <ButtonLink href="/books" variant="secondary">
              Browse the catalogue
            </ButtonLink>
          </>
        }
      >
        <p>
          {formatMoney(result.amount)} received.{result.part && " Your fines page shows what’s left to pay."}
        </p>
      </PaymentOutcome>
    );
  }

  if (waiting) {
    return (
      <PaymentOutcome state="waiting" lines={["Confirming", "your payment"]}>
        <p>Checking your payment with Stripe. This usually takes a few seconds.</p>
      </PaymentOutcome>
    );
  }

  const fineLink = (variant: "primary" | "secondary") => (
    <ButtonLink href="/fines" variant={variant}>
      Fines
    </ButtonLink>
  );
  return (
    <PaymentOutcome
      state="stopped"
      lines={["Still being", "confirmed"]}
      actions={
        <>
          <Button
            onClick={() => {
              setRound(round + 1);
              void check.refetch();
            }}
          >
            Check again
          </Button>
          {kind !== "fine" && (
            <ButtonLink href="/membership" variant="secondary">
              Membership
            </ButtonLink>
          )}
          {kind !== "membership" && fineLink("secondary")}
        </>
      }
    >
      <p>
        Stripe hasn’t confirmed this payment to the library yet. Don’t pay again: once it does,{" "}
        {kind === "fine" ? "your fines page shows it as paid" : kind === "membership" ? "your membership page shows the plan" : "your membership or fines page shows it"}.
      </p>
    </PaymentOutcome>
  );
}
