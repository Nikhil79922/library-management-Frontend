"use client";

import { usePendingPayments } from "@/lib/pending-payment";
import { plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { PaymentOutcome } from "@/components/member/payment-outcome";
import { useLeaveForPayment } from "@/components/member/payment";

/** Stripe sends people here when they leave its page without paying. The address carries no details. */
export function PaymentCancelled() {
  const { membership, fine, minutesLeft } = usePendingPayments();
  const { leaving, leave } = useLeaveForPayment();
  // The one started last is the one they just left.
  const open = [membership, fine].flatMap((p) => (p?.paymentUrl ? [p] : []));
  const record = open.sort((a, b) => b.createdAt - a.createdAt)[0];
  const toFines = record?.kind === "fine";

  return (
    <PaymentOutcome
      state="stopped"
      lines={["Payment not", "completed"]}
      actions={
        <>
          {record && (
            <Button loading={leaving} onClick={() => leave(record.paymentUrl)}>
              Continue payment
            </Button>
          )}
          <ButtonLink href={toFines ? "/fines" : "/membership"} variant={record ? "secondary" : "primary"}>
            {toFines ? "Back to fines" : "Back to membership"}
          </ButtonLink>
        </>
      }
    >
      <p>You left the payment page before paying, so nothing was charged.</p>
      {record && <p>The page stays open for {plural(minutesLeft(record), "more minute")}. After that you’ll need to start again.</p>}
    </PaymentOutcome>
  );
}
