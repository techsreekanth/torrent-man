import { create } from "zustand";

import { ipc, toIpcError, type HealthInfo, type IpcError } from "@/services/ipc";

export type HealthState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; info: HealthInfo }
  | { status: "error"; error: IpcError };

interface AppStore {
  health: HealthState;
  checkHealth: () => Promise<void>;
}

export const useAppStore = create<AppStore>()((set) => ({
  health: { status: "idle" },
  checkHealth: async () => {
    set({ health: { status: "loading" } });
    try {
      set({ health: { status: "ok", info: await ipc.healthCheck() } });
    } catch (error) {
      set({ health: { status: "error", error: toIpcError(error) } });
    }
  },
}));
