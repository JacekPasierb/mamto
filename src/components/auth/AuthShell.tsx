import Link from "next/link";
import MamToLogo from "@/components/brand/MamToLogo";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
};

const AuthShell = ({title, description, children}: AuthShellProps) => {
  return (
    <main className="mt-atmosphere relative min-h-screen text-[var(--mt-ink)]">
      <div className="relative z-10 mx-auto flex min-h-screen max-w-5xl flex-col lg:flex-row">
        <aside className="flex flex-col justify-between border-b border-[var(--mt-line)] px-6 py-8 sm:px-10 lg:w-[40%] lg:border-r lg:border-b-0 lg:px-12 lg:py-12">
          <div>
            <Link href="/" aria-label="MamTo — strona główna">
              <MamToLogo />
            </Link>

            <h1 className="font-display mt-10 max-w-sm text-3xl leading-tight tracking-tight sm:text-4xl">
              {title}
            </h1>
            <p className="mt-4 max-w-sm text-base leading-relaxed text-[var(--mt-muted)]">
              {description}
            </p>
          </div>

          <nav className="mt-10 hidden flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--mt-muted)] lg:flex">
            <Link href="/regulamin" className="hover:text-[var(--mt-accent)]">
              Regulamin
            </Link>
            <Link
              href="/polityka-prywatnosci"
              className="hover:text-[var(--mt-accent)]"
            >
              Prywatność
            </Link>
            <Link href="/cookies" className="hover:text-[var(--mt-accent)]">
              Cookies
            </Link>
          </nav>
        </aside>

        <section className="flex flex-1 items-center px-6 py-10 sm:px-10 lg:px-14 lg:py-12">
          <div className="mt-stage w-full max-w-md border border-[var(--mt-line)] p-6 sm:p-8">
            <div className="relative z-[1]">{children}</div>
          </div>
        </section>
      </div>
    </main>
  );
};

export default AuthShell;
