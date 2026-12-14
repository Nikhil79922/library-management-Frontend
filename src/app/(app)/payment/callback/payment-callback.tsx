"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { paymentsApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { PaymentVerifyRequest } from "@/lib/api/types";
import { usePendingPayments } from "@/lib/pending-payment";
import { formatMoney } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { MEMBER_LINES, PaymentOutcome } from "@/components/member/payment-outcome";
import { useRefreshAfterPayment } from "@/components/member/payment";

interface Returned {
  status: string | null;
  request: PaymentVerifyRequest | null;
  /** Razorpay sent the browser here, as opposed to someone opening the address. */
  fromRazorpay: boolean;
}

function readParams(params: URLSearchParams): Returned {
  const get = (name: string) => params.get(`razorpay_${name}`) || null;
  const gatewayPaymentId = get("payment_id");
  const gatewayReferenceId = get("payment_link_id");
  const transactionId = get("payment_link_reference_id");
  const verificationToken = get("signature");
  return {
    status: get("payment_link_status"),
    request:
      gatewayPaymentId && gatewayReferenceId && transactionId && verificationToken
        ? { gatewayPaymentId, gatewayReferenceId, transactionId, verificationToken }
        : null,
    fromRazorpay: [...params.keys()].some((k) => k.startsWith("razorpay_")),
  };
}

/** A refusal is final; a dropped connection or a failing service is worth another try. */
const isFinal = (err: unknown) => err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429;

const stripUrl = () => window.history.replaceState(null, "", window.location.pathname);

export function PaymentCallback() {
  const params = useSearchParams();
  // Kept from the first render: the parameters leave the address bar once they've been used.
  const [returned] = useState(() => readParams(new URLSearchParams(params.toString())));
  const { membership, fine, clear } = usePendingPayments();
  const [record] = useState(() => [membership, fine].find((p) => p && p.transactionId === returned.request?.transactionId));
  const kind = record?.kind;
  const refresh = useRefreshAfterPayment();

  const paid = returned.status?.toLowerCase() === "paid";
  const ready = paid && returned.request !== null;

  // A query rather than a mutation: StrictMode mounts twice, and both mounts share the one request.
  const verify = useQuery({
    queryKey: ["payment-verify", returned.request?.gatewayPaymentId, returned.request?.gatewayReferenceId],
    queryFn: () => paymentsApi.verify(returned.request!),
    enabled: ready,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const confirmed = verify.isSuccess;
  const refused = verify.isError && isFinal(verify.error);
  useEffect(() => {
    if (!confirmed) return;
    if (kind) clear(kind);
    refresh();
  }, [confirmed, kind, clear, refresh]);
  useEffect(() => {
    // Until there's a verdict the parameters stay, so a reload can still confirm the payment.
    if (confirmed || refused || !ready) stripUrl();
  }, [confirmed, refused, ready]);

  if (!returned.fromRazorpay) {
    return (
      <PaymentOutcome state="stopped" lines={["No payment", "to check"]} actions={<BothLinks />}>
        <p>This page opens when you come back from paying. If you’ve just paid, your membership and fines pages already show it.</p>
      </PaymentOutcome>
    );
  }

  if (!ready) {
    return (
      <PaymentOutcome state="stopped" lines={["Payment not", "completed"]} actions={<BothLinks />}>
        <p>
          {!paid && returned.status
            ? `Razorpay reports this payment as ${returned.status.replaceAll("_", " ")}, so nothing has been credited to your account.`
            : "Razorpay sent you back without the details needed to confirm the payment. If money has left your account, the library will hear from Razorpay directly, usually within a few minutes."}
        </p>
      </PaymentOutcome>
    );
  }

  if (verify.isFetching || verify.isPending) {
    return (
      <PaymentOutcome state="waiting" lines={["Confirming", "your payment"]}>
        <p>This takes a few seconds. Keep this page open.</p>
      </PaymentOutcome>
    );
  }

  if (verify.isError) {
    return (
      <PaymentOutcome
        state="stopped"
        lines={["Not confirmed", "yet"]}
        actions={
          <>
            {!refused && <Button onClick={() => void verify.refetch()}>Check again</Button>}
            <BothLinks quiet={!refused} />
          </>
        }
      >
        <p>{errorMessage(verify.error)}</p>
        <p>
          If money has left your account, don’t pay again. Show the library desk this reference:{" "}
          <span className="font-mono text-[0.8125rem] text-ink wrap-anywhere">{returned.request?.transactionId}</span>
        </p>
      </PaymentOutcome>
    );
  }

  const currency = verify.data.currency?.toUpperCase();
  const received = `${formatMoney(verify.data.amount, currency)} received.`;
  // It came too late: what it was for had been settled some other way.
  if (verify.data.refundedAmount > 0) {
    return (
      <PaymentOutcome state="done" lines={["Money on", "its way back"]} actions={<BothLinks />}>
        <p>
          {received} You didn’t need to pay {verify.data.refundedAmount < verify.data.amount ? `${formatMoney(verify.data.refundedAmount, currency)} of it` : "it"}{" "}
          any more, so that’s being refunded to where you paid from. Banks usually take 5 to 7 working days.
        </p>
      </PaymentOutcome>
    );
  }
  if (kind === "membership") {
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
        <p>{received} You can borrow books straight away.</p>
      </PaymentOutcome>
    );
  }
  return (
    <PaymentOutcome
      state="done"
      lines={kind === "fine" && !record?.part ? ["Fines", "paid"] : ["Payment", "received"]}
      actions={
        kind === "fine" ? (
          <>
            <ButtonLink href="/fines">See fines</ButtonLink>
            <ButtonLink href="/books" variant="secondary">
              Browse the catalogue
            </ButtonLink>
          </>
        ) : (
          <BothLinks />
        )
      }
    >
      <p>
        {received}
        {record?.part && " Your fines page shows what’s left to pay."}
      </p>
    </PaymentOutcome>
  );
}

function BothLinks({ quiet }: { quiet?: boolean }) {
  return (
    <>
      <ButtonLink href="/membership" variant={quiet ? "secondary" : "primary"}>
        Membership
      </ButtonLink>
      <ButtonLink href="/fines" variant="secondary">
        Fines
      </ButtonLink>
    </>
  );
}
