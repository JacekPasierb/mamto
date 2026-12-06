type QuickAddCardProps = {
  onAddClick?: () => void;
};

const QuickAddCard = ({onAddClick}: QuickAddCardProps) => {
  return (
    <section className="mt-8 hidden items-center justify-between gap-4 border-y border-[var(--mt-line)] py-6 lg:flex">
      <div>
        <h2 className="font-display text-xl tracking-tight">Dodaj rzecz</h2>
        <p className="mt-1 text-sm text-[var(--mt-muted)]">
          Pojazd, sprzęt, polisę, wizytę, lek albo dokument.
        </p>
      </div>

      <button
        type="button"
        onClick={onAddClick}
        className="shrink-0 bg-[var(--mt-ink)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--mt-accent)]"
      >
        + Dodaj
      </button>
    </section>
  );
};

export default QuickAddCard;
