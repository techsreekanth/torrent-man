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

// Overlapping checks (double-clicks, React Strict Mode) must not let a slower
// response overwrite a newer one. The id is compared after each await.
let healthRequestId = 0;

export const useAppStore = create<AppStore>()((set) => ({
  health: { status: "idle" },
  checkHealth: async () => {
    const requestId = ++healthRequestId;
    set({ health: { status: "loading" } });
    try {
      const info = await ipc.healthCheck();
      if (requestId !== healthRequestId) return;
      set({ health: { status: "ok", info } });
    } catch (error) {
      if (requestId !== healthRequestId) return;
      set({ health: { status: "error", error: toIpcError(error) } });
    }
  },
}));
