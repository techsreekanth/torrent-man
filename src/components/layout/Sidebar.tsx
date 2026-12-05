import { useRef, type KeyboardEvent } from "react";
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowDownToLine,
  ArrowUpCircle,
  CheckCircle2,
  Layers,
  PauseCircle,
  Settings,
  type LucideIcon,
} from "lucide-react";

import { Separator } from "@/components/ui/separator";
import { SIDEBAR_SECTIONS, type SidebarSectionId } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const SECTION_ICONS: Record<SidebarSectionId, LucideIcon> = {
  all: Layers,
  downloading: ArrowDownCircle,
  completed: CheckCircle2,
  seeding: ArrowUpCircle,
  paused: PauseCircle,
  failed: AlertCircle,
  settings: Settings,
};

interface SidebarProps {
  activeSection: SidebarSectionId;
  onSelectSection: (section: SidebarSectionId) => void;
  counts?: Partial<Record<Exclude<SidebarSectionId, "settings">, number>>;
}

export function Sidebar({ activeSection, onSelectSection, counts = {} }: SidebarProps) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const transferSections = SIDEBAR_SECTIONS.filter((s) => s.group === "transfers");
  const systemSections = SIDEBAR_SECTIONS.filter((s) => s.group === "system");
  const orderedSections = [...transferSections, ...systemSections];

  function handleNavKeyDown(event: KeyboardEvent<HTMLElement>) {
    const currentIndex = orderedSections.findIndex(
      (section, idx) => itemRefs.current[idx] === document.activeElement && section.id.length > 0,
    );
    if (currentIndex === -1) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % orderedSections.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + orderedSections.length) % orderedSections.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = orderedSections.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      itemRefs.current[nextIndex]?.focus();
    }
  }

  function renderNavButton(sectionId: SidebarSectionId, index: number) {
    const section = SIDEBAR_SECTIONS.find((s) => s.id === sectionId);
    if (!section) return null;

    const Icon = SECTION_ICONS[section.id];
    const isActive = activeSection === section.id;
    const count = section.id !== "settings" ? (counts[section.id] ?? 0) : null;

    return (
      <li key={section.id}>
        <button
          ref={(el) => {
            itemRefs.current[index] = el;
          }}
          type="button"
          onClick={() => {
            onSelectSection(section.id);
          }}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            "group relative flex h-[30px] w-full items-center justify-between rounded-md px-2 text-[13px] transition-colors outline-none",
            "focus-visible:ring-ring/60 focus-visible:ring-2",
            isActive
              ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
              : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {isActive ? (
              <span
                aria-hidden="true"
                className="bg-primary absolute top-1.5 bottom-1.5 left-0 w-[2.5px] rounded-r-full"
              />
            ) : null}
            <Icon
              aria-hidden="true"
              className={cn(
                "size-3.5 shrink-0 transition-colors",
                isActive
                  ? "text-accent-text"
                  : "text-muted-foreground group-hover:text-sidebar-accent-foreground",
              )}
            />
            <span className="truncate">{section.label}</span>
          </span>

          {count !== null ? (
            <span
              className={cn(
                "tf-mono-meta ml-2 rounded px-1 py-0.5 text-[11px]",
                isActive ? "text-foreground/80" : "text-muted-foreground/80",
              )}
            >
              {count}
            </span>
          ) : (
            <span className="tf-mono-meta text-muted-foreground/70 ml-2 text-[10px]">
              {section.shortcutHint}
            </span>
          )}
        </button>
      </li>
    );
  }

  return (
    <aside
      aria-label="Workspace sidebar"
      className="border-sidebar-border bg-sidebar text-sidebar-foreground flex w-[220px] shrink-0 flex-col border-r select-none"
    >
      <div className="border-sidebar-border/70 flex h-12 shrink-0 items-center justify-between border-b px-3.5">
        <div className="flex items-center gap-2.5">
          <div className="border-primary/25 bg-accent-subtle text-accent-text flex size-6 items-center justify-center rounded-md border">
            <ArrowDownToLine className="size-3.5 stroke-[2.2]" aria-hidden="true" />
          </div>
          <h1 className="text-foreground text-[13px] font-semibold tracking-tight">TorrentFlow</h1>
        </div>
        <span className="tf-mono-meta border-border bg-background/70 text-muted-foreground rounded border px-1.5 py-0.5 text-[10px]">
          Phase 1
        </span>
      </div>

      <nav
        aria-label="Primary navigation"
        onKeyDown={handleNavKeyDown}
        className="flex flex-1 flex-col justify-between overflow-y-auto px-2 py-3"
      >
        <div>
          <p className="tf-heading-section px-2 pb-1.5">Library</p>
          <ul className="space-y-0.5">
            {transferSections.map((section, idx) => renderNavButton(section.id, idx))}
          </ul>
        </div>

        <div className="pt-3">
          <Separator className="bg-sidebar-border/80 mb-2.5" />
          <ul className="space-y-0.5">
            {systemSections.map((section, idx) =>
              renderNavButton(section.id, transferSections.length + idx),
            )}
          </ul>
        </div>
      </nav>
    </aside>
  );
}
