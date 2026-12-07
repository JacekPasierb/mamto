"use client";

import Link from "next/link";
import {useEffect, useMemo, useState} from "react";

import AppShell from "@/components/dashboard/AppShell";
import {CardGridSkeleton} from "@/components/Skeleton";
import EquipmentFormModal, {
  type EquipmentFormValues,
  type EquipmentSpecInput,
} from "./EquipmentFormModal";

type EquipmentListItem = EquipmentFormValues;

const matchesQuery = (item: EquipmentListItem, query: string) => {
  const normalized = query.trim().toLocaleLowerCase("pl");
  if (!normalized) return true;

  const haystack = [item.name, item.brand, item.model]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("pl");

  return normalized
    .split(/\s+/)
    .every((token) => haystack.includes(token));
};

const specLine = (specs: EquipmentSpecInput[]) =>
  specs
    .slice(0, 3)
    .map((spec) => `${spec.name}: ${spec.value}`)
    .join(" · ");

const EquipmentPage = () => {
  const [items, setItems] = useState<EquipmentListItem[]>([]);
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchItems = async () => {
    const response = await fetch("/api/equipment");

    if (!response.ok) {
      throw new Error("Nie udało się pobrać sprzętów");
    }

    const data = await response.json();
    setItems(
      (data || []).map(
        (item: EquipmentListItem & {specs?: EquipmentSpecInput[]}) => ({
          _id: String(item._id),
          name: item.name,
          brand: item.brand || "",
          model: item.model || "",
          serialNumber: item.serialNumber || "",
          powerSource: item.powerSource || "unknown",
          batteries: item.batteries || "",
          parts: item.parts || "",
          notes: item.notes || "",
          specs: Array.isArray(item.specs)
            ? item.specs.map((spec) => ({
                name: spec.name || "",
                value: spec.value || "",
              }))
            : [],
        })
      )
    );
  };

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        await fetchItems();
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
  }, []);

  const visible = useMemo(
    () => items.filter((item) => matchesQuery(item, query)),
    [items, query]
  );

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl px-6 py-8 sm:px-8 lg:px-10 lg:py-10">
        <div className="flex flex-col gap-4 border-b border-[var(--mt-line)] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl tracking-tight">Sprzęty</h1>
            <p className="mt-1 text-sm text-[var(--mt-muted)]">
              Model, parametry i terminy — pod ręką na telefonie.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="shrink-0 bg-[var(--mt-ink)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--mt-accent)]"
          >
            + Dodaj
          </button>
        </div>

        <label className="mt-8 block">
          <span className="mb-2 block text-sm text-[var(--mt-muted)]">
            Szukaj po nazwie, marce albo modelu
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Np. Parkside PSS 65 C1"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full border border-[var(--mt-line)] bg-white px-4 py-3.5 text-base outline-none transition focus:border-[var(--mt-accent)]"
          />
        </label>

        {isLoading ? (
          <CardGridSkeleton className="mt-10" cards={3} />
        ) : items.length === 0 ? (
          <div className="mt-8 border border-dashed border-[var(--mt-line)] px-6 py-12 text-center">
            <p className="text-[var(--mt-muted)]">
              Nie masz jeszcze żadnego sprzętu.
            </p>
          </div>
        ) : visible.length === 0 ? (
          <div className="mt-8 border border-dashed border-[var(--mt-line)] px-6 py-12 text-center">
            <p className="text-[var(--mt-muted)]">
              Nic nie pasuje do „{query.trim()}”.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-0 border-t border-[var(--mt-line)] md:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => {
              const preview = specLine(item.specs);

              return (
                <Link
                  key={item._id}
                  href={`/equipment/${item._id}`}
                  className="group/equipment block border-b border-[var(--mt-line)] py-7 md:border-r md:px-6 md:first:pl-0 md:[&:nth-child(2n)]:border-r-0 xl:[&:nth-child(2n)]:border-r xl:[&:nth-child(3n)]:border-r-0"
                >
                  <p className="text-[0.65rem] uppercase tracking-[0.2em] text-[var(--mt-muted)]">
                    {item.brand || "Sprzęt"}
                  </p>
                  <h2 className="font-display mt-3 text-2xl tracking-tight wrap-break-word transition group-hover/equipment:text-[var(--mt-accent)]">
                    {item.name}
                  </h2>
                  {item.model && item.model !== item.name ? (
                    <p className="mt-2 text-lg leading-snug wrap-break-word text-[var(--mt-ink)]">
                      {item.model}
                    </p>
                  ) : null}
                  {preview ? (
                    <p className="mt-3 text-sm leading-relaxed text-[var(--mt-muted)]">
                      {preview}
                    </p>
                  ) : null}
                  <span className="mt-6 inline-flex text-sm font-medium text-[var(--mt-accent)] underline-offset-4 transition group-hover/equipment:underline">
                    Otwórz kartę →
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {isModalOpen ? (
        <EquipmentFormModal
          isOpen
          onClose={() => setIsModalOpen(false)}
          onSaved={fetchItems}
        />
      ) : null}
    </AppShell>
  );
};

export default EquipmentPage;
