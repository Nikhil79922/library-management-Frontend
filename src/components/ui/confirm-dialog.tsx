"use client";

import { useState } from "react";
import { Dialog, DialogContent } from "./dialog";
import { Button } from "./button";
import { Field, Input } from "./field";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  tone?: "danger" | "primary";
  /** When set, the user must type this exact text to enable the confirm button. */
  confirmText?: string;
  loading?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = "danger",
  confirmText,
  loading,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  // Clear the typed text when the dialog opens, not when it closes, so the field doesn't empty
  // mid exit animation and stale text never carries over if the parent closed it.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setTyped("");
  }
  const blocked = confirmText !== undefined && typed.trim() !== confirmText;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title}>
        <div className="space-y-5">
          <div className="text-sm leading-relaxed text-ink-soft">{description}</div>
          {confirmText !== undefined && (
            <Field label={<>Type <span className="font-semibold text-ink tnum">{confirmText}</span> to confirm</>}>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
            </Field>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant={tone === "danger" ? "danger" : "primary"}
              disabled={blocked}
              loading={loading}
              onClick={onConfirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
