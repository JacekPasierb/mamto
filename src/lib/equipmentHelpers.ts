import {
  parseCalendarDate,
  todayCalendarDate,
} from "@/lib/calculateCurrentStock";

/** Ten sam próg co wizyty i opieka nad zwierzętami. */
export const EQUIPMENT_URGENT_DAYS = 14;
export const EQUIPMENT_UPCOMING_DAYS = 45;

export type EquipmentSpec = {
  name: string;
  value: string;
};

export type EquipmentReminderRecord = {
  _id?: unknown;
  equipmentId?: unknown;
  title: string;
  lastDoneAt?: Date | string | null;
  nextDueAt?: Date | string | null;
  intervalMonths?: number | null;
  intervalWeeks?: number | null;
  notes?: string;
  outcome?: "done" | "missed" | null;
  completedAt?: Date | string | null;
  reminderDismissed?: boolean;
};

export type EnrichedEquipmentReminder = EquipmentReminderRecord & {
  daysUntilDue: number | null;
  isOverdue: boolean;
  isUrgent: boolean;
};

export const POWER_SOURCES = [
  "battery",
  "mains",
  "external",
  "none",
  "unknown",
] as const;

export type PowerSource = (typeof POWER_SOURCES)[number];

export const POWER_SOURCE_LABELS: Record<PowerSource, string> = {
  battery: "Akumulator",
  mains: "Sieć",
  external: "Zasilacz zewnętrzny",
  none: "Bez zasilania",
  unknown: "Nieustalone",
};

export type EquipmentInput = {
  name: string;
  brand: string;
  model: string;
  serialNumber: string;
  powerSource: PowerSource;
  batteries: string;
  parts: string;
  notes: string;
  specs: EquipmentSpec[];
};

export type EquipmentReminderInput = {
  title: string;
  lastDoneAt: Date | null;
  nextDueAt: Date;
  intervalMonths: number | null;
  intervalWeeks: number | null;
  notes: string;
};

export function daysUntilDue(
  nextDueAt: Date | string,
  asOf: Date = todayCalendarDate()
): number {
  const end = parseCalendarDate(nextDueAt);
  const start = parseCalendarDate(asOf);
  const diffMs = end.getTime() - start.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function enrichEquipmentReminder(
  item: EquipmentReminderRecord,
  asOf: Date = todayCalendarDate()
): EnrichedEquipmentReminder {
  if (!item.nextDueAt) {
    return {
      ...item,
      daysUntilDue: null,
      isOverdue: false,
      isUrgent: false,
    };
  }

  const days = daysUntilDue(item.nextDueAt, asOf);
  const dismissed = Boolean(item.reminderDismissed);

  return {
    ...item,
    daysUntilDue: days,
    isOverdue: !dismissed && days < 0,
    isUrgent: !dismissed && days <= EQUIPMENT_URGENT_DAYS,
  };
}

/** Przesuwa datę o N miesięcy kalendarzowych — ta sama korekta co przy wizytach. */
export function addMonths(base: Date | string, months: number): Date {
  const date = parseCalendarDate(base);
  const result = new Date(date);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);

  if (result.getDate() < day) {
    result.setDate(0);
  }

  return result;
}

export function addWeeks(base: Date | string, weeks: number): Date {
  const date = parseCalendarDate(base);
  const result = new Date(date);
  result.setDate(result.getDate() + weeks * 7);
  return result;
}

export function formatReminderCycle(item: {
  intervalWeeks?: number | null;
  intervalMonths?: number | null;
}): string | null {
  const weeks = item.intervalWeeks;

  if (weeks) {
    if (weeks === 1) return "co tydzień";
    if (weeks < 5) return `co ${weeks} tygodnie`;
    return `co ${weeks} tygodni`;
  }

  const months = item.intervalMonths;
  if (!months) return null;
  if (months === 1) return "co miesiąc";
  if (months < 5) return `co ${months} miesiące`;
  return `co ${months} miesięcy`;
}

