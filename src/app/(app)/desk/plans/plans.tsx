"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, TwoLine, type Column } from "@/components/ui/data-table";
import { FormError } from "@/components/ui/field";
import { Badge, PageHeader } from "@/components/ui/misc";
import { ApiError, errorMessage } from "@/lib/api/client";
import { plansApi } from "@/lib/api/endpoints";
import type { SubscriptionPlan } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { cn, formatMoney, plural } from "@/lib/utils";
import { PlanDialog, type PlanDialogState } from "./plan-dialog";

const columns: Column<SubscriptionPlan>[] = [
  {
    key: "plan",
    header: "Plan",
    cell: (plan) => (
      <TwoLine
        className={cn("max-w-72", !plan.active && "opacity-65")}
        primary={plan.name}
        secondary={<span title={plan.description}>{plan.description}</span>}
      />
    ),
  },
  {
    key: "code",
    header: "Code",
    className: "whitespace-nowrap",
    cell: (plan) => <span className="font-mono text-[0.8125rem] text-ink-soft">{plan.planCode}</span>,
  },
  {
    key: "price",
    header: "Price",
    align: "right",
    className: "whitespace-nowrap",
    cell: (plan) => <span className="font-medium text-ink">{formatMoney(plan.price, plan.currency)}</span>,
  },
  { key: "length", header: "Length", align: "right", className: "whitespace-nowrap", cell: (plan) => plural(plan.durationDays, "day") },
  { key: "books", header: "Books", align: "right", cell: (plan) => plan.maxBooksAllowed },
  { key: "days", header: "Days each", align: "right", className: "whitespace-nowrap", cell: (plan) => plan.maxDaysPerBook },
  {
    key: "order",
    header: "Order",
    align: "right",
    cell: (plan) => <span className="text-muted">{plan.displayOrder ?? "—"}</span>,
  },
  {
    key: "status",
    header: "Status",
    cell: (plan) => (
      <div className="flex max-w-88 flex-wrap gap-1.5">
        <Badge tone={plan.active ? "ok" : "neutral"}>{plan.active ? "Active" : "Not active"}</Badge>
        {plan.featured && <Badge tone="accent">Featured</Badge>}
        {plan.badgeText && (
          <Badge className="max-w-40">
            <span className="min-w-0 truncate" title={plan.badgeText}>
              {plan.badgeText}
            </span>
          </Badge>
        )}
      </div>
    ),
  },
];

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
      <DataTable
        query={query}
        caption="Plans, in the order members see them"
        className="relative"
        columns={columns}
        minWidth="min-w-[920px]"
        noun={["plan", "plans"]}
        empty={{
          title: "No plans yet",
          description: "Members need a plan before they can borrow.",
          action: <Button onClick={create}>New plan</Button>,
        }}
        onPageChange={(p) => list.goTo(p)}
        actions={(plan) => (
          <>
            <Button size="xs" variant="secondary" aria-label={`Edit ${plan.name}`} onClick={() => setEditing({ plan, nextOrder })}>
              Edit
            </Button>
            <Button size="xs" variant="quiet-danger" aria-label={`Delete ${plan.name}`} onClick={() => setDeleting(plan)}>
              Delete
            </Button>
          </>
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
