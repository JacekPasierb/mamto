"use client";

import {useEffect, useRef, useState} from "react";

import ModalPortal from "@/components/ModalPortal";
import {
  POWER_SOURCES,
  POWER_SOURCE_LABELS,
  type PowerSource,
} from "@/lib/equipmentHelpers";
import {compressEquipmentPhoto} from "./compressEquipmentPhoto";

export type EquipmentSpecInput = {
  name: string;
  value: string;
};

export type EquipmentFormValues = {
  _id: string;
  name: string;
  brand: string;
  model: string;
  serialNumber: string;
  powerSource: PowerSource;
  batteries: string;
  parts: string;
  notes: string;
  specs: EquipmentSpecInput[];
};

type SpecRow = EquipmentSpecInput & {key: string};

type EquipmentFormModalProps = {
  isOpen: boolean;
  equipment?: EquipmentFormValues | null;
  onClose: () => void;
  onSaved: (equipment?: EquipmentFormValues) => Promise<void> | void;
};

const newRow = (): SpecRow => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  name: "",
  value: "",
});

const toRows = (specs: EquipmentSpecInput[]): SpecRow[] =>
  specs.map((spec) => ({
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: spec.name,
    value: spec.value,
  }));

const mapSaved = (saved: {
  _id: unknown;
  name: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  powerSource?: PowerSource;
  batteries?: string;
  parts?: string;
  notes?: string;
  specs?: {name?: string; value?: string}[];
}): EquipmentFormValues => ({
  _id: String(saved._id),
  name: saved.name,
  brand: saved.brand || "",
  model: saved.model || "",
  serialNumber: saved.serialNumber || "",
  powerSource: saved.powerSource || "unknown",
  batteries: saved.batteries || "",
  parts: saved.parts || "",
  notes: saved.notes || "",
  specs: Array.isArray(saved.specs)
    ? saved.specs.map((spec) => ({
        name: spec.name || "",
        value: spec.value || "",
      }))
    : [],
});

