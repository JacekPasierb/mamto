import Link from "next/link";

import {type AttentionIconId} from "@/components/icons/AttentionIcons";
import {ListSkeleton} from "@/components/Skeleton";

export type ReminderListItem = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  reason: string;
  overdue?: boolean;
  refill?: {
    usageMode: "daily" | "static";
    unit: string;
    currentStock: number;
  };
};

type ReminderSectionProps = {
  title: string;
  description: string;
  emptyText: string;
  tone?: "signal" | "default" | "ok";
  icon?: AttentionIconId;
  items?: ReminderListItem[];
  isLoading?: boolean;
  onRefill?: (item: ReminderListItem) => void;
};

const toneAccent = {
  signal: "var(--mt-signal)",
  default: "var(--mt-accent)",
  ok: "var(--mt-ok)",
} as const;

const AttentionMark = ({label}: {label: string}) => (
  <span
    className="inline-flex items-center gap-1.5 text-[0.65rem] font-medium uppercase tracking-[0.14em]"
    style={{color: "var(--mt-signal)"}}
    title={label}
  >
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4.2 19.8 18.5H4.2L12 4.2Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="miter"
      />
      <path
        d="M12 10.2v4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="square"
      />
      <rect x="11.15" y="16.2" width="1.7" height="1.7" fill="currentColor" />
    </svg>
    {label}
  </span>
);

const ReminderSection = ({
  title,
  description,
  emptyText,
  tone = "default",
  icon,
  items = [],
  isLoading = false,
  onRefill,
}: ReminderSectionProps) => {
  const overdueInSection = items.filter((item) => item.overdue).length;
  const accent = toneAccent[tone];

  return (
    <section>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold tracking-tight">{title}</h3>
        {overdueInSection > 0 ? <AttentionMark label="Po terminie" /> : null}
      </div>
      <p className="mt-1 text-sm text-[var(--mt-muted)]">{description}</p>

      {isLoading ? (
        <div className="mt-4">
          <ListSkeleton rows={3} compact />
        </div>
      ) : items.length === 0 ? (
        <div className="mt-4 border border-dashed border-[var(--mt-line)] px-4 py-8 text-center">
          <p className="text-sm text-[var(--mt-muted)]">{emptyText}</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--mt-line)] border border-[var(--mt-line)] bg-white">
          {items.map((item) => (
            <li key={item.id}>
              <div className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-[var(--mt-bg)]">
                <Link href={item.href} className="group min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium transition group-hover:text-[var(--mt-accent)]">
                      {item.title}
                    </p>
                    {item.overdue ? <AttentionMark label="Uwaga" /> : null}
                  </div>
                  <p className="mt-1 text-sm text-[var(--mt-muted)]">
                    {item.subtitle}
                  </p>
                  <p
                    className="mt-1.5 text-sm font-medium"
                    style={{
                      color: item.overdue ? "var(--mt-signal)" : accent,
                    }}
                  >
                    {item.reason}
                  </p>
                </Link>

                {item.refill && onRefill ? (
                  <button
                    type="button"
                    onClick={() => onRefill(item)}
                    className="shrink-0 text-sm font-medium text-[var(--mt-accent)] underline-offset-4 hover:underline"
                  >
                    Uzupełnij
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default ReminderSection;
