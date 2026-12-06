import {sniffImageMime} from "@/lib/readEquipmentPlate";

export const MANUAL_MAX_BYTES = 5 * 1024 * 1024;

export type EquipmentManualMeta = {
  fileName: string;
  mimeType: string;
  size: number;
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
