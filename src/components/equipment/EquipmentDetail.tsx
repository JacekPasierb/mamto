"use client";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {useCallback, useEffect, useState} from "react";

import ConfirmModal from "@/components/ConfirmModal";
import {toDateInputValue} from "@/lib/calculateCurrentStock";
import {
  POWER_SOURCE_LABELS,
  formatReminderCycle,
} from "@/lib/equipmentHelpers";
import {ListSkeleton} from "@/components/Skeleton";
import EquipmentFormModal, {
  type EquipmentFormValues,
} from "./EquipmentFormModal";
import EquipmentManualSection from "./EquipmentManualSection";
import EquipmentReminderCompleteModal from "./EquipmentReminderCompleteModal";
import EquipmentReminderFormModal, {
  type EquipmentReminderFormValues,
} from "./EquipmentReminderFormModal";
import type {EquipmentManualMeta} from "@/lib/equipmentManual";

type DeleteTarget =
  | {kind: "reminder"; item: EquipmentReminderFormValues}
  | {kind: "equipment"};

type EquipmentDetailProps = {
  equipment: EquipmentFormValues;
  manual: EquipmentManualMeta | null;
};

const formatDate = (value: string) => {
  const [year, month, day] = toDateInputValue(value).split("-").map(Number);

  return new Intl.DateTimeFormat("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
};

const formatDaysLeft = (days: number) => {
  if (days < 0) return `po terminie o ${Math.abs(days)} dni`;
  if (days === 0) return "dziś";
  return `za ${days} dni`;
};

const EquipmentDetail = ({
  equipment: initialEquipment,
  manual,
}: EquipmentDetailProps) => {
  const router = useRouter();
  const [equipment, setEquipment] = useState(initialEquipment);
  const [reminders, setReminders] = useState<EquipmentReminderFormValues[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [editingReminder, setEditingReminder] =
    useState<EquipmentReminderFormValues | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [completingReminder, setCompletingReminder] =
    useState<EquipmentReminderFormValues | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeletingEquipment, setIsDeletingEquipment] = useState(false);

  const loadReminders = useCallback(async () => {
    const response = await fetch(
      `/api/equipment/${equipment._id}/reminders`,
      {cache: "no-store"}
    );

    if (!response.ok) {
      throw new Error("Nie udało się pobrać przypomnień");
    }

    const data = await response.json();
    setReminders(
      (data || []).map((item: EquipmentReminderFormValues) => ({
        ...item,
        _id: String(item._id),
        lastDoneAt: item.lastDoneAt
          ? toDateInputValue(item.lastDoneAt)
          : null,
        nextDueAt: item.nextDueAt ? toDateInputValue(item.nextDueAt) : "",
        completedAt: item.completedAt
          ? toDateInputValue(item.completedAt)
          : null,
        outcome: item.outcome ?? null,
        notes: item.notes || "",
      }))
    );
  }, [equipment._id]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setIsLoading(true);
        await loadReminders();
      } catch (error) {
        console.error(error);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [loadReminders]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    if (deleteTarget.kind === "reminder") {
      const item = deleteTarget.item;
      try {
        setDeletingId(item._id);
        const response = await fetch(
          `/api/equipment/${equipment._id}/reminders/${item._id}`,
          {method: "DELETE"}
        );
        if (!response.ok) throw new Error("Nie udało się usunąć przypomnienia");
        setDeleteTarget(null);
        await loadReminders();
      } catch (error) {
        console.error(error);
        window.alert("Nie udało się usunąć przypomnienia.");
      } finally {
        setDeletingId(null);
      }
      return;
    }

    try {
      setIsDeletingEquipment(true);
      const response = await fetch(`/api/equipment/${equipment._id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Nie udało się usunąć sprzętu");
      setDeleteTarget(null);
      router.push("/equipment");
      router.refresh();
    } catch (error) {
      console.error(error);
      window.alert("Nie udało się usunąć sprzętu.");
      setIsDeletingEquipment(false);
    }
  };

  const isHistory = (item: EquipmentReminderFormValues) =>
    Boolean(item.reminderDismissed || item.outcome);
  const openReminders = reminders.filter((item) => !isHistory(item));
  const historyReminders = reminders.filter(isHistory);

  return (
    <>
      <div className="mx-auto w-full max-w-5xl px-6 py-8 sm:px-8 lg:px-10 lg:py-10">
        <Link
          href="/equipment"
          className="text-sm text-[var(--mt-muted)] transition hover:text-[var(--mt-accent)]"
        >
          ← Sprzęty
        </Link>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-[0.65rem] font-medium uppercase tracking-[0.24em] text-[var(--mt-accent)]">
              {equipment.brand || "Sprzęt"}
            </p>
            <h1 className="font-display mt-3 text-4xl tracking-tight wrap-break-word">
              {equipment.name}
            </h1>
          </div>

          <div className="flex shrink-0 flex-wrap gap-4">
            <button
              type="button"
              onClick={() => setIsFormOpen(true)}
              className="text-sm font-medium text-[var(--mt-accent)] underline-offset-4 transition hover:underline"
            >
              Edytuj kartę
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget({kind: "equipment"})}
              disabled={isDeletingEquipment}
              className="text-sm font-medium text-[var(--mt-signal)] underline-offset-4 transition hover:underline disabled:opacity-50"
            >
              {isDeletingEquipment ? "Usuwanie…" : "Usuń sprzęt"}
            </button>
          </div>
        </div>

        {equipment.model ? (
          <section className="mt-8 border border-[var(--mt-line)] bg-white px-5 py-5">
            <p className="text-[0.65rem] uppercase tracking-[0.2em] text-[var(--mt-muted)]">
              Model
            </p>
            <p className="mt-2 text-2xl font-medium leading-snug tracking-tight wrap-break-word sm:text-3xl">
              {equipment.model}
            </p>
          </section>
        ) : null}

        {equipment.serialNumber ? (
          <p className="mt-4 text-sm text-[var(--mt-muted)]">
            Numer seryjny:{" "}
            <span className="text-base font-medium text-[var(--mt-ink)]">
              {equipment.serialNumber}
            </span>
          </p>
        ) : null}

        <p className="mt-4 text-sm text-[var(--mt-muted)]">
          Zasilanie:{" "}
          <span className="text-base font-medium text-[var(--mt-ink)]">
            {POWER_SOURCE_LABELS[equipment.powerSource] || "Nieustalone"}
          </span>
        </p>

        <section className="mt-10">
          <h2 className="font-display text-2xl tracking-tight">Parametry</h2>
          {equipment.specs.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--mt-muted)]">
              Brak parametrów na karcie.
            </p>
          ) : (
            <dl className="mt-4 divide-y divide-[var(--mt-line)] border-y border-[var(--mt-line)]">
              {equipment.specs.map((spec, index) => (
                <div key={`${spec.name}-${index}`} className="py-4">
                  <dt className="text-[0.65rem] uppercase tracking-[0.2em] text-[var(--mt-muted)]">
                    {spec.name}
                  </dt>
                  <dd className="mt-1 text-xl font-medium leading-snug tracking-tight wrap-break-word">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {equipment.powerSource === "battery" ? (
          <section className="mt-10">
            <h2 className="font-display text-2xl tracking-tight">
              Pasujące akumulatory
            </h2>
            {equipment.batteries ? (
              <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed">
                {equipment.batteries}
              </p>
            ) : (
              <p className="mt-3 text-base text-[var(--mt-signal)]">
                Zgodność do sprawdzenia
              </p>
            )}
          </section>
        ) : null}

        {equipment.parts ? (
          <section className="mt-10">
            <h2 className="font-display text-2xl tracking-tight">
              Części i akcesoria
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed">
              {equipment.parts}
            </p>
          </section>
        ) : null}

        {equipment.notes ? (
          <section className="mt-10">
            <h2 className="font-display text-2xl tracking-tight">Notatka</h2>
            <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-[var(--mt-muted)]">
              {equipment.notes}
            </p>
          </section>
        ) : null}

        <EquipmentManualSection
          equipmentId={equipment._id}
          initialManual={manual}
        />

        <div className="mt-12 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl tracking-tight">
              Przypomnienia
            </h2>
            <p className="mt-2 text-[var(--mt-muted)]">
              Po potwierdzeniu termin zostaje w historii. Przy cyklu kolejne
              przypomnienie liczy się od daty wykonania.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingReminder(null);
              setIsReminderOpen(true);
            }}
            className="shrink-0 bg-[var(--mt-ink)] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--mt-accent)]"
          >
            + Dodaj przypomnienie
          </button>
        </div>

        {isLoading ? (
          <div className="mt-6">
            <ListSkeleton rows={3} />
          </div>
        ) : reminders.length === 0 ? (
          <div className="mt-6 border border-dashed border-[var(--mt-line)] bg-white/40 px-6 py-14 text-center">
            <p className="text-sm text-[var(--mt-muted)]">
              Brak przypomnień.
            </p>
          </div>
        ) : (
          <div className="mt-2">
            {openReminders.length > 0 ? (
              <ul className="divide-y divide-[var(--mt-line)] border-b border-[var(--mt-line)]">
                {openReminders.map((item) => (
                  <li key={item._id} className="py-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          {item.isOverdue ? (
                            <span className="text-[0.65rem] uppercase tracking-[0.16em] text-[var(--mt-signal)]">
                              Po terminie
                            </span>
                          ) : item.isUrgent ? (
                            <span className="text-[0.65rem] uppercase tracking-[0.16em] text-[var(--mt-signal)]">
                              Wkrótce
                            </span>
                          ) : (
                            <span className="text-[0.65rem] uppercase tracking-[0.16em] text-[var(--mt-accent)]">
                              Termin
                            </span>
                          )}
                        </div>

                        <h3 className="font-display mt-2 text-xl tracking-tight">
                          {item.title}
                        </h3>

                        {item.nextDueAt ? (
                          <p className="mt-2 text-sm text-[var(--mt-muted)]">
                            Następny: {formatDate(item.nextDueAt)}
                            {item.daysUntilDue != null
                              ? ` · ${formatDaysLeft(item.daysUntilDue)}`
                              : ""}
                          </p>
                        ) : null}

                        {item.lastDoneAt ? (
                          <p className="mt-1 text-sm text-[var(--mt-muted)]">
                            Ostatnio: {formatDate(item.lastDoneAt)}
                          </p>
                        ) : null}

                        {formatReminderCycle(item) ? (
                          <p className="mt-1 text-sm text-[var(--mt-ink)]">
                            Cykl: {formatReminderCycle(item)}
                          </p>
                        ) : null}

                        {item.notes ? (
                          <p className="mt-2 text-sm text-[var(--mt-muted)]">
                            {item.notes}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => setCompletingReminder(item)}
                          className="text-sm font-medium text-[var(--mt-ink)] underline-offset-4 transition hover:text-[var(--mt-accent)] hover:underline"
                        >
                          Potwierdź
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReminder(item);
                            setIsReminderOpen(true);
                          }}
                          className="text-sm font-medium text-[var(--mt-accent)] underline-offset-4 transition hover:underline"
                        >
                          Edytuj
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({kind: "reminder", item})
                          }
                          disabled={deletingId === item._id}
                          className="text-sm font-medium text-[var(--mt-signal)] underline-offset-4 transition hover:underline disabled:opacity-50"
                        >
                          {deletingId === item._id ? "Usuwanie…" : "Usuń"}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-b border-[var(--mt-line)] py-6 text-sm text-[var(--mt-muted)]">
                Brak otwartych terminów.
              </p>
            )}

            {historyReminders.length > 0 ? (
              <div className="mt-10">
                <h3 className="font-display text-xl tracking-tight">Historia</h3>
                <ul className="mt-2 divide-y divide-[var(--mt-line)] border-b border-[var(--mt-line)]">
                  {historyReminders.map((item) => (
                    <li key={item._id} className="py-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <span
                            className={`text-[0.65rem] uppercase tracking-[0.16em] ${
                              item.outcome === "missed"
                                ? "text-[var(--mt-signal)]"
                                : "text-[var(--mt-accent)]"
                            }`}
                          >
                            {item.outcome === "missed"
                              ? "Nie wykonano"
                              : "Wykonano"}
                          </span>
                          <h3 className="font-display mt-2 text-xl tracking-tight">
                            {item.title}
                          </h3>
                          {item.completedAt ? (
                            <p className="mt-2 text-sm text-[var(--mt-ink)]">
                              {item.outcome === "missed"
                                ? "Sprawdzono"
                                : "Wykonano"}
                              : {formatDate(item.completedAt)}
                            </p>
                          ) : null}
                          {item.nextDueAt ? (
                            <p className="mt-1 text-sm text-[var(--mt-muted)]">
                              Termin był: {formatDate(item.nextDueAt)}
                            </p>
                          ) : null}
                          {formatReminderCycle(item) ? (
                            <p className="mt-1 text-sm text-[var(--mt-muted)]">
                              Cykl: {formatReminderCycle(item)}
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({kind: "reminder", item})
                          }
                          disabled={deletingId === item._id}
                          className="text-sm font-medium text-[var(--mt-signal)] underline-offset-4 transition hover:underline disabled:opacity-50"
                        >
                          {deletingId === item._id ? "Usuwanie…" : "Usuń"}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {isFormOpen ? (
        <EquipmentFormModal
          key={equipment._id}
          isOpen
          equipment={equipment}
          onClose={() => setIsFormOpen(false)}
          onSaved={(saved) => {
            if (saved) setEquipment(saved);
          }}
        />
      ) : null}

      {completingReminder ? (
        <EquipmentReminderCompleteModal
          key={completingReminder._id}
          equipmentId={equipment._id}
          item={completingReminder}
          onClose={() => setCompletingReminder(null)}
          onSaved={loadReminders}
        />
      ) : null}

      {isReminderOpen ? (
        <EquipmentReminderFormModal
          key={editingReminder?._id ?? "new"}
          isOpen
          equipmentId={equipment._id}
          item={editingReminder}
          onClose={() => {
            setIsReminderOpen(false);
            setEditingReminder(null);
          }}
          onSaved={loadReminders}
        />
      ) : null}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === "equipment"
            ? "Usunąć sprzęt?"
            : "Usunąć przypomnienie?"
        }
        description={
          deleteTarget?.kind === "equipment"
            ? "Karta zniknie razem z parametrami, instrukcją i przypomnieniami. Tej operacji nie cofniesz."
            : deleteTarget?.kind === "reminder" &&
                (deleteTarget.item.reminderDismissed || deleteTarget.item.outcome)
              ? "Wpis zniknie z historii."
              : "Przypomnienie zniknie z karty i z pulpitu."
        }
        isLoading={
          deleteTarget?.kind === "equipment"
            ? isDeletingEquipment
            : Boolean(deletingId)
        }
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (isDeletingEquipment || deletingId) return;
          setDeleteTarget(null);
        }}
      />
    </>
  );
};

export default EquipmentDetail;
