import {sniffImageMime} from "@/lib/readEquipmentPlate";

/** Pod limitem strumienia Netlify (20 MB) i nad typową instrukcją 18 MB. */
export const MANUAL_MAX_MB = 19;
export const MANUAL_MAX_BYTES = MANUAL_MAX_MB * 1024 * 1024;
/** Jedno żądanie z plikiem binarnym na Netlify mieści około 4,5 MB. */
export const MANUAL_CHUNK_BYTES = 3 * 1024 * 1024;

/** Podbijane, gdy odczyt zestawienia z instrukcji zmienia zasady. */
export const MANUAL_SPEC_VERSION = 1;

export const MANUAL_SPEC_KINDS = [
  "agent",
  "battery",
  "salt",
  "bit",
  "socket",
] as const;

export type ManualSpecKind = (typeof MANUAL_SPEC_KINDS)[number];

export type ManualSpecItem = {
  kind: ManualSpecKind;
  name: string;
  detail: string;
  page: number | null;
  source: string;
};

export type ManualSpecs = {
  status: "ready" | "empty" | "failed";
  items: ManualSpecItem[];
};

export type EquipmentManualMeta = {
  fileName: string;
  mimeType: string;
  size: number;
  specs?: ManualSpecs | null;
};

export function sniffManualMime(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  return sniffImageMime(bytes);
}

export function safeManualFileName(name: string, mime: string): string {
  const base = name.split(/[/\\]/).pop() || "";
  const cleaned = base
    .replace(/[^0-9A-Za-zĄąĆćĘęŁłŃńÓóŚśŹźŻż._ -]/g, "")
    .trim()
    .slice(0, 160);

  if (cleaned) return cleaned;
  if (mime === "application/pdf") return "instrukcja.pdf";
  if (mime === "image/png") return "instrukcja.png";
  if (mime === "image/webp") return "instrukcja.webp";
  return "instrukcja.jpg";
}

export function manualContentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "");
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
