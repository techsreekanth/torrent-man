# IPC contract

The complete list of commands the frontend can call. Three places must always agree:

1. the Rust command and its types in `src-tauri/src/commands/`
2. the TypeScript mirror in `src/services/ipc.ts`
3. this document

## Conventions

- Command names are `snake_case` (Rust function names). TypeScript wrappers are `camelCase`
  on the `ipc` object.
- JSON field names are `camelCase`.
- Every command resolves with its result or rejects with an error object.
- Frontend code calls `ipc.someCommand()`; it never calls `invoke` directly.

## Error format

Every rejected command returns:

```json
{ "code": "IO", "message": "I/O error: disk full" }
```

`ipc.ts` turns this into an `IpcError` (`error.code`, `error.message`).

| Code       | Meaning                                                                      | Source          |
| ---------- | ---------------------------------------------------------------------------- | --------------- |
| `IO`       | A file or OS operation failed                                                | Rust `AppError` |
| `INTERNAL` | Unexpected backend failure                                                   | Rust `AppError` |
| `UNKNOWN`  | The rejection was not in the format above (for example the backend panicked) | `ipc.ts` only   |

Codes are stable. Messages are for display and logs and may change.

## Commands

### `health_check`

Confirms the backend is running and reports what it runs on.

- **TypeScript:** `ipc.healthCheck(): Promise<HealthInfo>`
- **Arguments:** none
- **Result:**

  | Field        | Type   | Example     | Notes                         |
  | ------------ | ------ | ----------- | ----------------------------- |
  | `appVersion` | string | `"0.1.0"`   | Version from `Cargo.toml`     |
  | `os`         | string | `"macos"`   | Rust `std::env::consts::OS`   |
  | `arch`       | string | `"aarch64"` | Rust `std::env::consts::ARCH` |

- **Errors:** none expected.

## Events

None yet. Backend-to-frontend events (for example download progress) will be listed here
when a phase adds them.

## Adding a command

1. Write the function in `src-tauri/src/commands/<feature>.rs`, returning `AppResult<T>`.
2. Register it in `generate_handler!` in `src-tauri/src/lib.rs`.
3. Add it to the `Commands` interface and the `ipc` object in `src/services/ipc.ts`.
4. Document it here.
5. Add a Rust unit test and a Vitest test.
