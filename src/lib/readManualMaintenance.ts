import {extractText, getDocumentProxy, renderPageAsImage} from "unpdf";

import type {ManualMaintenance, ManualMaintenanceItem} from "@/lib/equipmentManual";

const MAX_CHARS = 70_000;
const PAGE_CHARS = 6_000;
const TEXT_PAGE_MIN = 80;
const PAGE_VISION_MODEL = "gpt-4o";

const OPERATION_HINT =
  /czyszcz|konserw|przegl|smar|oliw|filtr|wymie|serwis|kontrol|sprawdz|uszczel|odkamien|osad|s[oó]l|salz|wkład|wklad|poziom|uzupe[lł]|pastyl|eksploat|dosyp|wsyp|dope[lł]n|reinig|wartung|pflege|inspektion|schmier|lubric|maintenance|clean|inspect|grease|interval|j[aä]hr|monat|w[oö]ch|weekly|monthly|yearly|annually|replace|austausch|tausch/i;

const PROMPT = `Czytasz całą instrukcję obsługi, nie tylko rozdziały „Konserwacja” albo „Serwis”.
Wypisz czynności bieżącej obsługi: czyszczenie, kontrolę poziomu i uzupełnianie materiałów eksploatacyjnych, a także konserwację i przeglądy.
Zwróć JSON: {"items":[{"action":"","timing":"","page":1,"source":"","supply":null}]}
Zasady:
- action: krótko po polsku, co zrobić. Jedna czynność na wpis.
- Szukaj w całej instrukcji, także w rozdziałach instalacji, uruchomienia i użytkowania.
- timing: okres albo sygnał wyłącznie wtedy, gdy instrukcja go podaje (np. „co 6 miesięcy”, „gdy poziom spadnie poniżej 1/4”). Jeśli jest tylko „systematycznie” albo „regularnie”, zostaw timing pusty i wpisz to w action. Nie wymyślaj częstotliwości.
- page: numer z nagłówka "Strona N" (strona pliku PDF).
- source: punkt albo rozdział z instrukcji, np. "pkt 2.9 Poziom soli" albo "rozdział 3". Pusty string, jeśli nie da się wskazać.
- supply: null, gdy czynność nie wymaga materiału. W przeciwnym razie {"type":"","spec":"","amount":"","unspecifiedSalt":false}.
- type: rodzaj materiału tak, jak w instrukcji. "sól pastylkowana" albo "sól pastylkowa" jest rodzajem. Samo słowo "sól" nie jest rodzajem — zostaw type puste.
- spec: parametry albo symbol, tylko gdy są w tekście.
- amount: ilość albo poziom, tylko gdy producent je podaje.
- unspecifiedSalt: true tylko gdy czynność każe uzupełnić sól, a instrukcja nie podaje rodzaju. Nie zgaduj rodzaju.
- Jeśli instrukcja pisze „sól pastylkowana” albo „sól pastylkowa”, zapisz to w supply.type. Nie dodawaj soli ani innego materiału, którego nie ma w tekście tej instrukcji.
- Gdy instrukcja każe systematycznie kontrolować poziom materiału i uzupełniać go bez podania okresu, action ma brzmieć jak „Regularnie sprawdzaj … i uzupełniaj w razie potrzeby.”, a timing zostaw puste.
- Pomiń sam montaż, ostrzeżenia ogólne i tabele danych technicznych, jeśli nie mówią, czego użyć albo co kontrolować w trakcie pracy.
- Nie proponuj przypomnień.
- Jeśli nie ma takich czynności, zwróć {"items":[]}.`;

const OCR_PROMPT = `${PROMPT}
Czytasz jeden obraz jednej strony PDF, nie warstwę tekstową.
- Na stronie mogą być dwie kolumny w różnych językach. Czytaj wyłącznie kolumnę po polsku (stopka PL). Kolumny ze stopką EN albo RU pomiń w całości, także gdy opisują to samo.
- Jeśli na tej stronie nie ma kolumny polskiej, zwróć {"items":[]}.
- page ustaw na numer strony PDF podany przy obrazie. Nie przepisuj numeru wydrukowanego na dole kolumny.
- W punkcie „Poziom soli” granice 1/4 i 1/2 dotyczą wysokości soli, nie poziomu wody. Zapisz je w spec albo amount czynności o soli. Nie twórz osobnej czynności „sprawdź poziom wody”.
- Zdanie, że sól ma być kilka centymetrów poniżej lustra wody albo że lustro wody ma być ok. 4 cm powyżej soli, dopisz do tej samej czynności o soli.
- Gdy na stronie jest „sól pastylkowana” albo „sól pastylkowa”, wpisz to dosłownie w supply.type czynności o soli. Nie zamieniaj tego na „tabletkowa”.
- Rozdział o przygotowaniu do uruchomienia uwzględnij, gdy każe zasypać sól i podaje rodzaj albo ilość.`;

