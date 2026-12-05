import { CircleAlert, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  code,
  onRetry,
  retryLabel = "Try again",
  compact = false,
  className,
}: ErrorStateProps) {
  if (compact) {
    return (
      <div
        role="alert"
        className={cn(
          "border-destructive/30 bg-status-danger-subtle flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs",
          className,
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <CircleAlert className="text-status-danger size-3.5 shrink-0" aria-hidden="true" />
          <span className="text-foreground truncate font-medium">{title}:</span>
          <span className="text-muted-foreground truncate">{message}</span>
          {code ? (
            <Badge variant="outline" className="tf-mono-meta h-4 px-1.5 text-[10px]">
              {code}
            </Badge>
          ) : null}
        </div>
        {onRetry ? (
          <Button variant="outline" size="xs" onClick={onRetry} className="shrink-0">
            <RefreshCw aria-hidden="true" />
            {retryLabel}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={cn(
        "border-destructive/25 bg-status-danger-subtle/50 flex flex-col items-center justify-center rounded-lg border px-6 py-8 text-center",
        className,
      )}
    >
      <div className="border-destructive/25 bg-background mb-3 flex size-9 items-center justify-center rounded-lg border">
        <CircleAlert className="text-status-danger size-4" aria-hidden="true" />
      </div>
      <div className="flex items-center gap-2">
        <h3 className="text-foreground text-[13px] font-semibold">{title}</h3>
        {code ? (
          <Badge variant="destructive" className="tf-mono-meta h-4 px-1.5 text-[10px]">
            {code}
          </Badge>
        ) : null}
      </div>
      <p className="tf-caption mt-1 max-w-sm">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          <RefreshCw aria-hidden="true" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
