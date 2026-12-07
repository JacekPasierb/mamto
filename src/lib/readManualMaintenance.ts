import {extractText, getDocumentProxy} from "unpdf";

import type {ManualMaintenance, ManualMaintenanceItem} from "@/lib/equipmentManual";

const MAX_CHARS = 70_000;
const PAGE_CHARS = 4_000;

const MAINTENANCE_HINT =
  /czyszcz|konserw|przegl|smar|oliw|filtr|wymie|serwis|kontrol|sprawdz|uszczel|odkamien|osad|s[oó]l\b|salz|wkład|wklad|reinig|wartung|pflege|inspektion|schmier|lubric|maintenance|clean|inspect|grease|interval|j[aä]hr|monat|w[oö]ch|weekly|monthly|yearly|annually|replace|austausch|tausch/i;

const PROMPT = `Czytasz fragment instrukcji obsługi. Wypisz wyłącznie czynności czyszczenia, konserwacji i przeglądów.
Zwróć JSON: {"items":[{"action":"","timing":"","page":1,"supply":null}]}
Zasady:
- action: krótko po polsku, co zrobić. Jedna czynność na wpis.
- timing: jak często albo po jakim sygnale, wyłącznie gdy te słowa są w tekście przy tej czynności. Jeśli instrukcja tego nie podaje, zostaw pusty string. Nie szacuj i nie dopowiadaj częstotliwości.
- page: numer z nagłówka "Strona N".
- supply: null, gdy czynność nie wymaga materiału eksploatacyjnego. W przeciwnym razie obiekt {"type":"","spec":"","amount":"","unspecifiedSalt":false}.
- supply dotyczy tego, co kupić albo czego użyć: sól, odkamieniacz, wkład filtra, smar, olej i podobne materiały wymienione przy czynności.
- type: rodzaj materiału tak, jak podaje instrukcja, np. "sól tabletkowana", "odkamieniacz do ekspresów", "wkład filtra 10 cali". Samo słowo "sól" nie jest rodzajem — zostaw type puste.
- spec: wymagane parametry albo symbol z instrukcji (norma, oznaczenie, rozmiar, typ). Pusty string, jeśli ich nie ma.
- amount: ilość albo poziom napełnienia, tylko gdy producent je podaje. Pusty string w przeciwnym razie.
- unspecifiedSalt: true wyłącznie gdy czynność każe uzupełnić sól, a instrukcja nie podaje rodzaju, parametrów ani symbolu. Nie zgaduj rodzaju soli.
- Nie dopisuj marek, norm, symboli ani ilości spoza tekstu.
- Pomiń montaż, bezpieczeństwo ogólne, dane techniczne i opis obsługi, jeśli to nie jest czyszczenie, konserwacja ani przegląd.
- Nie proponuj przypomnień ani terminów spoza tekstu.
- Jeśli nie ma takich czynności, zwróć {"items":[]}.`;

function cleanLine(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function isGenericSalt(value: string) {
  return /^(s[oó]l|salt|sole|salz|regeneriersalz)$/i.test(value.trim());
}

function readSupply(value: unknown, action: string) {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as {
          type?: unknown;
          spec?: unknown;
          amount?: unknown;
          unspecifiedSalt?: unknown;
        })
      : null;

  let type = cleanLine(record?.type, 160);
  const spec = cleanLine(record?.spec, 180);
  const amount = cleanLine(record?.amount, 80);
  const aboutSalt = /s[oó]l|salt|sole|salz/i.test(`${action} ${type}`);

  if (isGenericSalt(type)) type = "";

  const refillsSalt =
    aboutSalt &&
    /uzupe[lł]n|dosyp|wsyp|nachf[uü]ll|einf[uü]ll|refill|top up/i.test(action);
  const unspecifiedSalt = refillsSalt && !type && !spec;

  if (!type && !spec && !amount && !unspecifiedSalt) return null;

  return {
    type,
    spec,
    amount,
    unspecifiedSalt,
  };
}

