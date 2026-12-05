import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

import { Separator } from "@/components/ui/separator";
import { formatSpeed } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GlobalStatistics, TorrentEngineStatus } from "@/services/ipc";

interface StatusBarProps {
  leftSlot: ReactNode;
  engine: TorrentEngineStatus | null;
  global: GlobalStatistics | null;
  torrentCountFallback: number;
}

function getEngineLabel(engine: TorrentEngineStatus | null): {
  text: string;
  dotClass: string;
  title?: string;
} {
  if (!engine || engine.state === "initialising") {
    return {
      text: "Engine initialising",
      dotClass: "bg-status-warning animate-pulse",
    };
  }
  if (engine.state === "ready") {
    const portPart = engine.listenPort !== null ? `Port ${engine.listenPort.toString()}` : null;
    const dhtPart = engine.dhtEnabled ? "DHT on" : "DHT off";
    return {
      text: "Engine ready",
      dotClass: "bg-status-success",
      title: portPart ? `${portPart} · ${dhtPart}` : dhtPart,
    };
  }
  if (engine.state === "failed") {
    return {
      text: "Engine failed",
      dotClass: "bg-status-danger",
      title: engine.error ?? "Engine startup failed",
    };
  }
  return {
    text: "Engine stopped",
    dotClass: "bg-muted-foreground",
  };
}

export function StatusBar({ leftSlot, engine, global, torrentCountFallback }: StatusBarProps) {
  const engineInfo = getEngineLabel(engine);
  const isReady = engine?.state === "ready";
  const totalCount = global?.torrentCount ?? engine?.torrentCount ?? torrentCountFallback;
  const activeCount = global?.activeTorrentCount ?? 0;
  const downSpeed = isReady ? formatSpeed(global?.downloadSpeedBytesPerSec ?? 0) : "—";
  const upSpeed = isReady ? formatSpeed(global?.uploadSpeedBytesPerSec ?? 0) : "—";

  return (
    <footer
      aria-label="Application status bar"
      className="border-border bg-surface-subtle text-muted-foreground flex h-7 shrink-0 items-center justify-between gap-4 border-t px-3 text-[11px] select-none"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {leftSlot}
        <Separator orientation="vertical" className="h-3" />
        <span className="inline-flex shrink-0 items-center gap-1.5" title={engineInfo.title}>
          <span className={cn("size-1.5 rounded-full", engineInfo.dotClass)} aria-hidden="true" />
          <span className="text-foreground/85 font-medium">{engineInfo.text}</span>
        </span>
      </div>

      <div className="tf-mono-meta flex shrink-0 items-center gap-3">
        <span>
          {totalCount} {totalCount === 1 ? "torrent" : "torrents"}
        </span>
        <Separator orientation="vertical" className="h-3" />
        <span>{activeCount} active</span>
        <Separator orientation="vertical" className="h-3" />
        <span
          className="inline-flex min-w-[78px] items-center justify-end gap-1"
          title="Aggregate download speed"
          aria-label={`Download speed ${downSpeed}`}
        >
          <ArrowDown className="size-3 shrink-0" aria-hidden="true" />
          {downSpeed}
        </span>
        <span
          className="inline-flex min-w-[78px] items-center justify-end gap-1"
          title="Aggregate upload speed"
          aria-label={`Upload speed ${upSpeed}`}
        >
          <ArrowUp className="size-3 shrink-0" aria-hidden="true" />
          {upSpeed}
        </span>
      </div>
    </footer>
  );
}
