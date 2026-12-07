import {extractText, getDocumentProxy, renderPageAsImage} from "unpdf";

import type {ManualSpecItem, ManualSpecKind, ManualSpecs} from "@/lib/equipmentManual";

const MAX_CHARS = 70_000;
const PAGE_CHARS = 6_000;
const TEXT_PAGE_MIN = 80;
const PAGE_VISION_MODEL = "gpt-4o";
const KINDS = new Set(["agent", "battery", "salt", "bit", "socket"]);

const SPEC_HINT =
  /s[oó]l|pastyl|tablet|bater|akumul|ogniw|wiert|nasad|odkamien|smar|olej|filtr|wkład|wklad|środek|srodek|czyszcz|konserw/i;

const PROMPT = `Z instrukcji wypisz tylko to, co producent każe kupić albo dobrać. Nie wypisuj czynności, częstotliwości ani przypomnień.
Zwróć JSON: {"items":[{"kind":"agent","name":"","detail":"","page":1,"source":""}]}
kind może być tylko: agent, battery, salt, bit, socket.
- agent: zalecany środek, gdy podany jest rodzaj, symbol albo nazwa (odkamieniacz, olej, smar, wkład o symbolu). Pomiń wodę, kawę, ziarna, szmatkę i ogólne „czyść”.
- battery: system albo model baterii albo akumulatora. Samo napięcie, także „18 V” albo „230 V”, pomiń.
- salt: rodzaj soli, tylko gdy instrukcja go nazywa, np. „sól pastylkowana” albo „sól pastylkowa”. Samo słowo „sól” pomiń. Nie zamieniaj podanego rodzaju na synonim.
- bit: wiertło z rodzajem albo średnicą.
- socket: rozmiar nasadki.
name: krótka nazwa po polsku. detail: parametr, symbol albo ilość, tylko gdy są w tekście. Inaczej pusty string.
page: numer strony PDF z nagłówka „Strona N”.
source: punkt albo rozdział, np. „pkt 2.9” albo „rozdział 3”. Pusty string, jeśli nie da się wskazać.
Nie dopisuj niczego spoza tej instrukcji. Jeśli nic nie pasuje, zwróć {"items":[]}.`;

const OCR_PROMPT = `${PROMPT}
Czytasz jeden obraz jednej strony PDF.
- Czytaj wyłącznie kolumnę ze stopką PL. Kolumny EN i RU pomiń w całości i nie tłumacz ich na polski.
- Jeśli na stronie nie ma kolumny polskiej, zwróć {"items":[]}.
- name ma być dosłownym polskim wyrażeniem z tej kolumny. Nie podstawiaj synonimu.
- Tabela z samą ilością w kilogramach nie jest rodzajem soli. Wpisz rodzaj tylko wtedy, gdy kolumna nazywa go wprost.
- page ustaw na numer strony PDF podany przy obrazie, nie na numer wydrukowany w stopce.`;

function cleanLine(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function failed(): ManualSpecs {
  return {status: "failed", items: []};
}

function keepSpec(item: ManualSpecItem) {
  const name = item.name.trim();
  const blob = `${name} ${item.detail}`;

  if (name.length < 2) return false;
  if (/^(sprawdz|czy[sś][cć]|uzupe[lł]n|regularnie|okresow|wlej|wsyp)/i.test(name)) {
    return false;
  }

  if (item.kind === "salt") {
    if (/^(s[oó]l|salt|sole|salz)$/i.test(name)) return false;
    return /pastyl|tablet|bry[lł]|brykiet|granulat/i.test(blob);
  }

  if (item.kind === "battery") {
    if (/^\d+([.,]\d+)?\s*v$/i.test(name)) return false;
    return /akumul|bater|ogniw|pack|li-?ion|nimh|system|[a-zA-ZĄąĆćĘęŁłŃńÓóŚśŹźŻż]{3,}/.test(
      blob
    );
  }

  if (item.kind === "bit") {
    return /mm|sds|hss|wiert|drew|beton|metal|uniwers/i.test(blob);
  }

  if (item.kind === "socket") {
    return /\d/.test(blob) && /mm|nasad|"|″|½|¼|¾|\/\d|\d/.test(blob);
  }

  if (/szmatk|wod[aęy]|kawa|ziarn|fus/i.test(name)) return false;
  return name.length >= 3;
}

export function parseSpecReading(raw: unknown, pageCount: number): ManualSpecs {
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

  if (!value || typeof value !== "object" || Array.isArray(value)) return failed();

  const itemsRaw = (value as {items?: unknown}).items;
  if (!Array.isArray(itemsRaw)) return failed();
  if (!itemsRaw.length) return {status: "empty", items: []};

  const items: ManualSpecItem[] = [];

  for (const entry of itemsRaw) {
    if (!entry || typeof entry !== "object") continue;

    const record = entry as {
      kind?: unknown;
      name?: unknown;
      detail?: unknown;
      page?: unknown;
      source?: unknown;
    };
    const kind = cleanLine(record.kind, 20);
    const name = cleanLine(record.name, 160);
    if (!KINDS.has(kind) || !name) continue;

    const pageNumber = Number(record.page);
    const page =
      Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= pageCount
        ? pageNumber
        : null;

    const item: ManualSpecItem = {
      kind: kind as ManualSpecKind,
      name,
      detail: cleanLine(record.detail, 180),
      page,
      source: cleanLine(record.source, 140),
    };

    if (!keepSpec(item)) continue;
    items.push(item);
    if (items.length >= 40) break;
  }

  if (!items.length) return {status: "empty", items: []};
  return {status: "ready", items};
}

function messageText(content: unknown) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";

  return content
    .map((part) => {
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
  userContent: string | Array<Record<string, unknown>>,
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
      max_tokens: 2000,
      response_format: {type: "json_object"},
      messages: [
        {role: "system", content: system},
        {
          role: "user",
          content: userContent,
        },
      ],
    }),
  });

  if (!response.ok) {
    console.error("manual spec model failed", response.status);
    return null;
  }

  const payload = (await response.json()) as {
    choices?: {message?: {content?: unknown}}[];
  };

  return messageText(payload.choices?.[0]?.message?.content);
}

