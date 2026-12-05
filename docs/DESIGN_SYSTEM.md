# Design System — TorrentFlow

This document defines the Phase 1 frontend design foundation for **TorrentFlow** (repository `torrent_man`). All tokens, typography utilities, layout primitives, and state components live in `src/` and follow a minimalist, macOS-native desktop aesthetic inspired by Linear, Raycast, and native macOS utilities.

> **Note on naming:** The frontend UI and design system use the **TorrentFlow** product name, while `src-tauri/tauri.conf.json` retains `Torrent Man` because Rust/Tauri configuration files were kept untouched in this task.

---

## 1. Design Principles

- **Desktop-first density:** Compact, scannable spacing sized for an `1100×720` default window down to `800×560` minimum (`src-tauri/tauri.conf.json`).
- **Neutral surface hierarchy:** Monochrome grayscale surfaces in `oklch` separated by crisp `1px` hairline borders (`--border`, `--border-subtle`), avoiding heavy drop shadows, glossy gradients, or oversized rounded cards.
- **Restrained blue accent:** A single cobalt blue accent (`--primary`, `--accent-subtle`, `--accent-text`, `--ring`) reserved for active navigation indicators, selected controls, and keyboard focus rings.
- **Honest states:** Unimplemented torrent actions and future settings are rendered as disabled controls with clear `"Phase 2"` / `"Phase 4"` / `"Phase 5"` labels—never fabricated progress or fake data.
- **Zero remote assets:** Uses bundled `@fontsource-variable/geist` and `lucide-react` icons, compliant with the strict Tauri CSP.

---

## 2. Color Tokens (`src/index.css`)

All colors are defined in `oklch` for `:root` (light mode) and `.dark` (dark mode), mapped into Tailwind CSS v4 via `@theme inline`.

### Surface & Border Tokens

| Token                | Light (`:root`)          | Dark (`.dark`)           | Usage                                       |
| -------------------- | ------------------------ | ------------------------ | ------------------------------------------- |
| `--background`       | `oklch(0.992 0.002 260)` | `oklch(0.145 0.005 260)` | Main workspace canvas & toolbar             |
| `--surface-subtle`   | `oklch(0.972 0.003 260)` | `oklch(0.168 0.005 260)` | Status bar, table header strip, inset wells |
| `--surface-elevated` | `oklch(1 0 0)`           | `oklch(0.19 0.006 260)`  | Popovers and elevated surfaces              |
| `--card`             | `oklch(1 0 0)`           | `oklch(0.175 0.006 260)` | Settings sections & diagnostic cards        |
| `--sidebar`          | `oklch(0.968 0.003 260)` | `oklch(0.125 0.005 260)` | Left navigation rail                        |
| `--border`           | `oklch(0.905 0.004 260)` | `oklch(1 0 0 / 10%)`     | Primary structural hairlines                |
| `--border-subtle`    | `oklch(0.938 0.003 260)` | `oklch(1 0 0 / 6%)`      | Internal section dividers                   |

### Text & Accent Tokens

| Token                  | Light (`:root`)          | Dark (`.dark`)           | Usage                                         |
| ---------------------- | ------------------------ | ------------------------ | --------------------------------------------- |
| `--foreground`         | `oklch(0.165 0.006 260)` | `oklch(0.945 0.004 260)` | Primary labels and headings                   |
| `--muted-foreground`   | `oklch(0.46 0.01 260)`   | `oklch(0.665 0.01 260)`  | Secondary descriptions and metadata           |
| `--primary`            | `oklch(0.515 0.17 258)`  | `oklch(0.54 0.17 256)`   | Primary actions & active left indicator       |
| `--primary-foreground` | `oklch(0.99 0 0)`        | `oklch(0.985 0 0)`       | Text on primary accent fills                  |
| `--accent-subtle`      | `oklch(0.945 0.028 258)` | `oklch(0.24 0.045 256)`  | Subtle blue tint for active selections/badges |
| `--accent-text`        | `oklch(0.45 0.165 258)`  | `oklch(0.73 0.145 255)`  | Blue icons/text on neutral backgrounds        |
| `--ring`               | `oklch(0.56 0.165 258)`  | `oklch(0.64 0.16 256)`   | Keyboard `focus-visible` outlines             |

### Semantic Status Tokens

| Token                                          | Usage                                       |
| ---------------------------------------------- | ------------------------------------------- |
| `--status-success` / `--status-success-subtle` | Connected backend indicator & healthy badge |
| `--status-warning` / `--status-warning-subtle` | Degraded or warning states                  |
| `--status-danger` / `--status-danger-subtle`   | Backend/IPC error banners and alerts        |

---

## 3. Theme Configuration (`src/lib/theme.ts`, `src/stores/uiStore.ts`)

- Supported preferences: `"system"` (default), `"light"`, `"dark"`.
- Persistence key: `localStorage` (`torrentflow.theme`).
- CSP-safe initialization: `public/theme-init.js` is a blocking same-origin script (allowed by `default-src 'self'`) that sets `.dark` before first paint. `src/main.tsx` applies the same preference again before React mounts. There is no inline script. `color-scheme` follows the `.dark` class from `src/index.css`.
- Live system sync: `App.tsx` subscribes to `window.matchMedia("(prefers-color-scheme: dark)")` via `subscribeToSystemTheme` and updates `.dark` on `<html>` and `color-scheme` automatically when set to `"system"`.
- Users can switch themes via the toolbar quick-cycle button (`Toolbar.tsx`) or the Settings Appearance selector (`SettingsView.tsx`).

