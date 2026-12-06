"use client";

import DashboardSidebar from "./DashboardSidebar";

type AppShellProps = {
  children: React.ReactNode;
};

const AppShell = ({children}: AppShellProps) => {
  return (
    <div className="mt-atmosphere relative min-h-screen text-[var(--mt-ink)]">
      <div className="relative z-10 flex min-h-screen flex-col lg:flex-row">
        <DashboardSidebar />

        <div className="flex min-w-0 flex-1 flex-col pb-[calc(5.75rem+env(safe-area-inset-bottom))] lg:pb-0">
          <main className="mt-stage relative flex min-h-0 flex-1 flex-col lg:min-h-screen lg:border-l lg:border-[var(--mt-line)]">
            <div className="relative z-[1] flex min-h-full flex-1 flex-col">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export default AppShell;
