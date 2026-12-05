import { useRef, type KeyboardEvent } from "react";
import { FolderOpen, Monitor, Moon, Sun } from "lucide-react";

import { Kbd } from "@/components/states/Kbd";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HealthStatus } from "@/features/health/HealthStatus";
import type { ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/uiStore";

const THEME_OPTIONS: readonly {
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}[] = [
  {
    value: "system",
    label: "System",
    description: "Match macOS appearance",
    icon: Monitor,
  },
  {
    value: "light",
    label: "Light",
    description: "Bright neutral canvas",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Low-glare graphite",
    icon: Moon,
  },
];

const SHORTCUTS: readonly { keys: string; label: string }[] = [
  { keys: "1 – 6", label: "Switch torrent filter" },
  { keys: "/", label: "Focus torrent search" },
  { keys: "7 / ⌘ ,", label: "Open Settings" },
  { keys: "↑ / ↓", label: "Navigate sidebar items" },
  { keys: "Esc", label: "Clear or blur search" },
];

export function SettingsView() {
  const theme = useUiStore((s) => s.theme);
  const resolvedTheme = useUiStore((s) => s.resolvedTheme);
  const setTheme = useUiStore((s) => s.setTheme);
  const themeButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function moveTheme(nextIndex: number) {
    const next = THEME_OPTIONS[nextIndex];
    if (!next) return;
    setTheme(next.value);
    themeButtonRefs.current[nextIndex]?.focus();
  }

  function handleThemeKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % THEME_OPTIONS.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = THEME_OPTIONS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    moveTheme(nextIndex);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-6 py-6">
      <div className="border-border-subtle border-b pb-4">
        <h2 className="text-foreground text-base font-semibold tracking-tight">Settings</h2>
        <p className="tf-caption mt-1">
          Configure appearance, verify backend diagnostics, and preview upcoming preferences.
        </p>
      </div>

      {/* Appearance — live in Phase 1 */}
      <section aria-labelledby="appearance-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 id="appearance-heading" className="tf-heading-section">
            Appearance
          </h3>
          <span className="tf-caption">
            Active: <span className="text-foreground font-medium capitalize">{resolvedTheme}</span>
          </span>
        </div>

        <div className="border-border bg-card rounded-lg border p-4">
          <div className="mb-3">
            <p className="text-foreground text-[13px] font-medium">Theme</p>
            <p className="tf-caption mt-0.5">
              Switch between light, dark, or follow your macOS system setting.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Theme preference"
            className="grid grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {THEME_OPTIONS.map((option, index) => {
              const Icon = option.icon;
              const isSelected = theme === option.value;

              return (
                <button
                  key={option.value}
                  ref={(element) => {
                    themeButtonRefs.current[index] = element;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => {
                    setTheme(option.value);
                  }}
                  onKeyDown={(event) => {
                    handleThemeKeyDown(event, index);
                  }}
                  className={cn(
                    "flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors outline-none",
                    "focus-visible:ring-ring/60 focus-visible:ring-2",
                    isSelected
                      ? "border-primary/50 bg-accent-subtle/60 text-foreground"
                      : "border-border bg-surface-subtle/40 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <Icon
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      isSelected ? "text-accent-text" : "text-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="text-foreground block text-[13px] font-medium">
                      {option.label}
                    </span>
                    <span className="tf-caption block">{option.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Engine & Diagnostics — live Rust IPC health check */}
      <section aria-labelledby="diagnostics-heading" className="space-y-2.5">
        <h3 id="diagnostics-heading" className="tf-heading-section">
          Engine &amp; Diagnostics
        </h3>
        <HealthStatus />
      </section>

      {/* Downloads & Storage — Phase 4 placeholder */}
      <section aria-labelledby="storage-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 id="storage-heading" className="tf-heading-section">
            Downloads &amp; Storage
          </h3>
          <Badge variant="secondary" className="text-muted-foreground text-[10px] font-normal">
            Planned · Phase 4
          </Badge>
        </div>

        <div className="border-border bg-card divide-border-subtle divide-y rounded-lg border opacity-75">
          <div className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-foreground text-[13px] font-medium">Default download folder</p>
              <p className="tf-caption mt-0.5">
                Directory picker and persistent path storage arrive in Phase 4.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="tf-mono-meta border-border bg-surface-subtle text-muted-foreground rounded border px-2 py-1 text-[11px]">
                Not configured
              </span>
              <Button type="button" variant="outline" size="sm" disabled className="h-7 text-xs">
                <FolderOpen aria-hidden="true" />
                Choose…
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-foreground text-[13px] font-medium">
                Start transfers automatically
              </p>
              <p className="tf-caption mt-0.5">
                Begin downloading immediately after adding a torrent or magnet link.
              </p>
            </div>
            <Badge variant="outline" className="text-muted-foreground text-[11px] font-normal">
              Unavailable
            </Badge>
          </div>
        </div>
      </section>

      {/* Network & Bandwidth — Phase 5 placeholder */}
      <section aria-labelledby="network-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 id="network-heading" className="tf-heading-section">
            Network &amp; Bandwidth
          </h3>
          <Badge variant="secondary" className="text-muted-foreground text-[10px] font-normal">
            Planned · Phase 5
          </Badge>
        </div>

        <div className="border-border bg-card divide-border-subtle divide-y rounded-lg border opacity-75">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-foreground text-[13px] font-medium">Global speed limits</p>
              <p className="tf-caption mt-0.5">
                Configure maximum download and upload throughput caps.
              </p>
            </div>
            <span className="tf-mono-meta text-muted-foreground">Not configured</span>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-foreground text-[13px] font-medium">Concurrent active transfers</p>
              <p className="tf-caption mt-0.5">Queueing limits and seeding ratio rules.</p>
            </div>
            <span className="tf-mono-meta text-muted-foreground">Not configured</span>
          </div>
        </div>
      </section>

      {/* Keyboard shortcuts reference */}
      <section aria-labelledby="shortcuts-heading" className="space-y-2.5">
        <h3 id="shortcuts-heading" className="tf-heading-section">
          Keyboard Shortcuts
        </h3>

        <div className="border-border bg-card divide-border-subtle divide-y rounded-lg border">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.label} className="flex items-center justify-between px-4 py-2">
              <span className="tf-body-compact">{shortcut.label}</span>
              <Kbd className="px-1.5">{shortcut.keys}</Kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
