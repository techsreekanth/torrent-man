export type SidebarSectionId =
  "all" | "downloading" | "completed" | "seeding" | "paused" | "failed" | "settings";

export type TorrentFilterId = Exclude<SidebarSectionId, "settings">;

export interface SidebarSection {
  id: SidebarSectionId;
  label: string;
  group: "transfers" | "system";
  shortcutHint: string;
  emptyTitle: string;
  emptyDescription: string;
}

const ALL_TORRENTS_SECTION: SidebarSection = {
  id: "all",
  label: "All Torrents",
  group: "transfers",
  shortcutHint: "1",
  emptyTitle: "No torrents in your workspace",
  emptyDescription:
    "TorrentFlow's Phase 1 foundation is ready. Adding .torrent files and magnet links will be enabled in Phase 2.",
};

export const SIDEBAR_SECTIONS: readonly SidebarSection[] = [
  ALL_TORRENTS_SECTION,
  {
    id: "downloading",
    label: "Downloading",
    group: "transfers",
    shortcutHint: "2",
    emptyTitle: "No active downloads",
    emptyDescription:
      "Active transfers and real-time download progress will appear here once the torrent engine is connected.",
  },
  {
    id: "completed",
    label: "Completed",
    group: "transfers",
    shortcutHint: "3",
    emptyTitle: "No completed torrents",
    emptyDescription:
      "Finished downloads verified and ready to open in Finder will be listed here.",
  },
  {
    id: "seeding",
    label: "Seeding",
    group: "transfers",
    shortcutHint: "4",
    emptyTitle: "Not seeding any torrents",
    emptyDescription:
      "Torrents currently sharing pieces with peers will be displayed in this view.",
  },
  {
    id: "paused",
    label: "Paused",
    group: "transfers",
    shortcutHint: "5",
    emptyTitle: "No paused torrents",
    emptyDescription: "Transfers paused manually or by queue limits will stay organized here.",
  },
  {
    id: "failed",
    label: "Failed",
    group: "transfers",
    shortcutHint: "6",
    emptyTitle: "No failed torrents",
    emptyDescription: "Transfers that encounter tracker, network, or disk errors will appear here.",
  },
  {
    id: "settings",
    label: "Settings",
    group: "system",
    shortcutHint: "⌘,",
    emptyTitle: "",
    emptyDescription: "",
  },
];

export function getSidebarSection(id: SidebarSectionId): SidebarSection {
  return SIDEBAR_SECTIONS.find((section) => section.id === id) ?? ALL_TORRENTS_SECTION;
}
