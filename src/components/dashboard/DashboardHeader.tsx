"use client";

import {useEffect, useId, useRef, useState} from "react";
import Link from "next/link";
import {StatusSkeleton} from "@/components/Skeleton";
import {useUser} from "@clerk/nextjs";

export type DayStatusItem = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  reason: string;
};

type DayStatus = {
  overdueCount: number;
  attentionCount: number;
  overdueItems?: DayStatusItem[];
  isLoading?: boolean;
};

type DashboardHeaderProps = {
  dayStatus?: DayStatus;
};

const DashboardHeader = ({dayStatus}: DashboardHeaderProps) => {
  const {user} = useUser();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);

  const hour = now.getHours();
  const greeting =
    hour < 12 ? "Dzień dobry" : hour < 18 ? "Cześć" : "Dobry wieczór";

  const overdueCount = dayStatus?.overdueCount ?? 0;
  const attentionCount = dayStatus?.attentionCount ?? 0;
  const overdueItems = dayStatus?.overdueItems ?? [];
  const isLoading = dayStatus?.isLoading;
  const canOpenPanel = !isLoading && overdueCount > 0 && overdueItems.length > 0;

  useEffect(() => {
    if (!canOpenPanel) {
      setIsOpen(false);
    }
  }, [canOpenPanel]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        panelRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }

      setIsOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [isOpen]);

  let statusLabel = "Pod kontrolą";
  let statusDetail = "Nic nie wymaga pilnej uwagi";
  let statusColor = "var(--mt-accent)";

  if (!isLoading) {
    if (overdueCount > 0) {
      statusLabel = "Są sprawy po terminie";
      statusDetail = canOpenPanel
        ? isOpen
          ? "Kliknij, aby zamknąć"
          : "Kliknij, aby zobaczyć listę"
        : "Wymaga Twojej uwagi";
      statusColor = "var(--mt-signal)";
    } else if (attentionCount > 0) {
      statusLabel = "Są rzeczy do pilnowania";
      statusDetail = "Zbliżają się terminy";
      statusColor = "var(--mt-signal)";
    }
  }

  const statusBlock = (
    <>
      <div className="text-left lg:text-right">
        <p className="text-xs text-[var(--mt-muted)]">Status</p>
        <p
          className="mt-0.5 text-base font-medium"
          style={{
            color:
              overdueCount > 0 || attentionCount > 0
                ? statusColor
                : "var(--mt-ink)",
          }}
        >
          {isLoading ? "…" : statusLabel}
        </p>
        {!isLoading ? (
          <p className="mt-0.5 text-xs text-[var(--mt-muted)]">{statusDetail}</p>
        ) : null}
      </div>
    </>
  );

  return (
    <header className="relative z-30 overflow-visible border-b border-[var(--mt-line)] pb-8">
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl">
          <p className="text-sm text-[var(--mt-muted)]">{dateLabel}</p>
          <h1 className="font-display mt-2 text-3xl tracking-tight text-[var(--mt-ink)] sm:text-4xl">
            {greeting}
            {user?.firstName ? `, ${user.firstName}` : ""}
          </h1>
        </div>

        <div className="relative self-start lg:self-end lg:pb-1">
          {isLoading ? (
            <StatusSkeleton />
          ) : canOpenPanel ? (
            <button
              ref={triggerRef}
              type="button"
              aria-expanded={isOpen}
              aria-haspopup="dialog"
              aria-controls={titleId}
              onClick={() => setIsOpen((open) => !open)}
              className={`flex items-center justify-start gap-5 text-left transition hover:opacity-90 lg:justify-end ${
                isOpen ? "opacity-100" : ""
              }`}
            >
              {statusBlock}
            </button>
          ) : (
            <div className="flex items-center justify-start gap-5 lg:justify-end">
              {statusBlock}
            </div>
          )}

          {isOpen && canOpenPanel ? (
            <div
              ref={panelRef}
              role="dialog"
              aria-labelledby={titleId}
              className="absolute left-0 top-[calc(100%+0.75rem)] z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden border border-[var(--mt-line)] bg-white shadow-[0_12px_40px_rgba(20,36,44,0.14)] lg:left-auto lg:right-0"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[var(--mt-line)] px-4 py-3">
                <div>
                  <p
                    id={titleId}
                    className="font-display text-base tracking-tight"
                  >
                    Powiadomienia
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--mt-muted)]">
                    Rzeczy po terminie
                  </p>
                </div>
                <span className="text-[0.65rem] font-medium uppercase tracking-[0.14em] text-[var(--mt-signal)]">
                  {overdueCount}
                </span>
              </div>

              <ul className="max-h-[min(22rem,55vh)] overflow-y-auto">
                {overdueItems.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => setIsOpen(false)}
                      className="flex gap-3 border-b border-[var(--mt-line)] px-4 py-3.5 transition last:border-b-0 hover:bg-[var(--mt-bg)]"
                    >
                      <span
                        className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center bg-[var(--mt-signal)]/10"
                        aria-hidden
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          className="text-[var(--mt-signal)]"
                        >
                          <path
                            d="M12 3.5 21 19H3L12 3.5Z"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M12 10v4.5"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                          <circle cx="12" cy="17" r="1" fill="currentColor" />
                        </svg>
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-snug text-[var(--mt-ink)]">
                          {item.title}
                        </span>
                        <span className="mt-1 block text-xs text-[var(--mt-muted)]">
                          {item.subtitle}
                        </span>
                        <span className="mt-1.5 block text-xs font-medium text-[var(--mt-signal)]">
                          {item.reason}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
};

export default DashboardHeader;
