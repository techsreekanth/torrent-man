import { useEffect } from "react";
import { CircleAlert, CircleCheck, LoaderCircle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAppStore } from "@/stores/appStore";

export function HealthStatus() {
  const health = useAppStore((s) => s.health);
  const checkHealth = useAppStore((s) => s.checkHealth);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <section aria-labelledby="health-heading" className="max-w-md rounded-lg border p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="health-heading" className="text-sm font-medium">
          Backend status
        </h2>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void checkHealth()}
          disabled={health.status === "loading"}
        >
          <RefreshCw aria-hidden="true" />
          Check again
        </Button>
      </div>

      <div role="status" className="text-sm">
        {(health.status === "idle" || health.status === "loading") && (
          <p className="text-muted-foreground flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Contacting backend…
          </p>
        )}

        {health.status === "ok" && (
          <>
            <p className="mb-2 flex items-center gap-2">
              <CircleCheck className="size-4 text-green-600" aria-hidden="true" />
              Backend connected
            </p>
            <dl className="text-muted-foreground grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt>Version</dt>
              <dd>{health.info.appVersion}</dd>
              <dt>Operating system</dt>
              <dd>{health.info.os}</dd>
              <dt>Architecture</dt>
              <dd>{health.info.arch}</dd>
            </dl>
          </>
        )}

        {health.status === "error" && (
          <p className="text-destructive flex items-center gap-2">
            <CircleAlert className="size-4" aria-hidden="true" />
            Backend unavailable: {health.error.message} ({health.error.code})
          </p>
        )}
      </div>
    </section>
  );
}
