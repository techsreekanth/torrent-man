import type { ReactNode } from "react";
import { CircleAlert, RefreshCw } from "lucide-react";

import { LoadingState } from "@/components/states/LoadingState";
import { useAppStore } from "@/stores/appStore";

interface HealthIndicatorProps {
  onOpenDiagnostics?: () => void;
}

export function HealthIndicator({ onOpenDiagnostics }: HealthIndicatorProps) {
  const health = useAppStore((s) => s.health);
  const checkHealth = useAppStore((s) => s.checkHealth);

  let content: ReactNode;
  if (health.status === "idle" || health.status === "loading") {
    content = (
      <LoadingState
        compact
        announce={false}
        label="Checking backend…"
        className="text-[11px] [&_svg]:size-3"
      />
    );
  } else if (health.status === "error") {
    content = (
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-status-danger inline-flex min-w-0 items-center gap-1.5">
          <CircleAlert className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate font-medium">
            Backend unavailable: {health.error.message} ({health.error.code})
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            void checkHealth();
          }}
          className="border-border bg-background text-foreground hover:bg-muted focus-visible:ring-ring/60 inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors outline-none focus-visible:ring-2"
        >
          <RefreshCw className="size-2.5" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  } else {
    content = (
      <button
        type="button"
        onClick={onOpenDiagnostics}
        title="Open Engine & Diagnostics in Settings"
        className="hover:text-foreground focus-visible:ring-ring/60 inline-flex min-w-0 items-center gap-2 rounded px-1 py-0.5 transition-colors outline-none focus-visible:ring-2"
      >
        <span className="bg-status-success size-1.5 shrink-0 rounded-full" aria-hidden="true" />
        <span className="text-foreground/90 font-medium">Backend connected</span>
        <span className="tf-mono-meta text-muted-foreground truncate">
          v{health.info.appVersion} · {health.info.os} · {health.info.arch}
        </span>
      </button>
    );
  }

  return (
    <div className="min-w-0" role="status" aria-live="polite" aria-atomic="true">
      {content}
    </div>
  );
}
