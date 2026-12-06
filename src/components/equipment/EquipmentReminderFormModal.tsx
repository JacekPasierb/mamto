"use client";

import {useState} from "react";

import ModalPortal from "@/components/ModalPortal";
import {toDateInputValue} from "@/lib/calculateCurrentStock";
import {addMonths, addWeeks} from "@/lib/equipmentHelpers";

export type ReminderIntervalUnit = "week" | "month";

export type EquipmentReminderFormValues = {
  _id: string;
  title: string;
  lastDoneAt: string | null;
  nextDueAt: string;
  intervalMonths: number | null;
  intervalWeeks?: number | null;
  notes: string;
  outcome?: "done" | "missed" | null;
  completedAt?: string | null;
  reminderDismissed?: boolean;
  daysUntilDue?: number | null;
  isOverdue?: boolean;
  isUrgent?: boolean;
};

type EquipmentReminderFormModalProps = {
  isOpen: boolean;
  equipmentId: string;
  item?: EquipmentReminderFormValues | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
};

const SUGGESTIONS: {
  title: string;
  count: string;
  unit: ReminderIntervalUnit;
}[] = [
  {title: "Sprawdź poziom soli", count: "1", unit: "week"},
  {title: "Sprawdź czystość filtra", count: "2", unit: "month"},
  {title: "Przegląd", count: "12", unit: "month"},
];

const initialInterval = (item: EquipmentReminderFormValues | null) => {
  if (item?.intervalWeeks) {
    return {count: String(item.intervalWeeks), unit: "week" as const};
  }

  if (item?.intervalMonths) {
    return {count: String(item.intervalMonths), unit: "month" as const};
  }

  return {count: "", unit: "week" as const};
};

