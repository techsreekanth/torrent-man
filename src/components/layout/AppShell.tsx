import type { ReactNode } from "react";
import { Download } from "lucide-react";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background text-foreground flex h-screen flex-col">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Download className="size-5" aria-hidden="true" />
        <h1 className="text-base font-semibold">Torrent Man</h1>
      </header>
      <main className="flex-1 overflow-auto p-6">{children}</main>
    </div>
  );
}