export function parseMaintenanceReading(
  raw: unknown,
  pageCount: number
): ManualMaintenance {
  let value = raw;

  if (typeof raw === "string") {
    const trimmed = raw
      .trim()
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();

    if (!trimmed) return {status: "empty", items: []};

    try {
      value = JSON.parse(trimmed);
    } catch {
      return {status: "empty", items: []};
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {status: "empty", items: []};
  }

  const itemsRaw = (value as {items?: unknown}).items;
  if (!Array.isArray(itemsRaw)) return {status: "empty", items: []};

  const items: ManualMaintenanceItem[] = [];

  for (const entry of itemsRaw) {
    if (!entry || typeof entry !== "object") continue;

    const record = entry as {
      action?: unknown;
      timing?: unknown;
      page?: unknown;
      supply?: unknown;
    };
    const action = cleanLine(record.action, 280);
    if (!action) continue;

    const pageNumber = Number(record.page);
    const page =
      Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= pageCount
        ? pageNumber
        : null;

    items.push({
      action,
      timing: cleanLine(record.timing, 180),
      page,
      supply: readSupply(record.supply, action),
    });

    if (items.length >= 40) break;
  }

  if (!items.length) return {status: "empty", items: []};

  items.sort((left, right) => (left.page ?? 9999) - (right.page ?? 9999));

  return {status: "ready", items};
}

async function manualCorpus(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));

  try {
    const extracted = await extractText(pdf, {mergePages: false});
    const pages = extracted.text
      .map((page, index) => ({
        page: index + 1,
        text: page.replace(/\s+/g, " ").trim().slice(0, PAGE_CHARS),
      }))
      .filter((page) => page.text.length >= 40);

    const total = pages.reduce((sum, page) => sum + page.text.length, 0);
    const chosen =
      total <= MAX_CHARS
        ? pages
        : pages.filter((page) => MAINTENANCE_HINT.test(page.text));

    let used = 0;
    const blocks: string[] = [];

    for (const page of chosen) {
      if (used >= MAX_CHARS) break;
      blocks.push(`--- Strona ${page.page} ---\n${page.text}`);
      used += page.text.length;
    }

    return {pageCount: extracted.totalPages, text: blocks.join("\n\n")};
  } finally {
    const closable = pdf as {destroy?: () => Promise<void>};
    await closable.destroy?.();
  }
}

function messageText(content: unknown) {
  if (typeof content === "string") return content;

  if (!Array.isArray(content)) return "";

  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (
        part &&
        typeof part === "object" &&
        "text" in part &&
        typeof part.text === "string"
      ) {
        return part.text;
      }
      return "";
    })
    .join("");
}

export async function maintenanceFromPdf(
  bytes: Uint8Array
): Promise<ManualMaintenance> {
  let corpus: {pageCount: number; text: string};

  try {
    corpus = await manualCorpus(bytes);
  } catch (error) {
    console.error("manual text extract error", error);
    return {status: "failed", items: []};
  }

  if (!corpus.text) return {status: "empty", items: []};

  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) return {status: "failed", items: []};

  const model = process.env.EQUIPMENT_OCR_MODEL?.trim() || "gpt-4o-mini";

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(45_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 3500,
        response_format: {type: "json_object"},
        messages: [
          {role: "system", content: PROMPT},
          {role: "user", content: corpus.text},
        ],
      }),
    });

    if (!response.ok) {
      console.error("manual maintenance read failed", response.status);
      return {status: "failed", items: []};
    }

    const payload = (await response.json()) as {
      choices?: {message?: {content?: unknown}}[];
    };

    return parseMaintenanceReading(
      messageText(payload.choices?.[0]?.message?.content),
      corpus.pageCount
    );
  } catch (error) {
    console.error("manual maintenance read error", error);
    return {status: "failed", items: []};
  }
}
