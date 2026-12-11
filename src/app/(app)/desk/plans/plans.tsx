"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { Listing } from "@/components/library/listing";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormError } from "@/components/ui/field";
import { Badge, PageHeader } from "@/components/ui/misc";
import { ApiError, errorMessage } from "@/lib/api/client";
import { plansApi } from "@/lib/api/endpoints";
import type { SubscriptionPlan } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { cn, formatMoney, plural } from "@/lib/utils";
import { PlanDialog, type PlanDialogState } from "./plan-dialog";

const grid =
  "md:grid md:grid-cols-[minmax(0,1fr)_6.5rem_5.5rem_9rem] md:items-start md:gap-x-6 xl:grid-cols-[minmax(0,1fr)_7rem_6rem_6rem_7rem_4rem_12rem]";

export function DeskPlans() {
  const list = useListParams();
  const page = list.page();
  const q = { page, size: DESK_PAGE_SIZE, sort: "displayOrder,asc" };
  const query = useQuery({
    queryKey: [...queryKeys.plans, "desk", q],
    queryFn: () => plansApi.all(q),
    placeholderData: keepPreviousData,
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));

  const [editing, setEditing] = useState<PlanDialogState>(null);
  const [deleting, setDeleting] = useState<SubscriptionPlan | null>(null);
  useOnHide(() => {
    setEditing(null);
    setDeleting(null);
  });
  const orders = (query.data?.content ?? []).map((p) => p.displayOrder ?? 0);
  const nextOrder = orders.length ? Math.max(...orders) + 1 : 0;
  const create = () => setEditing({ plan: null, nextOrder });

  return (
    <>
      <PageHeader
        title="Plans"
        description="The memberships people can buy. Turn one off to stop new sign-ups without touching anyone who already has it."
        actions={<Button onClick={create}>New plan</Button>}
      />
      <Listing
        query={query}
        noun={["plan", "plans"]}
        empty={{
          title: "No plans yet",
          description: "Members need a plan before they can borrow.",
          action: <Button onClick={create}>New plan</Button>,
        }}
        onPageChange={(p) => list.goTo(p)}
        header={
          <div className={grid}>
            <span>Plan</span>
            <span className="text-right">Price</span>
            <span className="xl:hidden">Length</span>
            <span className="xl:hidden">Limits</span>
            <span className="hidden text-right xl:block">Length</span>
            <span className="hidden text-right xl:block">Books</span>
            <span className="hidden text-right xl:block">Days each</span>
            <span className="hidden text-right xl:block">Order</span>
          </div>
        }
        row={(plan) => (
          <div className={cn("relative py-6", grid)}>
            <div className={cn("min-w-0", !plan.active && "opacity-65")}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 pr-24 md:pr-0">
                <p className="min-w-0 font-display text-2xl leading-tight text-ink wrap-break-word">{plan.name}</p>
                <span className="flex flex-wrap gap-1.5">
                  {!plan.active && <Badge>Not active</Badge>}
                  {plan.featured && <Badge tone="accent">Featured</Badge>}
                  {plan.badgeText && <Badge className="whitespace-normal wrap-anywhere">{plan.badgeText}</Badge>}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted wrap-anywhere">{plan.planCode}</p>
              <p className="mt-2 line-clamp-2 max-w-[60ch] text-sm leading-relaxed text-ink-soft wrap-break-word">{plan.description}</p>
            </div>
            <p className="absolute right-0 top-6 text-lg leading-10 text-ink tnum md:static md:text-right md:text-base md:leading-10">
              {formatMoney(plan.price, plan.currency)}
            </p>
            <p className="mt-3 text-sm leading-6 text-ink-soft tnum md:mt-0 md:leading-10 xl:hidden">{plural(plan.durationDays, "day")}</p>
            <p className="text-sm leading-6 text-ink-soft tnum md:leading-10 xl:hidden">
              {plural(plan.maxBooksAllowed, "book")} <span className="text-muted">for {plural(plan.maxDaysPerBook, "day")}</span>
            </p>
            <p className="hidden text-right leading-10 text-ink-soft tnum xl:block">{plural(plan.durationDays, "day")}</p>
            <p className="hidden text-right leading-10 text-ink-soft tnum xl:block">{plan.maxBooksAllowed}</p>
            <p className="hidden text-right leading-10 text-ink-soft tnum xl:block">{plan.maxDaysPerBook}</p>
            <p className="hidden text-right leading-10 text-muted tnum xl:block">{plan.displayOrder ?? "—"}</p>
            <div className="mt-4 flex gap-2 md:col-span-full xl:col-span-1 xl:mt-0 xl:justify-end">
              <Button size="sm" variant="secondary" aria-label={`Edit ${plan.name}`} onClick={() => setEditing({ plan, nextOrder })}>
                Edit
              </Button>
              <Button size="sm" variant="quiet-danger" aria-label={`Delete ${plan.name}`} onClick={() => setDeleting(plan)}>
                Delete
              </Button>
            </div>
          </div>
        )}
      />
      <PlanDialog state={editing} onClose={() => setEditing(null)} />
      <DeletePlan plan={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

function DeletePlan({ plan, onClose }: { plan: SubscriptionPlan | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  // Outlives `plan` so the dialog keeps its words while it animates out.
  const [last, setLast] = useState(plan);
  if (plan && plan !== last) setLast(plan);

  const remove = useMutation({
    mutationFn: (p: SubscriptionPlan) => plansApi.remove(p.id),
    onSuccess: (_, p) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.plans });
      toast.success("Plan deleted", { description: p.name });
      onClose();
    },
  });
  const close = () => {
    remove.reset();
    onClose();
  };
  if (!last) return null;
  const inUse = remove.error instanceof ApiError && remove.error.status === 409;

  return (
    <ConfirmDialog
      open={plan !== null}
      onOpenChange={(o) => !o && close()}
      title={`Delete ${last.name}?`}
      description={
        <div className="space-y-3">
          <p>This can’t be undone. A plan that anyone has ever subscribed to can’t be deleted.</p>
          <FormError
            message={
              remove.error
                ? inUse
                  ? "Members have subscribed to this plan, so it has to stay. To stop new sign-ups, edit it and turn off Active."
                  : errorMessage(remove.error)
                : null
            }
          />
        </div>
      }
      confirmLabel="Delete"
      loading={remove.isPending}
      onConfirm={() => remove.mutate(last)}
    />
  );
}
