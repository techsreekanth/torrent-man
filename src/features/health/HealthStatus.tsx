import { CircleCheck, RefreshCw } from "lucide-react";

import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/stores/appStore";

export function HealthStatus() {
  const health = useAppStore((s) => s.health);
  const checkHealth = useAppStore((s) => s.checkHealth);

  return (
    <section aria-labelledby="health-heading" className="border-border bg-card rounded-lg border">
      <div className="border-border-subtle flex items-center justify-between border-b px-4 py-3">
        <div>
          <h3 id="health-heading" className="text-foreground text-[13px] font-semibold">
            Backend Health &amp; Runtime
          </h3>
          <p className="tf-caption mt-0.5">
            Live verification via the Rust <code className="tf-mono-meta">health_check</code> IPC
            command.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void checkHealth();
          }}
          disabled={health.status === "loading"}
          className="h-7 gap-1.5 rounded-md text-xs"
        >
          <RefreshCw
            className={health.status === "loading" ? "size-3 animate-spin" : "size-3"}
            aria-hidden="true"
          />
          Check again
        </Button>
      </div>

      <div className="p-4">
        {(health.status === "idle" || health.status === "loading") && (
          <LoadingState compact label="Contacting Rust backend…" className="py-2 text-[13px]" />
        )}

        {health.status === "ok" && (
          <div role="status" className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-foreground flex items-center gap-2 text-[13px] font-medium">
                <CircleCheck className="text-status-success size-4" aria-hidden="true" />
                Backend connected
              </p>
              <Badge
                variant="outline"
                className="border-status-success/30 bg-status-success-subtle text-status-success text-[11px]"
              >
                Healthy
              </Badge>
            </div>

            <dl className="border-border-subtle bg-surface-subtle/60 divide-border-subtle grid grid-cols-1 divide-y rounded-md border text-[13px] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-3 py-2.5">
                <dt className="tf-caption">App version</dt>
                <dd className="tf-mono-meta text-foreground mt-0.5 text-xs font-medium">
                  {health.info.appVersion}
                </dd>
              </div>
              <div className="px-3 py-2.5">
                <dt className="tf-caption">Operating system</dt>
                <dd className="tf-mono-meta text-foreground mt-0.5 text-xs font-medium">
                  {health.info.os}
                </dd>
              </div>
              <div className="px-3 py-2.5">
                <dt className="tf-caption">Architecture</dt>
                <dd className="tf-mono-meta text-foreground mt-0.5 text-xs font-medium">
                  {health.info.arch}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {health.status === "error" && (
          <ErrorState
            title="Backend unavailable"
            message={health.error.message}
            code={health.error.code}
            onRetry={() => {
              void checkHealth();
            }}
            retryLabel="Retry health check"
          />
        )}
      </div>
    </section>
  );
}
