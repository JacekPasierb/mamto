import Image from "next/image";
import Link from "next/link";
import MamToLogo from "@/components/brand/MamToLogo";
import {SiteFooter} from "@/components/legal/LegalPageShell";

const domains = [
  {title: "Pojazdy", line: "Przeglądy, olej, opony."},
  {title: "Sprzęty", line: "Modele, parametry i przeglądy."},
  {title: "Ubezpieczenia", line: "Auto i dom — terminy polis."},
  {title: "Dokumenty", line: "Ważność dokumentów osobistych."},
  {title: "Zapasy", line: "Leki i rzeczy, których nie może zabraknąć."},
  {title: "Wizyty", line: "Lekarze, fryzjer, systematycznie."},
];

const LandingPage = () => {
  return (
    <main className="min-h-screen text-[var(--mt-ink)]">
      <section className="relative isolate min-h-[100svh] overflow-hidden">
        <Image
          src="/mamto-hero.jpg"
          alt=""
          fill
          priority
          className="object-cover object-center"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-[var(--mt-bg)]/88" />

        <div className="relative z-10 flex min-h-[100svh] flex-col">
          <header className="flex items-center justify-between px-6 py-5 sm:px-10 lg:px-14">
            <MamToLogo />
            <Link
              href="/login"
              className="text-sm font-medium underline-offset-4 hover:text-[var(--mt-accent)] hover:underline"
            >
              Zaloguj się
            </Link>
          </header>

          <div className="flex flex-1 flex-col justify-center px-6 pb-16 sm:px-10 lg:px-14">
            <div className="max-w-xl">
              <h1 className="font-display text-[clamp(3rem,11vw,6rem)] leading-[0.92] tracking-tight">
                MamTo
              </h1>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-[var(--mt-muted)]">
                Pojazdy, sprzęty, polisy, dokumenty, leki i wizyty — w jednym
                miejscu.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className="bg-[var(--mt-ink)] px-6 py-3.5 text-center text-sm font-semibold text-white transition hover:bg-[var(--mt-accent)]"
                >
                  Załóż konto
                </Link>
                <Link
                  href="/login"
                  className="border border-[var(--mt-line)] px-6 py-3.5 text-center text-sm font-semibold transition hover:border-[var(--mt-ink)]"
                >
                  Mam już konto
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-[var(--mt-line)] bg-white">
        <div className="mx-auto max-w-5xl px-6 py-16 sm:px-10 lg:px-14">
          <h2 className="font-display text-3xl tracking-tight">
            Co pilnuje MamTo
          </h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {domains.map((domain) => (
              <article key={domain.title}>
                <h3 className="text-lg font-semibold">{domain.title}</h3>
                <p className="mt-2 text-sm text-[var(--mt-muted)]">
                  {domain.line}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[var(--mt-line)] bg-[var(--mt-ink)] text-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-14 sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-14">
          <h2 className="font-display text-2xl tracking-tight sm:text-3xl">
            Zacznij pilnować tego, co ważne.
          </h2>
          <Link
            href="/register"
            className="shrink-0 bg-white px-6 py-3.5 text-center text-sm font-semibold text-[var(--mt-ink)]"
          >
            Załóż konto
          </Link>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
};

export default LandingPage;
