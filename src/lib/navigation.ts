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
  emptyTitle: "No torrents yet",
  emptyDescription:
    "Add a .torrent file or paste a magnet link from the toolbar to start downloading.",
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
      "Torrents currently fetching metadata, checking files, or downloading will appear here.",
  },
  {
    id: "completed",
    label: "Completed",
    group: "transfers",
    shortcutHint: "3",
    emptyTitle: "No completed torrents",
    emptyDescription: "Finished downloads will appear here once verification completes.",
  },
  {
    id: "seeding",
    label: "Seeding",
    group: "transfers",
    shortcutHint: "4",
    emptyTitle: "Not seeding any torrents",
    emptyDescription: "Completed torrents actively sharing pieces with peers will appear here.",
  },
  {
    id: "paused",
    label: "Paused",
    group: "transfers",
    shortcutHint: "5",
    emptyTitle: "No paused torrents",
    emptyDescription: "Torrents you pause before completion will remain organized here.",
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
