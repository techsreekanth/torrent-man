import type { ReactNode } from "react";

interface AppShellProps {
  sidebar: ReactNode;
  toolbar: ReactNode;
  statusBar: ReactNode;
  children: ReactNode;
}

export function AppShell({ sidebar, toolbar, statusBar, children }: AppShellProps) {
  return (
    <div className="bg-background text-foreground flex h-screen w-screen flex-col overflow-hidden">
      <a
        href="#main-content"
        className="focus:bg-primary focus:text-primary-foreground focus:ring-ring sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:px-3 focus:py-1.5 focus:text-xs focus:font-medium focus:ring-2 focus:outline-none"
      >
        Skip to main content
      </a>

      <div className="flex min-h-0 flex-1">
        {sidebar}
        <div className="flex min-w-0 flex-1 flex-col">
          {toolbar}
          <main
            id="main-content"
            tabIndex={-1}
            className="min-h-0 flex-1 overflow-y-auto focus:outline-none"
          >
            {children}
          </main>
        </div>
      </div>

      {statusBar}
    </div>
  );
}
