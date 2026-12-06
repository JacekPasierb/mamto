"use client";

import {useState} from "react";

import ModalPortal from "@/components/ModalPortal";
import {toDateInputValue} from "@/lib/calculateCurrentStock";
import {addMonths} from "@/lib/equipmentHelpers";

export type EquipmentReminderFormValues = {
  _id: string;
  title: string;
  lastDoneAt: string | null;
  nextDueAt: string;
  intervalMonths: number | null;
  notes: string;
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

const SUGGESTIONS = ["Przegląd", "Sprawdź poziom soli", "Wymiana filtra"];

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
  const [intervalMonths, setIntervalMonths] = useState(
    item?.intervalMonths == null ? "" : String(item.intervalMonths)
  );
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleIntervalBlur = () => {
    const months = Number(intervalMonths);
    if (!Number.isFinite(months) || months <= 0) return;
    if (isEditing && nextDueAt) return;

    const base = lastDoneAt || toDateInputValue(new Date());
    setNextDueAt(toDateInputValue(addMonths(base, months)));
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
        intervalMonths: intervalMonths || null,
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
                  const isSelected = title === suggestion;

                  return (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setTitle(suggestion)}
                      className={`border px-3 py-1.5 text-sm transition ${
                        isSelected
                          ? "border-[var(--mt-accent)] bg-[var(--mt-accent-soft)] text-[var(--mt-ink)]"
                          : "border-[var(--mt-line)] text-[var(--mt-muted)] hover:border-[var(--mt-ink)] hover:text-[var(--mt-ink)]"
                      }`}
                    >
                      {suggestion}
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

            <div className="grid grid-cols-2 gap-4">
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
                  Co ile miesięcy
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={intervalMonths}
                  onChange={(e) => setIntervalMonths(e.target.value)}
                  onBlur={handleIntervalBlur}
                  placeholder="Puste = raz"
                  className={fieldClass}
                />
              </div>
            </div>

            <p className="-mt-2 text-sm text-[var(--mt-muted)]">
              Zostaw cykl pusty, jeśli termin jest jednorazowy. Wpisane miesiące
              przesuwają datę tak jak przy wizytach.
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
