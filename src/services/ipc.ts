/**
 * The only module allowed to call Tauri `invoke`. Everything else imports the
 * typed functions exported here. Types mirror the Rust structs; the contract is
 * documented in docs/IPC_CONTRACT.md and all three must change together.
 */
import { invoke } from "@tauri-apps/api/core";

/** Mirrors `HealthInfo` in src-tauri/src/commands/health.rs. */
export interface HealthInfo {
  appVersion: string;
  os: string;
  arch: string;
}

/** Mirrors the serialized `AppError` in src-tauri/src/error.rs. */
export interface IpcErrorPayload {
  code: string;
  message: string;
}

/** Every failed command rejects with this, whatever the backend actually threw. */
export class IpcError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "IpcError";
    this.code = code;
  }
}

/** Command name -> argument and result types. Add new commands here first. */
interface Commands {
  health_check: { args: undefined; result: HealthInfo };
}

function isErrorPayload(value: unknown): value is IpcErrorPayload {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.code === "string" && typeof v.message === "string";
}

export function toIpcError(error: unknown): IpcError {
  if (error instanceof IpcError) return error;
  if (isErrorPayload(error)) return new IpcError(error.code, error.message);
  return new IpcError("UNKNOWN", error instanceof Error ? error.message : String(error));
}

async function call<K extends keyof Commands>(
  command: K,
  args?: Commands[K]["args"],
): Promise<Commands[K]["result"]> {
  try {
    return await invoke<Commands[K]["result"]>(command, args);
  } catch (error) {
    throw toIpcError(error);
  }
}

export const ipc = {
  healthCheck: () => call("health_check"),
};
