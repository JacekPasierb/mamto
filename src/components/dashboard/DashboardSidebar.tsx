"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {UserButton} from "@clerk/nextjs";
import {useSettings, type Modules} from "@/context/SettingsContext";
import MamToLogo from "@/components/brand/MamToLogo";
import {NavIcon, type NavIconId} from "@/components/icons/NavIcons";

type NavLink = {
  href: string;
  label: string;
  shortLabel?: string;
  icon: NavIconId;
  moduleKey?: keyof Modules;
};

const links: NavLink[] = [
  {href: "/dashboard", label: "Pulpit", icon: "dashboard"},
  {
    href: "/vehicles",
    label: "Pojazdy",
    icon: "vehicles",
    moduleKey: "vehicles",
  },
  {
    href: "/equipment",
    label: "Sprzęty",
    icon: "equipment",
    moduleKey: "equipment",
  },
  {
    href: "/insurance",
    label: "Ubezpieczenia",
    icon: "insurance",
    moduleKey: "insurance",
  },
  {
    href: "/documents",
    label: "Dokumenty osobiste",
    shortLabel: "Dokumenty",
    icon: "documents",
    moduleKey: "documents",
  },
  {
    href: "/visits",
    label: "Wizyty",
    icon: "visits",
    moduleKey: "beauty",
  },
  {
    href: "/pets",
    label: "Zwierzęta",
    icon: "pets",
    moduleKey: "pets",
  },
  {
    href: "/stock",
    label: "Zapasy",
    icon: "stock",
    moduleKey: "stock",
  },
  {href: "/settings", label: "Ustawienia", icon: "settings"},
  {href: "/poradnik", label: "Poradnik", icon: "guide"},
];

const NavSkeleton = ({variant}: {variant: "rail" | "chip"}) => {
  if (variant === "chip") {
    return (
      <>
        {Array.from({length: 5}).map((_, index) => (
          <div
            key={index}
            className="flex shrink-0 flex-col items-center gap-1.5 px-3 py-2"
            aria-hidden
          >
            <span className="block size-5 animate-pulse rounded-sm bg-[var(--mt-line)]" />
            <span className="block h-2.5 w-10 animate-pulse rounded-sm bg-[var(--mt-line)]" />
          </div>
        ))}
      </>
    );
  }

  return (
    <div className="space-y-1" aria-busy="true" aria-label="Ładowanie nawigacji">
      {Array.from({length: 6}).map((_, index) => (
        <div key={index} className="flex items-center gap-3 px-3 py-2.5" aria-hidden>
          <span className="block size-5 animate-pulse rounded-sm bg-[var(--mt-line)]" />
          <span
            className="block h-3.5 flex-1 animate-pulse rounded-sm bg-[var(--mt-line)]"
            style={{width: `${58 + (index % 3) * 12}%`}}
          />
        </div>
      ))}
    </div>
  );
};

const DashboardSidebar = () => {
  const pathname = usePathname();
  const {modules, isLoading} = useSettings();

  const visibleLinks = links.filter((link) => {
    if (!link.moduleKey) return true;
    if (isLoading) return false;
    return Boolean(modules?.[link.moduleKey]);
  });

  return (
    <>
      <div className="mt-rail sticky top-0 z-20 border-b border-[var(--mt-line)] lg:hidden">
        <div className="flex items-center justify-between px-5 py-3.5">
          <Link href="/dashboard" aria-label="MamTo">
            <MamToLogo className="[&_svg]:h-7 [&_svg]:w-7 [&_span]:text-lg" />
          </Link>
          <UserButton
            appearance={{
              elements: {
                avatarBox: "h-8 w-8 rounded-sm",
              },
            }}
          />
        </div>
      </div>

      <nav
        className="mt-rail fixed inset-x-0 bottom-0 z-30 border-t border-[var(--mt-line)] pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-busy={isLoading || undefined}
        aria-label="Nawigacja"
      >
        <div className="flex gap-1 overflow-x-auto px-2 pt-3 pb-3">
          {isLoading ? (
            <NavSkeleton variant="chip" />
          ) : (
            visibleLinks.map((link) => {
              const isActive =
                pathname === link.href ||
                (link.href !== "/dashboard" && pathname.startsWith(link.href));

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  data-active={isActive}
                  className={`mt-nav-chip relative flex shrink-0 flex-col items-center gap-1.5 px-3 py-2.5 text-[0.7rem] ${
                    isActive
                      ? "font-medium text-[var(--mt-ink)]"
                      : "text-[var(--mt-muted)]"
                  }`}
                >
                  {isActive ? (
                    <span className="absolute inset-x-3 top-0 h-[2px] bg-[var(--mt-accent)]" />
                  ) : null}
                  <NavIcon id={link.icon} active={isActive} />
                  <span className="max-w-[4.5rem] truncate text-center">
                    {link.shortLabel || link.label}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </nav>

      <aside className="mt-rail sticky top-0 hidden h-dvh max-h-dvh w-60 shrink-0 flex-col overflow-hidden border-r border-[var(--mt-line)] lg:flex">
        <div className="shrink-0 px-5 pb-5 pt-6">
          <Link href="/dashboard" aria-label="MamTo">
            <MamToLogo />
          </Link>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
          {isLoading ? (
            <NavSkeleton variant="rail" />
          ) : (
            visibleLinks.map((link) => {
              const isActive =
                pathname === link.href ||
                (link.href !== "/dashboard" && pathname.startsWith(link.href));

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  data-active={isActive}
                  className={`mt-nav-link flex items-center gap-3 px-3 py-2.5 text-sm ${
                    isActive
                      ? "font-medium text-[var(--mt-ink)]"
                      : "text-[var(--mt-muted)] hover:text-[var(--mt-ink)]"
                  }`}
                >
                  <NavIcon id={link.icon} active={isActive} />
                  <span>{link.label}</span>
                </Link>
              );
            })
          )}
        </nav>

        <div className="shrink-0 border-t border-[var(--mt-line)] px-5 py-4">
          <div className="flex items-center gap-3">
            <UserButton
              appearance={{
                elements: {
                  avatarBox: "h-8 w-8 rounded-sm",
                },
              }}
            />
            <p className="truncate text-sm text-[var(--mt-muted)]">Konto</p>
          </div>
        </div>
      </aside>
    </>
  );
};

export default DashboardSidebar;
