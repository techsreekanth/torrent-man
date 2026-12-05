import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

import { Separator } from "@/components/ui/separator";

interface StatusBarProps {
  leftSlot: ReactNode;
}

export function StatusBar({ leftSlot }: StatusBarProps) {
  return (
    <footer
      aria-label="Application status bar"
      className="border-border bg-surface-subtle text-muted-foreground flex h-7 shrink-0 items-center justify-between gap-4 border-t px-3 text-[11px] select-none"
    >
      <div className="flex min-w-0 items-center gap-2">{leftSlot}</div>

      <div className="tf-mono-meta flex shrink-0 items-center gap-3">
        <span>0 active</span>
        <Separator orientation="vertical" className="h-3" />
        <span
          className="inline-flex items-center gap-1"
          title="Download speed (Phase 2)"
          aria-label="Download speed 0 B/s"
        >
          <ArrowDown className="size-3" aria-hidden="true" />0 B/s
        </span>
        <span
          className="inline-flex items-center gap-1"
          title="Upload speed (Phase 2)"
          aria-label="Upload speed 0 B/s"
        >
          <ArrowUp className="size-3" aria-hidden="true" />0 B/s
        </span>
      </div>
    </footer>
  );
}