const EquipmentFormModal = ({
  isOpen,
  equipment = null,
  onClose,
  onSaved,
}: EquipmentFormModalProps) => {
  const isEditing = Boolean(equipment);

  const [name, setName] = useState(equipment?.name ?? "");
  const [brand, setBrand] = useState(equipment?.brand ?? "");
  const [model, setModel] = useState(equipment?.model ?? "");
  const [serialNumber, setSerialNumber] = useState(equipment?.serialNumber ?? "");
  const [powerSource, setPowerSource] = useState<PowerSource>(
    equipment?.powerSource ?? "unknown"
  );
  const [batteries, setBatteries] = useState(equipment?.batteries ?? "");
  const [parts, setParts] = useState(equipment?.parts ?? "");
  const [notes, setNotes] = useState(equipment?.notes ?? "");
  const [specs, setSpecs] = useState<SpecRow[]>(() =>
    equipment?.specs?.length ? toRows(equipment.specs) : []
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [readMessage, setReadMessage] = useState("");
  const [readFailed, setReadFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const readRequestRef = useRef(0);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  if (!isOpen) return null;

  const applyPlate = (plate: {
    brand?: string;
    model?: string;
    serialNumber?: string;
    powerSource?: PowerSource;
    batteries?: string;
    specs?: EquipmentSpecInput[];
  }) => {
    const nextBrand = plate.brand?.trim() || "";
    const nextModel = plate.model?.trim() || "";
    const nextSerial = plate.serialNumber?.trim() || "";
    const nextPower = plate.powerSource || "unknown";
    const nextBatteries = nextPower === "battery" ? plate.batteries?.trim() || "" : "";
    const nextSpecs = (plate.specs || []).filter(
      (spec) => spec.name?.trim() && spec.value?.trim()
    );

    setBrand(nextBrand);
    setModel(nextModel);
    setSerialNumber(nextSerial);
    setPowerSource(nextPower);
    setBatteries(nextBatteries);
    setSpecs(toRows(nextSpecs));

    const recognized =
      Boolean(nextBrand || nextModel || nextSerial) ||
      nextPower !== "unknown" ||
      Boolean(nextBatteries) ||
      nextSpecs.length > 0;

    setReadFailed(false);
    setReadMessage(
      recognized
        ? "Sprawdź odczyt przy zdjęciu. Nieczytelne pola zostały puste. Karta zapisze się po kliknięciu Zapisz."
        : "Na zdjęciu nie widać czytelnych danych. Uzupełnij kartę ręcznie."
    );
  };

  const handlePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setReadFailed(true);
      setReadMessage(
        "Wybierz zdjęcie tabliczki. Kartę możesz uzupełnić ręcznie."
      );
      return;
    }

    const requestId = readRequestRef.current + 1;
    readRequestRef.current = requestId;

    try {
      setIsReading(true);
      setReadFailed(false);
      setReadMessage("");
      setError("");

      const jpeg = await compressEquipmentPhoto(file);
      if (requestId !== readRequestRef.current) return;

      const preview = URL.createObjectURL(jpeg);
      setPhotoUrl(preview);

      const body = new FormData();
      body.set("photo", jpeg, "tabliczka.jpg");

      const response = await fetch("/api/equipment/plate", {
        method: "POST",
        body,
      });

      if (requestId !== readRequestRef.current) return;

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setReadFailed(true);
        setReadMessage(
          data?.message ||
            "Nie udało się odczytać zdjęcia. Możesz uzupełnić kartę ręcznie."
        );
        return;
      }

      applyPlate(data || {});
    } catch (err) {
      console.error(err);
      if (requestId !== readRequestRef.current) return;
      setReadFailed(true);
      setReadMessage(
        "Nie udało się odczytać zdjęcia. Możesz uzupełnić kartę ręcznie."
      );
    } finally {
      if (requestId === readRequestRef.current) {
        setIsReading(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      setIsSaving(true);
      setError("");

      const payload = {
        name,
        brand,
        model,
        serialNumber,
        powerSource,
        batteries: powerSource === "battery" ? batteries : "",
        parts,
        notes,
        specs: specs.map(({name: specName, value}) => ({
          name: specName,
          value,
        })),
      };

      const response = await fetch(
        isEditing ? `/api/equipment/${equipment!._id}` : "/api/equipment",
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
              ? "Nie udało się zaktualizować sprzętu"
              : "Nie udało się dodać sprzętu")
        );
      }

      const saved = await response.json();
      await onSaved(mapSaved(saved));
      onClose();
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : isEditing
            ? "Nie udało się zaktualizować sprzętu."
            : "Nie udało się dodać sprzętu."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const fieldClass =
    "w-full border border-[var(--mt-line)] bg-[var(--mt-bg)] px-4 py-3 outline-none transition focus:border-[var(--mt-accent)]";

  const plainField = {
    autoCapitalize: "off" as const,
    autoCorrect: "off" as const,
    spellCheck: false,
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--mt-ink)]/40 px-4 backdrop-blur-sm">
        <div
          className={`max-h-[90vh] w-full overflow-y-auto border border-[var(--mt-line)] bg-white p-7 shadow-sm ${
            photoUrl ? "max-w-5xl" : "max-w-lg"
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[0.65rem] uppercase tracking-[0.2em] text-[var(--mt-muted)]">
                Sprzęty
              </p>
              <h2 className="font-display mt-1 text-2xl tracking-tight">
                {isEditing ? "Edytuj sprzęt" : "Dodaj sprzęt"}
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

          <p className="mt-3 text-sm text-[var(--mt-muted)]">
            Nazwa jest wymagana. Marka, model i parametry ułatwiają szukanie na
            telefonie.
          </p>

          <div
            className={
              photoUrl
                ? "mt-6 lg:grid lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:items-start lg:gap-6"
                : "mt-6"
            }
          >
            {photoUrl ? (
              <figure className="sticky top-0 z-10 mb-4 bg-white pb-3 lg:mb-0">
                <p className="mb-2 text-[0.65rem] uppercase tracking-[0.2em] text-[var(--mt-muted)]">
                  Tabliczka
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element -- podgląd blob URL przed zapisem */}
                <img
                  src={photoUrl}
                  alt="Zdjęcie tabliczki znamionowej do sprawdzenia"
                  className="max-h-52 w-full border border-[var(--mt-line)] bg-[var(--mt-bg)] object-contain lg:max-h-[70vh]"
                />
                <figcaption className="mt-2 text-sm text-[var(--mt-muted)]">
                  Zdjęcie zostaje obok danych, żeby porównać odczyt. Do karty
                  trafia dopiero po Zapisz.
                </figcaption>
              </figure>
            ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handlePhoto}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isReading || isSaving}
                className="w-full border border-[var(--mt-line)] px-4 py-3.5 text-sm font-semibold text-[var(--mt-ink)] transition hover:border-[var(--mt-ink)] disabled:opacity-50"
              >
                {isReading ? "Odczytuję tabliczkę…" : "Dodaj ze zdjęcia"}
              </button>
              <p className="mt-2 text-sm text-[var(--mt-muted)]">
                Zrób zdjęcie tabliczki albo wybierz je z galerii.
              </p>
              {readMessage ? (
                <p
                  className={`mt-2 text-sm ${
                    readFailed
                      ? "text-[var(--mt-signal)]"
                      : "text-[var(--mt-muted)]"
                  }`}
                >
                  {readMessage}
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Nazwa
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Np. Parkside PSS 65 C1"
                required
                className={fieldClass}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                  Marka
                </label>
                <input
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Np. Parkside"
                  className={fieldClass}
                  {...plainField}
                />
              </div>
              <div>
                <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                  Model
                </label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="Np. PSS 65 C1"
                  className={fieldClass}
                  {...plainField}
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Numer seryjny
              </label>
              <input
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Np. SN-104928"
                className={fieldClass}
                {...plainField}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Zasilanie
              </label>
              <select
                value={powerSource}
                onChange={(e) => setPowerSource(e.target.value as PowerSource)}
                className={fieldClass}
              >
                {POWER_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {POWER_SOURCE_LABELS[source]}
                  </option>
                ))}
              </select>
            </div>

            {powerSource === "battery" ? (
              <div>
                <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                  Pasujące akumulatory
                </label>
                <textarea
                  value={batteries}
                  onChange={(e) => setBatteries(e.target.value)}
                  rows={3}
                  placeholder="Np. Parkside X 20 V Team"
                  className={`${fieldClass} resize-y`}
                />
                {batteries.trim() ? null : (
                  <p className="mt-2 text-sm text-[var(--mt-signal)]">
                    Zgodność do sprawdzenia
                  </p>
                )}
              </div>
            ) : null}

            <div>
              <div className="mb-2 flex items-end justify-between gap-3">
                <label className="text-sm text-[var(--mt-muted)]">
                  Parametry
                </label>
                <button
                  type="button"
                  onClick={() => setSpecs((rows) => [...rows, newRow()])}
                  className="text-sm font-medium text-[var(--mt-accent)] underline-offset-4 hover:underline"
                >
                  + Parametr
                </button>
              </div>
              <p className="mb-3 text-sm text-[var(--mt-muted)]">
                Dowolne pary, np. Moc – 800 W albo Uchwyt – SDS-Plus.
              </p>

              {specs.length === 0 ? (
                <p className="border border-dashed border-[var(--mt-line)] px-4 py-4 text-sm text-[var(--mt-muted)]">
                  Brak parametrów. Możesz dodać je teraz albo później.
                </p>
              ) : (
                <div className="space-y-3">
                  {specs.map((row, index) => (
                    <div
                      key={row.key}
                      className="border border-[var(--mt-line)] p-3"
                    >
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          value={row.name}
                          onChange={(e) => {
                            const next = e.target.value;
                            setSpecs((rows) =>
                              rows.map((item, itemIndex) =>
                                itemIndex === index
                                  ? {...item, name: next}
                                  : item
                              )
                            );
                          }}
                          placeholder="Nazwa, np. Moc"
                          aria-label={`Nazwa parametru ${index + 1}`}
                          className={fieldClass}
                        />
                        <input
                          value={row.value}
                          onChange={(e) => {
                            const next = e.target.value;
                            setSpecs((rows) =>
                              rows.map((item, itemIndex) =>
                                itemIndex === index
                                  ? {...item, value: next}
                                  : item
                              )
                            );
                          }}
                          placeholder="Wartość, np. 800 W"
                          aria-label={`Wartość parametru ${index + 1}`}
                          className={fieldClass}
                          {...plainField}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSpecs((rows) =>
                            rows.filter((item) => item.key !== row.key)
                          )
                        }
                        className="mt-2 text-sm font-medium text-[var(--mt-signal)] underline-offset-4 hover:underline"
                      >
                        Usuń parametr
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Pasujące części i akcesoria
              </label>
              <textarea
                value={parts}
                onChange={(e) => setParts(e.target.value)}
                rows={3}
                placeholder="Np. wiertła SDS-Plus, wkład filtra, sól tabletkowana"
                className={`${fieldClass} resize-y`}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-[var(--mt-muted)]">
                Notatka
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Gdzie leży instrukcja, hasło do panelu, uwagi…"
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
                disabled={isSaving || isReading}
                className="flex-1 border border-[var(--mt-line)] px-4 py-3.5 text-sm font-medium transition hover:border-[var(--mt-ink)] disabled:opacity-50"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={isSaving || isReading}
                className="flex-1 bg-[var(--mt-ink)] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--mt-accent)] disabled:opacity-50"
              >
                {isSaving ? "Zapisuję…" : "Zapisz"}
              </button>
            </div>
          </form>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default EquipmentFormModal;
