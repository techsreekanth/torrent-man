import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

interface LoadingStateProps {
  label?: string;
  description?: string;
  compact?: boolean;
  /** Set false when a parent live region already announces this state. */
  announce?: boolean;
  className?: string;
}

export function LoadingState({
  label = "Loading…",
  description,
  compact = false,
  announce = true,
  className,
}: LoadingStateProps) {
  const liveProps = announce ? { role: "status" as const, "aria-live": "polite" as const } : {};

  if (compact) {
    return (
      <div
        {...liveProps}
        className={cn("text-muted-foreground inline-flex items-center gap-2 text-xs", className)}
      >
        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div
      {...liveProps}
      className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}
    >
      <div className="border-border bg-surface-subtle mb-3 flex size-9 items-center justify-center rounded-lg border">
        <LoaderCircle className="text-muted-foreground size-4 animate-spin" aria-hidden="true" />
      </div>
      <p className="text-foreground text-[13px] font-medium">{label}</p>
      {description ? <p className="tf-caption mt-1 max-w-sm">{description}</p> : null}
    </div>
  );
}