export function cleanText(value: unknown, max = 2000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function parseRequiredDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = parseCalendarDate(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function parseSpecs(
  input: unknown
): {ok: true; specs: EquipmentSpec[]} | {ok: false; message: string} {
  if (input == null) return {ok: true, specs: []};

  if (!Array.isArray(input)) {
    return {ok: false, message: "Nieprawidłowe parametry"};
  }

  const specs: EquipmentSpec[] = [];

  for (const entry of input) {
    if (!entry || typeof entry !== "object") {
      return {ok: false, message: "Nieprawidłowe parametry"};
    }

    const record = entry as {name?: unknown; value?: unknown};
    const name = cleanText(record.name, 80);
    const value = cleanText(record.value, 200);

    if (!name && !value) continue;

    if (!name || !value) {
      return {
        ok: false,
        message: "Każdy parametr potrzebuje nazwy i wartości",
      };
    }

    specs.push({name, value});
  }

  if (specs.length > 40) {
    return {ok: false, message: "Można zapisać najwyżej 40 parametrów"};
  }

  return {ok: true, specs};
}

export type EquipmentPlateRead = {
  brand: string;
  model: string;
  serialNumber: string;
  powerSource: PowerSource;
  batteries: string;
  specs: EquipmentSpec[];
};

const emptyPlate = (): EquipmentPlateRead => ({
  brand: "",
  model: "",
  serialNumber: "",
  powerSource: "unknown",
  batteries: "",
  specs: [],
});

export function parsePowerSource(value: unknown): PowerSource {
  const text = cleanText(value, 80)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (text === "battery" || text === "akumulator") return "battery";
  if (text === "mains" || text === "siec" || text === "sieciowy") return "mains";
  if (text === "external" || text.includes("zasilacz")) return "external";
  if (text === "none" || text === "bez zasilania") return "none";
  return "unknown";
}

/** Nazwa systemu albo modelu, a nie samo napięcie czy „Li-ion”. */
export function visibleBatteryPack(value: unknown): string {
  const text = cleanText(value, 200);
  if (!text) return "";

  const letters = text.replace(/[^A-Za-zĄąĆćĘęŁłŃńÓóŚśŹźŻż]/g, "");
  const name = letters.replace(/li-?ion|lion|dc|ac|max|volt|input|output/gi, "");

  return name.length >= 2 ? text : "";
}

function samePlain(left: string, right: string) {
  return left.replace(/\s+/g, "").toLowerCase() === right.replace(/\s+/g, "").toLowerCase();
}

function upsertSpec(specs: EquipmentSpec[], name: string, value: string) {
  const next = value.trim();
  if (!next) return specs;

  const exists = specs.some(
    (spec) =>
      spec.name.toLowerCase() === name.toLowerCase() || samePlain(spec.value, next)
  );

  if (exists) return specs;
  if (specs.length >= 40) return specs;

  return [...specs, {name, value: next}];
}

/** Zostawia tylko pary, które model faktycznie odczytał. Półpuste pomija. */
export function readVisibleSpecs(input: unknown): EquipmentSpec[] {
  if (!Array.isArray(input)) return [];

  const specs: EquipmentSpec[] = [];

  for (const entry of input) {
    if (!entry || typeof entry !== "object") continue;

    const record = entry as {name?: unknown; value?: unknown};
    const name = cleanText(record.name, 80);
    const value = cleanText(record.value, 200);

    if (!name || !value) continue;

    specs.push({name, value});
    if (specs.length >= 40) break;
  }

  return specs;
}

export function parsePlateReading(raw: unknown): EquipmentPlateRead {
  let value = raw;

  if (typeof raw === "string") {
    const trimmed = raw
      .trim()
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();

    if (!trimmed) return emptyPlate();

    try {
      value = JSON.parse(trimmed);
    } catch {
      return emptyPlate();
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return emptyPlate();
  }

  const record = value as {
    brand?: unknown;
    model?: unknown;
    serialNumber?: unknown;
    powerSource?: unknown;
    voltage?: unknown;
    powerMarking?: unknown;
    batteryPack?: unknown;
    specs?: unknown;
  };

  const voltage = cleanText(record.voltage, 80);
  const powerMarking = cleanText(record.powerMarking, 200);
  const batteryPack = visibleBatteryPack(record.batteryPack);
  let powerSource = parsePowerSource(record.powerSource);

  if (powerSource === "unknown" && batteryPack) {
    powerSource = "battery";
  }

  let specs = readVisibleSpecs(record.specs);
  specs = upsertSpec(specs, "Napięcie", voltage);

  if (powerMarking && !samePlain(powerMarking, voltage)) {
    specs = upsertSpec(specs, "Oznaczenie zasilania", powerMarking);
  }

  return {
    brand: cleanText(record.brand, 120),
    model: cleanText(record.model, 160),
    serialNumber: cleanText(record.serialNumber, 120),
    powerSource,
    batteries: powerSource === "battery" ? batteryPack : "",
    specs,
  };
}

export function parseIntervalMonths(
  intervalMonths: unknown
): {ok: true; intervalMonths: number | null} | {ok: false; message: string} {
  if (intervalMonths === "" || intervalMonths == null) {
    return {ok: true, intervalMonths: null};
  }

  const months = Number(intervalMonths);

  if (!Number.isFinite(months) || months <= 0 || months > 60) {
    return {ok: false, message: "Cykl podaj w miesiącach od 1 do 60"};
  }

  return {ok: true, intervalMonths: Math.round(months)};
}

export function parseReminderInterval(body: {
  intervalMonths?: unknown;
  intervalWeeks?: unknown;
  intervalUnit?: unknown;
  intervalCount?: unknown;
}):
  | {ok: true; intervalMonths: number | null; intervalWeeks: number | null}
  | {ok: false; message: string} {
  const unit = body.intervalUnit;

  if (unit === "week" || unit === "month") {
    if (body.intervalCount === "" || body.intervalCount == null) {
      return {ok: true, intervalMonths: null, intervalWeeks: null};
    }

    const count = Number(body.intervalCount);
    const max = unit === "week" ? 52 : 60;

    if (!Number.isFinite(count) || count <= 0 || count > max) {
      return {
        ok: false,
        message:
          unit === "week"
            ? "Cykl podaj w tygodniach od 1 do 52"
            : "Cykl podaj w miesiącach od 1 do 60",
      };
    }

    const rounded = Math.round(count);

    return unit === "week"
      ? {ok: true, intervalMonths: null, intervalWeeks: rounded}
      : {ok: true, intervalMonths: rounded, intervalWeeks: null};
  }

  const months = parseIntervalMonths(body.intervalMonths);
  if (!months.ok) return months;

  if (body.intervalWeeks === "" || body.intervalWeeks == null) {
    return {
      ok: true,
      intervalMonths: months.intervalMonths,
      intervalWeeks: null,
    };
  }

  const weeks = Number(body.intervalWeeks);

  if (!Number.isFinite(weeks) || weeks <= 0 || weeks > 52) {
    return {ok: false, message: "Cykl podaj w tygodniach od 1 do 52"};
  }

  return {
    ok: true,
    intervalMonths: null,
    intervalWeeks: Math.round(weeks),
  };
}

export function readEquipmentInput(body: {
  name?: unknown;
  brand?: unknown;
  model?: unknown;
  serialNumber?: unknown;
  powerSource?: unknown;
  batteries?: unknown;
  parts?: unknown;
  notes?: unknown;
  specs?: unknown;
}): {ok: true; data: EquipmentInput} | {ok: false; message: string} {
  const name = cleanText(body.name, 160);

  if (!name) {
    return {ok: false, message: "Nazwa sprzętu jest wymagana"};
  }

  const specs = parseSpecs(body.specs);
  if (!specs.ok) return specs;

  const powerSource = parsePowerSource(body.powerSource);

  return {
    ok: true,
    data: {
      name,
      brand: cleanText(body.brand, 120),
      model: cleanText(body.model, 160),
      serialNumber: cleanText(body.serialNumber, 120),
      powerSource,
      batteries:
        powerSource === "battery" ? cleanText(body.batteries, 400) : "",
      parts: cleanText(body.parts, 4000),
      notes: cleanText(body.notes, 4000),
      specs: specs.specs,
    },
  };
}

export function readReminderInput(body: {
  title?: unknown;
  lastDoneAt?: unknown;
  nextDueAt?: unknown;
  intervalMonths?: unknown;
  intervalWeeks?: unknown;
  intervalUnit?: unknown;
  intervalCount?: unknown;
  notes?: unknown;
}): {ok: true; data: EquipmentReminderInput} | {ok: false; message: string} {
  const title = cleanText(body.title, 160);

  if (!title) {
    return {ok: false, message: "Nazwa przypomnienia jest wymagana"};
  }

  const nextDueAt = parseRequiredDate(body.nextDueAt);

  if (!nextDueAt) {
    return {ok: false, message: "Termin przypomnienia jest wymagany"};
  }

  const interval = parseReminderInterval(body);
  if (!interval.ok) return interval;

  let lastDoneAt: Date | null = null;

  if (typeof body.lastDoneAt === "string" && body.lastDoneAt.trim()) {
    lastDoneAt = parseRequiredDate(body.lastDoneAt);
    if (!lastDoneAt) {
      return {ok: false, message: "Nieprawidłowa data ostatniego wykonania"};
    }
  }

  return {
    ok: true,
    data: {
      title,
      lastDoneAt,
      nextDueAt,
      intervalMonths: interval.intervalMonths,
      intervalWeeks: interval.intervalWeeks,
      notes: cleanText(body.notes, 4000),
    },
  };
}

export function equipmentSubtitle(item: {
  name: string;
  brand?: string | null;
  model?: string | null;
}): string {
  const identity = [item.brand, item.model].filter(Boolean).join(" ");

  if (!identity || identity === item.name) {
    return item.name;
  }

  return `${item.name} · ${identity}`;
}
