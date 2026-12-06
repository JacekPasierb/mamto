"use client";

import Link from "next/link";
import {useSettings, type Modules} from "@/context/SettingsContext";
import {NavIcon, type NavIconId} from "@/components/icons/NavIcons";
import {DomainGridSkeleton} from "@/components/Skeleton";

const domains: {
  key: keyof Modules;
  href: string;
  title: string;
  icon: NavIconId;
}[] = [
  {key: "vehicles", href: "/vehicles", title: "Pojazdy", icon: "vehicles"},
  {key: "equipment", href: "/equipment", title: "Sprzęty", icon: "equipment"},
  {
    key: "insurance",
    href: "/insurance",
    title: "Ubezpieczenia",
    icon: "insurance",
  },
  {
    key: "documents",
    href: "/documents",
    title: "Dokumenty",
    icon: "documents",
  },
  {key: "stock", href: "/stock", title: "Zapasy", icon: "stock"},
  {key: "beauty", href: "/visits", title: "Wizyty", icon: "visits"},
  {key: "pets", href: "/pets", title: "Zwierzęta", icon: "pets"},
];

const LifeDomains = () => {
  const {modules, isLoading} = useSettings();

  const visible = domains.filter((domain) => modules?.[domain.key]);

  if (isLoading) {
    return (
      <section>
        <h2 className="font-display text-2xl tracking-tight">Obszary</h2>
        <DomainGridSkeleton />
      </section>
    );
  }

  if (visible.length === 0) {
    return (
      <section className="border-y border-[var(--mt-line)] py-6">
        <p className="text-[var(--mt-muted)]">
          Włącz obszary w{" "}
          <Link
            href="/settings"
            className="text-[var(--mt-accent)] underline-offset-4 hover:underline"
          >
            ustawieniach
          </Link>
          .
        </p>
      </section>
    );
  }

  return (
    <section>
      <h2 className="font-display text-2xl tracking-tight">Obszary</h2>

      <div className="mt-6 grid gap-px border border-[var(--mt-line)] bg-[var(--mt-line)] sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((domain) => (
          <Link
            key={domain.key}
            href={domain.href}
            className="flex items-center gap-3 bg-[var(--mt-surface)] px-5 py-4 transition hover:bg-[var(--mt-bg)]"
          >
            <NavIcon id={domain.icon} className="mt-domain-icon" />
            <span className="font-medium">{domain.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default LifeDomains;
