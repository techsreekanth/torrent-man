import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  badge?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  badge,
  actions,
  footer,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex w-full max-w-md flex-col items-center justify-center px-6 py-12 text-center",
        className,
      )}
    >
      <div className="border-border bg-surface-subtle mb-3.5 flex size-10 items-center justify-center rounded-lg border">
        <Icon className="text-muted-foreground size-5 stroke-[1.75]" aria-hidden="true" />
      </div>

      {badge ? <div className="mb-2">{badge}</div> : null}

      <h2 className="text-foreground text-sm font-semibold tracking-tight">{title}</h2>
      <p className="tf-caption mt-1.5 max-w-sm leading-relaxed">{description}</p>

      {actions ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{actions}</div>
      ) : null}

      {footer ? <div className="mt-6">{footer}</div> : null}
    </div>
  );
}