async function mapPool<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const current = next;
      next += 1;
      results[current] = await run(items[current]);
    }
  }

  await Promise.all(Array.from({length: Math.min(limit, items.length)}, () => worker()));
  return results;
}

async function polishSide(jpeg: Uint8Array) {
  const raw = await completeJson(
    'Patrzysz na stopkę strony. Znaczki języka to PL, EN albo RU. Zwróć JSON {"pl":"left"} gdy PL jest w lewej połowie, "right" gdy w prawej, "both" gdy po obu stronach, "none" gdy nie ma PL.',
    [
      {
        type: "text",
        text: "Po której stronie jest znaczek PL?",
      },
      {
        type: "image_url",
        image_url: {
          url: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
          detail: "low",
        },
      },
    ],
    20_000
  );

  if (!raw) return "both" as const;

  try {
    const parsed = JSON.parse(raw) as {pl?: unknown};
    if (parsed.pl === "left" || parsed.pl === "right" || parsed.pl === "both" || parsed.pl === "none") {
      return parsed.pl;
    }
  } catch {
    return "both" as const;
  }

  return "both" as const;
}

async function cropSide(jpeg: Uint8Array, side: "left" | "right") {
  const {createCanvas, loadImage} = await import("@napi-rs/canvas");
  const image = await loadImage(Buffer.from(jpeg));
  const width = Math.floor(image.width / 2);
  const canvas = createCanvas(width, image.height);
  const context = canvas.getContext("2d");
  context.drawImage(image, side === "right" ? -width : 0, 0);
  return canvas.toBuffer("image/jpeg", 80);
}

async function readVisualPages(
  pdf: Awaited<ReturnType<typeof getDocumentProxy>>,
  pageNumbers: number[],
  pageCount: number
) {
  if (!pageNumbers.length) return {ok: true, items: [] as ManualSpecItem[]};
  if (!process.env.OPENAI_API_KEY?.trim()) return {ok: false, items: [] as ManualSpecItem[]};

  try {
    const results = await mapPool(pageNumbers, 4, async (pageNumber) => {
      const jpeg = await renderPageAsImage(pdf, pageNumber, {
        canvasImport: () => import("@napi-rs/canvas"),
        format: "jpeg",
        width: 1800,
        quality: 0.8,
      });
      const rendered = jpeg instanceof Uint8Array ? jpeg : new Uint8Array(jpeg);
      const side = await polishSide(rendered);
      if (side === "none") return {status: "empty" as const, items: []};

      const image = side === "both" ? rendered : await cropSide(rendered, side);
      const content = [
        {
          type: "text",
          text: `Strona PDF ${pageNumber}. To jest polska kolumna. Wypisz tylko środki, baterie, rodzaj soli, wiertła i nasadki, które są tu napisane.`,
        },
        {
          type: "image_url",
          image_url: {
            url: `data:image/jpeg;base64,${Buffer.from(image).toString("base64")}`,
            detail: "high",
          },
        },
      ];
      const raw = await completeJson(OCR_PROMPT, content, 40_000, PAGE_VISION_MODEL);
      if (!raw) return failed();

      const parsed = parseSpecReading(raw, pageCount);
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
    console.error("manual spec page read error", error);
    return {ok: false, items: [] as ManualSpecItem[]};
  }
}

function packPages(pages: {page: number; text: string}[], pageCount: number) {
  const usable = pages.filter((page) => page.text.length >= 40);
  const total = usable.reduce((sum, page) => sum + page.text.length, 0);
  const hinted = usable.filter((page) => SPEC_HINT.test(page.text));
  const chosen = total <= MAX_CHARS ? usable : hinted.length > 0 ? hinted : usable;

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

function canonicalItem(item: ManualSpecItem): ManualSpecItem {
  if (item.kind !== "salt") return item;

  const blob = `${item.name} ${item.detail}`.toLowerCase();
  if (/pastylk/.test(blob)) return {...item, name: "sól pastylkowana"};
  if (/tabletk/.test(blob)) return {...item, name: "sól tabletkowa"};
  return item;
}

function sourceScore(item: ManualSpecItem) {
  let score = item.source ? 1 : 0;
  if (/rozdział\s*3|przygotowan|pkt\s*2\.9/i.test(item.source)) score += 5;
  if (/rozdział\s*9|pkt\s*9|maintenance/i.test(item.source)) score -= 3;
  return score;
}

function mergeItems(items: ManualSpecItem[]) {
  const best = new Map<string, ManualSpecItem>();

  for (const item of items.map(canonicalItem)) {
    const key = `${item.kind}|${item.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")}`;
    const current = best.get(key);
    if (!current || sourceScore(item) > sourceScore(current)) best.set(key, item);
  }

  const unique = [...best.values()];

  unique.sort((left, right) => (left.page ?? 9999) - (right.page ?? 9999));
  return unique.slice(0, 40);
}

export async function specsFromPdf(bytes: Uint8Array): Promise<ManualSpecs> {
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

    const items: ManualSpecItem[] = [];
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
          const parsed = parseSpecReading(raw, pageCount);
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
    console.error("manual spec read error", error);
    return failed();
  } finally {
    const closable = pdf as {destroy?: () => Promise<void>};
    await closable.destroy?.();
  }
}