function cleanLine(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function isGenericSalt(value: string) {
  return /^(s[oó]l|salt|sole|salz|regeneriersalz)$/i.test(value.trim());
}

function readSupply(value: unknown, action: string) {
  const record =
    typeof value === "string"
      ? {type: value, spec: "", amount: "", unspecifiedSalt: false}
      : value && typeof value === "object" && !Array.isArray(value)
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

  return {type, spec, amount, unspecifiedSalt};
}

function failed(): ManualMaintenance {
  return {status: "failed", items: []};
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

    if (!trimmed) return failed();

    try {
      value = JSON.parse(trimmed);
    } catch {
      return failed();
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return failed();
  }

  const itemsRaw = (value as {items?: unknown}).items;
  if (!Array.isArray(itemsRaw)) return failed();
  if (!itemsRaw.length) return {status: "empty", items: []};

  const items: ManualMaintenanceItem[] = [];

  for (const entry of itemsRaw) {
    if (!entry || typeof entry !== "object") continue;

    const record = entry as {
      action?: unknown;
      timing?: unknown;
      page?: unknown;
      source?: unknown;
      supply?: unknown;
    };
    const action = cleanLine(record.action, 280);
    if (!action) continue;

    let timing = cleanLine(record.timing, 180);
    if (/^(regularnie|systematycznie)\.?$/i.test(timing)) timing = "";

    const pageNumber = Number(record.page);
    const page =
      Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= pageCount
        ? pageNumber
        : null;

    items.push({
      action,
      timing,
      page,
      source: cleanLine(record.source, 140),
      supply: readSupply(record.supply, action),
    });

    if (items.length >= 40) break;
  }

  if (!items.length) return {status: "empty", items: []};

  items.sort((left, right) => (left.page ?? 9999) - (right.page ?? 9999));

  return {status: "ready", items};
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

async function completeJson(
  system: string,
  userContent: unknown,
  timeoutMs: number,
  model = process.env.EQUIPMENT_OCR_MODEL?.trim() || "gpt-4o-mini"
) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 4000,
      response_format: {type: "json_object"},
      messages: [
        {role: "system", content: system},
        {role: "user", content: userContent},
      ],
    }),
  });

  if (!response.ok) {
    console.error("manual maintenance model failed", response.status);
    return null;
  }

  const payload = (await response.json()) as {
    choices?: {message?: {content?: unknown}}[];
  };

  return messageText(payload.choices?.[0]?.message?.content);
}

async function mapPool<T, R>(
  items: T[],
  limit: number,
  run: (item: T) => Promise<R>
) {
  const results = new Array<R>(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const current = next;
      next += 1;
      results[current] = await run(items[current]);
    }
  }

  await Promise.all(
    Array.from({length: Math.min(limit, items.length)}, () => worker())
  );
  return results;
}

async function readVisualPages(
  pdf: Awaited<ReturnType<typeof getDocumentProxy>>,
  pageNumbers: number[],
  pageCount: number
) {
  if (!pageNumbers.length) return {ok: true, items: [] as ManualMaintenanceItem[]};
  if (!process.env.OPENAI_API_KEY?.trim()) return {ok: false, items: [] as ManualMaintenanceItem[]};

  try {
    const results = await mapPool(pageNumbers, 4, async (pageNumber) => {
      const jpeg = await renderPageAsImage(pdf, pageNumber, {
        canvasImport: () => import("@napi-rs/canvas"),
        format: "jpeg",
        width: 1800,
        quality: 0.8,
      });
      const content: Array<
        | {type: "text"; text: string}
        | {type: "image_url"; image_url: {url: string; detail: "high"}}
      > = [
        {
          type: "text",
          text: `Strona PDF ${pageNumber}. Odczytaj czynności tylko z polskiej kolumny tej jednej strony. Nie przepisuj całej strony.`,
        },
        {
          type: "image_url",
          image_url: {
            url: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
            detail: "high",
          },
        },
      ];

      const raw = await completeJson(OCR_PROMPT, content, 40_000, PAGE_VISION_MODEL);
      if (!raw) return failed();

      const parsed = parseMaintenanceReading(raw, pageCount);
      return {
        ...parsed,
        items: parsed.items.map((item) => ({...item, page: pageNumber})),
      };
    });

    const items = results.flatMap((result) => result.items);
    const answered = results.some((result) => result.status !== "failed");
    const partial = results.some((result) => result.status === "failed");

    return {ok: answered && !(partial && items.length === 0), items};
  } catch (error) {
    console.error("manual page read error", error);
    return {ok: false, items: [] as ManualMaintenanceItem[]};
  }
}

