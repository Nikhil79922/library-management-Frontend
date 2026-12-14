"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Switch, Textarea } from "@/components/ui/field";
import { ApiError, errorMessage } from "@/lib/api/client";
import { plansApi } from "@/lib/api/endpoints";
import type { SubscriptionPlan } from "@/lib/api/types";
import { applyFieldErrors } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { PLAN_FIELDS, planDefaults, planSchema, toPlanRequest, type PlanFormValues } from "./schema";

export type PlanDialogState = { plan: SubscriptionPlan | null; nextOrder: number } | null;

export function PlanDialog({ state, onClose }: { state: PlanDialogState; onClose: () => void }) {
  return (
    <Dialog open={state !== null} onOpenChange={(o) => !o && onClose()}>
      {state && (
        <DialogContent
          title={state.plan ? "Edit plan" : "New plan"}
          description={
            state.plan ? "Members who already have this plan keep the price and limits they bought it with." : "A membership that members can buy."
          }
          className="max-w-2xl"
        >
          <PlanForm key={state.plan?.id ?? "new"} state={state} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function PlanForm({ state, onDone }: { state: NonNullable<PlanDialogState>; onDone: () => void }) {
  const { plan, nextOrder } = state;
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState, setError, setValue, control } = useForm<PlanFormValues>({
    resolver: zodResolver(planSchema),
    defaultValues: planDefaults(plan, nextOrder),
  });
  const [active, featured] = useWatch({ control, name: ["active", "featured"] });
  const errors = formState.errors;
  const number = { valueAsNumber: true } as const;

  const save = useMutation({
    mutationFn: (v: PlanFormValues) => (plan ? plansApi.update(plan.id, toPlanRequest(v)) : plansApi.create(toPlanRequest(v))),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.plans });
      toast.success(plan ? "Plan saved" : "Plan created", { description: saved.name });
      onDone();
    },
    onError: (err) => {
      // The only duplicate the API checks for, reported without naming the field.
      if (err instanceof ApiError && err.status === 409) {
        setError("planCode", { type: "server", message: "Another plan already uses this code" }, { shouldFocus: true });
      } else if (!applyFieldErrors(err, setError, PLAN_FIELDS)) {
        setFormError(errorMessage(err));
      }
    },
  });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) => {
        setFormError(null);
        save.mutate(v);
      })}
    >
      <FormError message={formError} />
      {/* Two columns from sm: what the plan is, then what it costs, how long it lasts and what it lends. */}
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <Field label="Name" error={errors.name?.message}>
          <Input autoFocus {...register("name")} />
        </Field>
        <Field label="Plan code" error={errors.planCode?.message}>
          <Input autoComplete="off" spellCheck={false} className="font-mono" {...register("planCode")} />
        </Field>
        <Field label="Description" error={errors.description?.message} className="sm:col-span-2">
          <Textarea rows={3} className="min-h-20" {...register("description")} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-rule pt-5">
        <Field label="Price" error={errors.price?.message}>
          <Input type="number" min={0} step="0.01" inputMode="decimal" className="tnum" {...register("price", number)} />
        </Field>
        <Field label="Currency" error={errors.currency?.message}>
          <Input
            maxLength={3}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="uppercase"
            {...register("currency", { setValueAs: (v: string) => v.toUpperCase() })}
          />
        </Field>
        <Field label="Length in days" error={errors.durationDays?.message}>
          <Input type="number" min={1} inputMode="numeric" className="tnum" {...register("durationDays", number)} />
        </Field>
        <Field label="Display order" error={errors.displayOrder?.message} hint="Lower comes first">
          <Input type="number" min={0} inputMode="numeric" className="tnum" {...register("displayOrder", number)} />
        </Field>
        <Field label="Books at a time" error={errors.maxBooksAllowed?.message}>
          <Input type="number" min={1} inputMode="numeric" className="tnum" {...register("maxBooksAllowed", number)} />
        </Field>
        <Field label="Days per book" error={errors.maxDaysPerBook?.message}>
          <Input type="number" min={1} inputMode="numeric" className="tnum" {...register("maxDaysPerBook", number)} />
        </Field>
      </div>
      <div className="space-y-5 border-t border-rule pt-5">
        <Field label="Badge" optional error={errors.badgeText?.message} hint="A short label on the plan, such as “Most popular”">
          <Input {...register("badgeText")} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-rule bg-sunk/50 p-3.5">
            <Switch
              checked={active}
              onChange={(v) => setValue("active", v, { shouldDirty: true })}
              label="Active"
              description="Members can only buy active plans."
            />
          </div>
          <div className="rounded-md border border-rule bg-sunk/50 p-3.5">
            <Switch
              checked={featured}
              onChange={(v) => setValue("featured", v, { shouldDirty: true })}
              label="Featured"
              description="Marks this plan out from the others."
            />
          </div>
        </div>
        <Field
          label="Admin notes"
          optional
          error={errors.adminNotes?.message}
          hint={
            plan
              ? "Saving replaces any notes this plan already has, and they can’t be shown here. Leave this empty and they’re erased."
              : "Members don’t see these. Once saved, they can’t be read back here."
          }
        >
          <Textarea rows={2} className="min-h-20" {...register("adminNotes")} />
        </Field>
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-rule pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {plan ? "Save plan" : "Create plan"}
        </Button>
      </div>
    </form>
  );
}
