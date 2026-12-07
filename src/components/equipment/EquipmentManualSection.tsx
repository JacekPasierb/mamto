"use client";

import {useRef, useState} from "react";

import ConfirmModal from "@/components/ConfirmModal";
import {
  MANUAL_CHUNK_BYTES,
  MANUAL_MAX_BYTES,
  MANUAL_MAX_MB,
  type EquipmentManualMeta,
  type ManualMaintenance,
} from "@/lib/equipmentManual";

type EquipmentManualSectionProps = {
  equipmentId: string;
  initialManual: EquipmentManualMeta | null;
};

const formatSize = (size: number) => {
  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024))} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const EquipmentManualSection = ({
  equipmentId,
  initialManual,
}: EquipmentManualSectionProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [manual, setManual] = useState(initialManual);
  const [maintenance, setMaintenance] = useState<ManualMaintenance | null>(
    initialManual?.mimeType === "application/pdf"
      ? initialManual.maintenance ?? null
      : null
  );
  const [previewVersion, setPreviewVersion] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadLabel, setUploadLabel] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const previewSrc = manual
    ? `/api/equipment/${equipmentId}/manual?v=${previewVersion}`
    : "";
  const isPdf = manual?.mimeType === "application/pdf";

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (file.size <= 0 || file.size > MANUAL_MAX_BYTES) {
      setError(`Plik jest pusty albo większy niż ${MANUAL_MAX_MB} MB.`);
      return;
    }

    try {
      setIsUploading(true);
      setError("");

      const total = Math.ceil(file.size / MANUAL_CHUNK_BYTES);
      const uploadId = crypto.randomUUID();
      let saved: EquipmentManualMeta | null = null;
      let nextMaintenance: ManualMaintenance | null = null;

      for (let index = 0; index < total; index += 1) {
        const isLast = index === total - 1;
        const isPdfFile =
          file.type === "application/pdf" || /\.pdf$/i.test(file.name);
        setUploadLabel(
          isLast && isPdfFile
            ? "Odczytuję konserwację…"
            : `Załączam… ${index + 1}/${total}`
        );
        const chunk = file.slice(
          index * MANUAL_CHUNK_BYTES,
          (index + 1) * MANUAL_CHUNK_BYTES
        );
        const body = new FormData();
        body.set("uploadId", uploadId);
        body.set("index", String(index));
        body.set("total", String(total));
        body.set("fileSize", String(file.size));
        body.set("fileName", file.name);
        body.set("chunk", chunk, file.name);

        const response = await fetch(`/api/equipment/${equipmentId}/manual`, {
          method: "POST",
          body,
        });
        const data = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(data?.message || "Nie udało się załączyć instrukcji");
        }

        if (data?.fileName) {
          saved = {
            fileName: data.fileName,
            mimeType: data.mimeType,
            size: data.size,
          };
          nextMaintenance =
            data.mimeType === "application/pdf" &&
            data.maintenance &&
            Array.isArray(data.maintenance.items)
              ? data.maintenance
              : null;
        }
      }

      if (!saved) {
        throw new Error("Nie udało się załączyć instrukcji");
      }

      setManual(saved);
      setMaintenance(
        saved.mimeType === "application/pdf" ? nextMaintenance : null
      );
      setPreviewVersion(Date.now());
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Nie udało się załączyć instrukcji."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      setError("");

      const response = await fetch(`/api/equipment/${equipmentId}/manual`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.message || "Nie udało się usunąć instrukcji");
      }

      setManual(null);
      setMaintenance(null);
      setConfirmDelete(false);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Nie udało się usunąć instrukcji."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
    <section className="mt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl tracking-tight">Instrukcja</h2>
          <p className="mt-2 text-sm text-[var(--mt-muted)]">
            PDF albo zdjęcie, do {MANUAL_MAX_MB} MB. Widać je tylko na Twoim koncie.
          </p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
            className="sr-only"
            onChange={handleFile}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="bg-[var(--mt-ink)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--mt-accent)] disabled:opacity-50"
          >
            {isUploading
              ? uploadLabel || "Załączam…"
              : manual
                ? "Wymień plik"
                : "Załącz instrukcję"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="mt-4 text-sm text-[var(--mt-signal)]">{error}</p>
      ) : null}

      {!manual ? (
        <div className="mt-6 border border-dashed border-[var(--mt-line)] bg-white/40 px-6 py-10 text-center">
          <p className="text-sm text-[var(--mt-muted)]">
            Brak instrukcji. Wybierz plik z telefonu albo komputera.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 text-sm">
              <span className="font-medium wrap-break-word">{manual.fileName}</span>
              <span className="text-[var(--mt-muted)]">
                {" "}
                · {formatSize(manual.size)}
              </span>
            </p>
            <div className="flex gap-4">
              <a
                href={previewSrc}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-[var(--mt-accent)] underline-offset-4 hover:underline"
              >
                Otwórz
              </a>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="text-sm font-medium text-[var(--mt-signal)] underline-offset-4 hover:underline"
              >
                Usuń
              </button>
            </div>
          </div>

          {isPdf ? (
            <iframe
              title={manual.fileName}
              src={previewSrc}
              className="mt-4 h-[70vh] w-full border border-[var(--mt-line)] bg-white"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- podgląd prywatnego pliku z API
            <img
              src={previewSrc}
              alt={manual.fileName}
              className="mt-4 max-h-[70vh] w-full border border-[var(--mt-line)] bg-white object-contain"
            />
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDelete}
        title="Usunąć instrukcję?"
        description="Z karty zniknie plik i lista konserwacji odczytana z tej instrukcji."
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onClose={() => {
          if (isDeleting) return;
          setConfirmDelete(false);
        }}
      />
    </section>

    {isPdf ? (
      <section className="mt-10">
        <h2 className="font-display text-2xl tracking-tight">Konserwacja</h2>
        <p className="mt-2 text-sm text-[var(--mt-muted)]">
          Czynności z załączonej instrukcji.
        </p>

        {maintenance?.status === "failed" ? (
          <p className="mt-6 text-sm text-[var(--mt-signal)]">
            Nie udało się odczytać konserwacji z instrukcji.
          </p>
        ) : !maintenance || maintenance.items.length === 0 ? (
          <p className="mt-6 text-sm text-[var(--mt-muted)]">
            W instrukcji nie znaleziono informacji o konserwacji
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--mt-line)] border-y border-[var(--mt-line)]">
            {maintenance.items.map((item, index) => (
              <li key={`${item.page ?? "x"}-${index}`} className="py-4">
                <p className="text-base leading-relaxed">{item.action}</p>
                {item.timing ? (
                  <p className="mt-1 text-sm text-[var(--mt-muted)]">
                    {item.timing}
                  </p>
                ) : null}
                {item.supply ? (
                  <div className="mt-3">
                    <p className="text-[0.65rem] uppercase tracking-[0.16em] text-[var(--mt-muted)]">
                      Czego użyć
                    </p>
                    {item.supply.unspecifiedSalt ? (
                      <p className="mt-1 text-sm text-[var(--mt-ink)]">
                        Instrukcja nie określa rodzaju soli
                      </p>
                    ) : null}
                    {item.supply.type ? (
                      <p className="mt-1 text-sm text-[var(--mt-ink)]">
                        Typ: {item.supply.type}
                      </p>
                    ) : null}
                    {item.supply.spec ? (
                      <p className="mt-1 text-sm text-[var(--mt-ink)]">
                        Parametry lub symbol: {item.supply.spec}
                      </p>
                    ) : null}
                    {item.supply.amount ? (
                      <p className="mt-1 text-sm text-[var(--mt-ink)]">
                        Ilość: {item.supply.amount}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {item.source || item.page ? (
                  <p className="mt-1 text-sm text-[var(--mt-muted)]">
                    Źródło: {item.source || "instrukcja"}
                    {item.page ? `, str. ${item.page}` : ""}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    ) : null}
    </>
  );
};

export default EquipmentManualSection;