function packPages(
  pages: {page: number; text: string}[],
  pageCount: number
) {
  const usable = pages.filter((page) => page.text.length >= 40);
  const total = usable.reduce((sum, page) => sum + page.text.length, 0);
  const hinted = usable.filter((page) => OPERATION_HINT.test(page.text));
  const chosen =
    total <= MAX_CHARS ? usable : hinted.length > 0 ? hinted : usable;

  let used = 0;
  const blocks: string[] = [];

  for (const page of chosen) {
    if (used >= MAX_CHARS) break;
    const text = page.text.slice(0, PAGE_CHARS);
    blocks.push(`--- Strona ${page.page} ---\n${text}`);
    used += text.length;
  }

  return {pageCount, text: blocks.join("\n\n"), readable: blocks.length > 0};
}

const NOT_OPERATION =
  /zaprogramuj|programowania sterownik|temperatur|zaw[oó]r zwrotny|nie mo[zż]e by[cć] u[zż]ytkowan|niepod[lł][aą]czon/i;

function actionKey(action: string) {
  return action.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function shareNamedSalt(items: ManualMaintenanceItem[]) {
  const blob = items
    .map((item) => `${item.action} ${item.supply?.type ?? ""}`)
    .join("\n");
  const type = /pastylkowan/i.test(blob)
    ? "sól pastylkowana"
    : /pastylkow|pastylk/i.test(blob)
      ? "sól pastylkowa"
      : /tabletk/i.test(blob)
        ? "sól tabletkowa"
        : "";

  if (!type) return items;

  return items.map((item) => {
    if (!/s[oó]l/i.test(`${item.action} ${item.source}`)) return item;
    if (item.supply?.type) return item;

    const supply = item.supply ?? {
      type: "",
      spec: "",
      amount: "",
      unspecifiedSalt: false,
    };

    return {
      ...item,
      supply: {...supply, type, unspecifiedSalt: false},
    };
  });
}

function mergeItems(items: ManualMaintenanceItem[]) {
  const seen = new Set<string>();
  const unique: ManualMaintenanceItem[] = [];

  for (const candidate of shareNamedSalt(items)) {
    if (/poziom soli/i.test(candidate.source) && /poziom wody/i.test(candidate.action)) {
      continue;
    }
    if (NOT_OPERATION.test(candidate.action)) continue;

    let item = candidate;
    if (
      item.supply?.amount &&
      !item.supply.spec &&
      /^1\/[24]$/.test(item.supply.amount)
    ) {
      item = {
        ...item,
        supply: {...item.supply, spec: item.supply.amount, amount: ""},
      };
    }

    const key = actionKey(item.action);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  unique.sort((left, right) => (left.page ?? 9999) - (right.page ?? 9999));
  return unique.slice(0, 40);
}

export async function maintenanceFromPdf(
  bytes: Uint8Array
): Promise<ManualMaintenance> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));

  try {
    const extracted = await extractText(pdf, {mergePages: false});
    const pageCount = extracted.totalPages;
    const textPages: {page: number; text: string}[] = [];
    const sparse: number[] = [];

    extracted.text.forEach((page, index) => {
      const text = page.replace(/\s+/g, " ").trim();
      const letters = text.replace(/\s/g, "").length;

      if (letters >= TEXT_PAGE_MIN) {
        textPages.push({page: index + 1, text: text.slice(0, PAGE_CHARS)});
      } else {
        sparse.push(index + 1);
      }
    });

    const items: ManualMaintenanceItem[] = [];
    let readFailed = false;

    if (textPages.length > 0) {
      const corpus = packPages(textPages, pageCount);

      if (!corpus.readable) {
        readFailed = true;
      } else {
        const raw = await completeJson(PROMPT, corpus.text, 45_000);
        if (!raw) {
          readFailed = true;
        } else {
          const parsed = parseMaintenanceReading(raw, pageCount);
          if (parsed.status === "failed") readFailed = true;
          items.push(...parsed.items);
        }
      }
    }

    if (sparse.length > 0) {
      const visual = await readVisualPages(pdf, sparse, pageCount);
      if (!visual.ok) readFailed = true;
      items.push(...visual.items);
    }

    const merged = mergeItems(items);
    if (merged.length > 0) return {status: "ready", items: merged};
    if (readFailed) return failed();

    return {status: "empty", items: []};
  } catch (error) {
    console.error("manual maintenance read error", error);
    return failed();
  } finally {
    const closable = pdf as {destroy?: () => Promise<void>};
    await closable.destroy?.();
  }
}
