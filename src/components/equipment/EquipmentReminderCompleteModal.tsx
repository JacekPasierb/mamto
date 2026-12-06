"use client";

import {useState} from "react";

import ModalPortal from "@/components/ModalPortal";
import {toDateInputValue} from "@/lib/calculateCurrentStock";
import {addMonths, addWeeks} from "@/lib/equipmentHelpers";
import type {EquipmentReminderFormValues} from "./EquipmentReminderFormModal";

type EquipmentReminderCompleteModalProps = {
  equipmentId: string;
  item: EquipmentReminderFormValues;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
};

const formatDate = (value: string) => {
  const [year, month, day] = toDateInputValue(value).split("-").map(Number);

  return new Intl.DateTimeFormat("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
};

const EquipmentReminderCompleteModal = ({
  equipmentId,
  item,
  onClose,
  onSaved,
}: EquipmentReminderCompleteModalProps) => {
  const [done, setDone] = useState(true);
  const [completedAt, setCompletedAt] = useState(() =>
    toDateInputValue(new Date())
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const weeks = item.intervalWeeks || 0;
  const months = item.intervalMonths || 0;
  const hasCycle = weeks > 0 || months > 0;

  const nextDate = (() => {
    if (!hasCycle || !completedAt) return "";
    const base = done ? completedAt : item.nextDueAt;
    if (!base) return "";
    const next = weeks > 0 ? addWeeks(base, weeks) : addMonths(base, months);
    return toDateInputValue(next);
  })();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    try {
      setIsSaving(true);
      setError("");

      const response = await fetch(
        `/api/equipment/${equipmentId}/reminders/${item._id}/complete`,
        {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({done, completedAt}),
        }
      );
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.message || "Nie udało się zapisać potwierdzenia");
      }

      await onSaved();
      onClose();
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Nie udało się zapisać potwierdzenia."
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
                Przypomnienie
              </p>
              <h2 className="font-display mt-1 text-2xl tracking-tight">
                {item.title}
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
              <p className="mb-2 text-sm text-[var(--mt-muted)]">
                Czy wykonano?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDone(true)}
                  className={`border px-4 py-3 text-sm font-medium transition ${
                    done
                      ? "border-[var(--mt-ink)] bg-[var(--mt-ink)] text-white"
                      : "border-[var(--mt-line)] text-[var(--mt-muted)] hover:border-[var(--mt-ink)]"
                  }`}
                >
                  Tak
                </button>
                <button
                  type="button"
                  onClick={() => setDone(false)}
                  className={`border px-4 py-3 text-sm font-medium transition ${
                    !done
                      ? "border-[var(--mt-ink)] bg-[var(--mt-ink)] text-white"
                      : "border-[var(--mt-line)] text-[var(--mt-muted)] hover:border-[var(--mt-ink)]"
                  }`}
                >
                  Nie
                </button>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                {done ? "Kiedy wykonano" : "Kiedy sprawdzono"}
              </label>
              <input
                type="date"
                value={completedAt}
                max={toDateInputValue(new Date())}
                onChange={(event) => setCompletedAt(event.target.value)}
                required
                className={fieldClass}
              />
            </div>

            <p className="text-sm text-[var(--mt-muted)]">
              {hasCycle && nextDate
                ? done
                  ? `Ten wpis zostanie w historii. Następne przypomnienie powstanie na ${formatDate(nextDate)}, licząc od daty wykonania.`
                  : `Ten wpis zostanie w historii jako niewykonany. Następne przypomnienie powstanie na ${formatDate(nextDate)}, licząc od zaplanowanego terminu.`
                : "Ten wpis zostanie w historii. Kolejnego terminu nie będzie."}
            </p>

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
                {isSaving ? "Zapisuję…" : "Zapisz"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};

export default EquipmentReminderCompleteModal;