---

## 4. Typography & Spacing Conventions

### Fonts

- **UI Sans (`--font-sans`):** `"Geist Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` with optical/tabular refinements (`cv02`, `cv03`, `cv04`, `cv11`).
- **Technical Mono (`--font-mono`):** `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Monaco, Consolas, monospace` with `tabular-nums` for counts, versions, speeds, and shortcuts.

### Utility Classes (`src/index.css`)

| Class                 | Styling                                                                     | Usage                                   |
| --------------------- | --------------------------------------------------------------------------- | --------------------------------------- |
| `.tf-heading-page`    | `text-sm font-semibold tracking-tight text-foreground`                      | Active view header title                |
| `.tf-heading-section` | `text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground` | Sidebar & Settings group headers        |
| `.tf-body-compact`    | `text-[13px] leading-5 text-foreground`                                     | Standard desktop body rows              |
| `.tf-caption`         | `text-xs leading-4 text-muted-foreground`                                   | Helper text & secondary labels          |
| `.tf-mono-meta`       | `font-mono text-[11px] tracking-tight tabular-nums`                         | Counts, version, OS/arch, speed metrics |

### Layout Dimensions & Radii

- Base radius `--radius: 0.5rem` (`8px`); controls use `rounded-md` (`~6.4px`), keycaps use `rounded-[4px]`.
- **Sidebar (`Sidebar.tsx`):** `220px` fixed width (`w-[220px]`), `30px` row height (`h-[30px]`).
- **Top Toolbar (`Toolbar.tsx`):** `48px` height (`h-12`), `28px` (`h-7`) compact buttons and search field.
- **Bottom Status Bar (`StatusBar.tsx`):** `28px` height (`h-7`).

---

## 5. Layout Shell & Navigation

The application uses a fixed-viewport 3-zone desktop frame (`AppShell.tsx`):

1. **Left Sidebar (`src/components/layout/Sidebar.tsx`)**
   - Brand header (`TorrentFlow`, `Phase 1` tag).
   - **Library** group: `All Torrents`, `Downloading`, `Completed`, `Seeding`, `Paused`, `Failed` (each displaying `0` count in Phase 1).
   - **System** group: `Settings`.
2. **Main Toolbar (`src/components/layout/Toolbar.tsx`)**
   - Action buttons: `Add Torrent`, `Add Magnet Link`, `Start`, `Pause`, `Remove` (all disabled in Phase 1 with explanatory tooltips).
   - `Search` input (`Search torrents…`, `/` shortcut badge, clear button, disabled when viewing Settings).
   - Theme cycle icon button (`System` / `Light` / `Dark`).
3. **Main Content Area**
   - `TorrentDashboard.tsx`: Section header bar, error banner (if backend health check fails), column preview strip (`Name`, `Size`, `Progress`, `Status`, `Speed`, `ETA`), and centered `EmptyState`.
   - `SettingsView.tsx`: Functional Appearance selector, live `HealthStatus` diagnostics, Phase 4/5 disabled placeholders, and Keyboard Shortcuts reference.
4. **Bottom Status Bar (`src/components/layout/StatusBar.tsx`)**
   - Left: `HealthIndicator.tsx` displaying live Rust `health_check` status (`Backend connected · v{appVersion} · {os} · {arch}`, loading spinner, or error with Retry button).
   - Right: Zero-state transfer telemetry (`0 active`, `↓ 0 B/s`, `↑ 0 B/s`).

---

## 6. Reusable State & UI Primitives

- **shadcn/ui primitives (`src/components/ui/`):** `Button`, `Input`, `Badge`, `Separator`, `Tooltip` (generated via `shadcn` CLI using `radix-nova` preset).
- **State components (`src/components/states/`):**
  - `LoadingState.tsx`: Inline `compact` or centered panel spinner with `role="status"` and `aria-live="polite"`.
  - `EmptyState.tsx`: Centered icon tile, optional badge, title, description, action buttons, and footer hint.
  - `ErrorState.tsx`: Compact banner or panel alert (`role="alert"`) with optional error code `Badge` and retry action.
  - `Kbd.tsx`: Monospace keyboard shortcut cap.

---

## 7. Accessibility & Keyboard Navigation

- **Landmarks & Skip Link:** Skip-to-content anchor (`#main-content`), `<aside>`, `<header>` with `role="toolbar"`, `<nav>`, `<main>`, and `<footer>`.
- **Focus management:** Visible `focus-visible:ring-2` indicators on all interactive controls; `prefers-reduced-motion: reduce` disables animations/transitions.
- **Shortcuts:**
  - `1`–`6`: Switch between `All Torrents`, `Downloading`, `Completed`, `Seeding`, `Paused`, `Failed`.
  - `7` or `⌘,` / `Ctrl+,`: Open `Settings`.
  - `/`: Focus the toolbar search box (when not in Settings or an editable field).
  - `Esc`: Clear non-empty search or blur search input.
  - `↑` / `↓` / `Home` / `End`: Move keyboard focus across sidebar navigation items.