const EquipmentReminderFormModal = ({
  isOpen,
  equipmentId,
  item = null,
  onClose,
  onSaved,
}: EquipmentReminderFormModalProps) => {
  const isEditing = Boolean(item);

  const [title, setTitle] = useState(item?.title ?? "");
  const [lastDoneAt, setLastDoneAt] = useState(
    () => toDateInputValue(item?.lastDoneAt) || ""
  );
  const [nextDueAt, setNextDueAt] = useState(
    () => toDateInputValue(item?.nextDueAt) || ""
  );
  const [intervalCount, setIntervalCount] = useState(
    () => initialInterval(item).count
  );
  const [intervalUnit, setIntervalUnit] = useState<ReminderIntervalUnit>(
    () => initialInterval(item).unit
  );
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const shiftDueDate = (
    countValue: string,
    unit: ReminderIntervalUnit,
    force = false
  ) => {
    const count = Number(countValue);
    if (!Number.isFinite(count) || count <= 0) return;
    if (!force && isEditing && nextDueAt) return;

    const base = lastDoneAt || toDateInputValue(new Date());
    const next =
      unit === "week" ? addWeeks(base, count) : addMonths(base, count);
    setNextDueAt(toDateInputValue(next));
  };

  const applySuggestion = (suggestion: (typeof SUGGESTIONS)[number]) => {
    setTitle(suggestion.title);
    setIntervalCount(suggestion.count);
    setIntervalUnit(suggestion.unit);
    shiftDueDate(suggestion.count, suggestion.unit, !isEditing);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      setIsSaving(true);
      setError("");

      const payload = {
        title,
        lastDoneAt: lastDoneAt || null,
        nextDueAt,
        intervalCount: intervalCount || null,
        intervalUnit,
        notes,
      };

      const response = await fetch(
        isEditing
          ? `/api/equipment/${equipmentId}/reminders/${item!._id}`
          : `/api/equipment/${equipmentId}/reminders`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          data?.message ||
            (isEditing
              ? "Nie udało się zaktualizować przypomnienia"
              : "Nie udało się dodać przypomnienia")
        );
      }

      await onSaved();
      onClose();
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : isEditing
            ? "Nie udało się zaktualizować przypomnienia."
            : "Nie udało się dodać przypomnienia."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const fieldClass =
    "w-full border border-[var(--mt-line)] bg-[var(--mt-bg)] px-4 py-3 outline-none transition focus:border-[var(--mt-accent)]";

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--mt-ink)]/40 px-4 backdrop-blur-sm">
        <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border border-[var(--mt-line)] bg-white p-7 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[0.65rem] uppercase tracking-[0.2em] text-[var(--mt-muted)]">
                Sprzęty
              </p>
              <h2 className="font-display mt-1 text-2xl tracking-tight">
                {isEditing ? "Edytuj przypomnienie" : "Dodaj przypomnienie"}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-2xl leading-none text-[var(--mt-muted)] transition hover:text-[var(--mt-ink)]"
              aria-label="Zamknij"
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Czego pilnować
              </label>
              <div className="mb-3 flex flex-wrap gap-2">
                {SUGGESTIONS.map((suggestion) => {
                  const isSelected = title === suggestion.title;

                  return (
                    <button
                      key={suggestion.title}
                      type="button"
                      onClick={() => applySuggestion(suggestion)}
                      className={`border px-3 py-1.5 text-sm transition ${
                        isSelected
                          ? "border-[var(--mt-accent)] bg-[var(--mt-accent-soft)] text-[var(--mt-ink)]"
                          : "border-[var(--mt-line)] text-[var(--mt-muted)] hover:border-[var(--mt-ink)] hover:text-[var(--mt-ink)]"
                      }`}
                    >
                      {suggestion.title}
                    </button>
                  );
                })}
              </div>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Np. Sprawdź poziom soli"
                required
                className={fieldClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Ostatnio
              </label>
              <input
                type="date"
                value={lastDoneAt}
                onChange={(e) => setLastDoneAt(e.target.value)}
                className={fieldClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Co ile
              </label>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3">
                <input
                  type="number"
                  min="1"
                  max={intervalUnit === "week" ? 52 : 60}
                  value={intervalCount}
                  onChange={(e) => setIntervalCount(e.target.value)}
                  onBlur={() => shiftDueDate(intervalCount, intervalUnit)}
                  placeholder="Puste = raz"
                  className={fieldClass}
                />
                <select
                  value={intervalUnit}
                  onChange={(e) => {
                    const unit = e.target.value as ReminderIntervalUnit;
                    setIntervalUnit(unit);
                    shiftDueDate(intervalCount, unit);
                  }}
                  className={fieldClass}
                >
                  <option value="week">tygodnie</option>
                  <option value="month">miesiące</option>
                </select>
              </div>
            </div>

            <p className="-mt-2 text-sm text-[var(--mt-muted)]">
              Zostaw liczbę pustą, jeśli termin jest jednorazowy. Po potwierdzeniu
              ten termin zostaje w historii, a kolejny — przy cyklu — powstaje
              od daty wykonania.
            </p>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Następny termin
              </label>
              <input
                type="date"
                value={nextDueAt}
                onChange={(e) => setNextDueAt(e.target.value)}
                required
                className={fieldClass}
              />
              <p className="mt-2 text-sm text-[var(--mt-muted)]">
                Na pulpicie widać terminy z najbliższych 45 dni i te po terminie.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Notatka
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Np. sól w wiadrze w kotłowni"
                className={`${fieldClass} resize-y`}
              />
            </div>

            {error ? (
              <p className="text-sm text-[var(--mt-signal)]">{error}</p>
            ) : null}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="flex-1 border border-[var(--mt-line)] px-4 py-3.5 text-sm font-medium transition hover:border-[var(--mt-ink)] disabled:opacity-50"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 bg-[var(--mt-ink)] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--mt-accent)] disabled:opacity-50"
              >
                {isSaving
                  ? "Zapisuję…"
                  : isEditing
                    ? "Zapisz"
                    : "Dodaj przypomnienie"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};

export default EquipmentReminderFormModal;
