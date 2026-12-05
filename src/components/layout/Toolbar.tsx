import type { RefObject } from "react";
import { FilePlus2, Link2, Monitor, Moon, Pause, Play, Search, Sun, Trash2, X } from "lucide-react";

import { Kbd } from "@/components/states/Kbd";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ResolvedTheme, ThemePreference } from "@/lib/theme";

interface ToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onClearSearch: () => void;
  isSearchDisabled: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  onCycleTheme: () => void;
}

interface DisabledActionProps {
  label: string;
  compactLabel?: boolean;
  tooltip: string;
  icon: typeof FilePlus2;
}

function DisabledToolbarButton({
  label,
  compactLabel = false,
  tooltip,
  icon: Icon,
}: DisabledActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex" tabIndex={-1}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled
            aria-label={label}
            className="h-7 gap-1.5 rounded-md px-2 text-xs font-medium"
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span className={compactLabel ? "hidden lg:inline" : undefined}>{label}</span>
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

const THEME_LABELS: Record<ThemePreference, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

export function Toolbar({
  searchQuery,
  onSearchChange,
  onClearSearch,
  isSearchDisabled,
  searchInputRef,
  theme,
  resolvedTheme,
  onCycleTheme,
}: ToolbarProps) {
  const ThemeIcon = theme === "system" ? Monitor : resolvedTheme === "dark" ? Moon : Sun;

  return (
    <header className="border-border bg-background flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3.5">
      <div
        role="toolbar"
        aria-label="Torrent actions"
        className="flex min-w-0 items-center gap-1.5"
      >
        <DisabledToolbarButton
          label="Add Torrent"
          icon={FilePlus2}
          tooltip="Add .torrent file — available in Phase 2"
        />
        <DisabledToolbarButton
          label="Add Magnet Link"
          icon={Link2}
          tooltip="Add magnet link — available in Phase 2"
        />

        <Separator orientation="vertical" className="mx-1 h-4" />

        <DisabledToolbarButton
          label="Start"
          compactLabel
          icon={Play}
          tooltip="Start selected torrent — no active torrents"
        />
        <DisabledToolbarButton
          label="Pause"
          compactLabel
          icon={Pause}
          tooltip="Pause selected torrent — no active torrents"
        />
        <DisabledToolbarButton
          label="Remove"
          compactLabel
          icon={Trash2}
          tooltip="Remove selected torrent — no active torrents"
        />
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="relative w-44 sm:w-52 lg:w-60">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            disabled={isSearchDisabled}
            onChange={(event) => {
              onSearchChange(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                if (searchQuery.length > 0) {
                  event.stopPropagation();
                  onClearSearch();
                } else {
                  event.currentTarget.blur();
                }
              }
            }}
            placeholder={isSearchDisabled ? "Search unavailable in Settings" : "Search torrents…"}
            aria-label="Search torrents"
            className="bg-surface-subtle h-7 rounded-md pr-9 pl-7 text-xs md:text-xs [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery.length > 0 && !isSearchDisabled ? (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/60 absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 outline-none focus-visible:ring-2"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          ) : !isSearchDisabled ? (
            <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2">
              <Kbd>/</Kbd>
            </span>
          ) : null}
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onCycleTheme}
              aria-label={`Theme: ${THEME_LABELS[theme]}. Click to switch theme.`}
              className="text-muted-foreground hover:text-foreground h-7 w-7 rounded-md"
            >
              <ThemeIcon className="size-3.5" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Theme: {THEME_LABELS[theme]} (click to cycle)
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
