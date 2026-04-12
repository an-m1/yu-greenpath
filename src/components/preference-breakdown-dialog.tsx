"use client";

import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildPreferenceBreakdown } from "@/lib/preference-breakdown";
import { cn } from "@/lib/utils";

type PreferenceBreakdownDialogProps = {
  matchPercent: number;
  viewerPreferences: unknown;
  counterpartPreferences: unknown;
  title?: string;
  description?: string;
  triggerClassName?: string;
};

function statusStyles(status: "match" | "kind_of" | "mismatch") {
  switch (status) {
    case "match":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "kind_of":
      return "border-amber-200 bg-amber-50 text-amber-700";
    default:
      return "border-rose-200 bg-rose-50 text-rose-700";
  }
}

function statusLabel(status: "match" | "kind_of" | "mismatch") {
  switch (status) {
    case "match":
      return "Matches";
    case "kind_of":
      return "Partial";
    default:
      return "Doesn't match";
  }
}

export function PreferenceBreakdownDialog({
  matchPercent,
  viewerPreferences,
  counterpartPreferences,
  title = "Preference match breakdown",
  description = "Compare your preferences with this rider or driver before choosing them.",
  triggerClassName,
}: PreferenceBreakdownDialogProps) {
  const [open, setOpen] = useState(false);
  const items = useMemo(
    () => buildPreferenceBreakdown(viewerPreferences, counterpartPreferences),
    [counterpartPreferences, viewerPreferences]
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center justify-center rounded-full border border-transparent bg-secondary px-3 py-1 text-center text-sm font-medium text-secondary-foreground transition hover:border-primary/20 hover:bg-secondary/80",
          triggerClassName
        )}
      >
        {matchPercent}% match
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-700">Matches</span>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-700">Partial</span>
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700">Doesn't match</span>
          </div>

          <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
            {items.map((item) => (
              <div key={item.key} className="rounded-2xl border bg-muted/20 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-sm font-semibold text-foreground">{item.label}</div>
                    <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                  </div>
                  <span className={cn("rounded-full border px-2.5 py-1 text-xs font-medium", statusStyles(item.status))}>
                    {statusLabel(item.status)}
                  </span>
                </div>

                <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
                  <div className="rounded-xl border bg-background px-3 py-2">
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Your setting</div>
                    <div className="mt-1 font-medium text-foreground">{item.yourValue}</div>
                  </div>
                  <div className="rounded-xl border bg-background px-3 py-2">
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Their setting</div>
                    <div className="mt-1 font-medium text-foreground">{item.theirValue}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
