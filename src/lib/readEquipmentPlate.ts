import {
  parsePlateReading,
  type EquipmentPlateRead,
} from "@/lib/equipmentHelpers";

const MANUAL_FALLBACK =
  "Nie udało się odczytać zdjęcia. Możesz uzupełnić kartę ręcznie.";

const PLATE_PROMPT = `Odczytujesz tabliczkę znamionową urządzenia ze zdjęcia.
Zwróć wyłącznie JSON:
{"brand":"","model":"","serialNumber":"","powerSource":"unknown","voltage":"","powerMarking":"","batteryPack":"","specs":[{"name":"","value":""}]}
Zasady:
- Wpisuj tylko tekst wyraźnie widoczny na zdjęciu.
- Nie zgaduj i nie uzupełniaj z wiedzy o produkcie. Nieczytelne albo nieobecne pole zostaw jako pusty string.
- brand to marka albo producent.
- model to oznaczenie modelu.
- serialNumber to numer seryjny (S/N, SN, Serial). IAN, EAN i kod kreskowy, jeśli nie są numerem seryjnym, daj do specs.
- voltage to widoczne napięcie, tak jak na tabliczce, np. "18 V", "230 V~", "20 V max".
- powerMarking to inne widoczne oznaczenie zasilania: AC, DC, Li-ion, symbol prądu, wejście zasilacza. Nie powtarzaj samego napięcia.
- powerSource wybierz wyłącznie z: battery, mains, external, none, unknown.
  battery — widać akumulator, Li-ion, cordless albo nazwę systemu baterii.
  mains — widać sieć: 230 V, 220 V, 110 V, AC albo ~.
  external — widać zasilacz zewnętrzny albo wejście DC z zasilacza, a nie akumulator narzędzia.
  none — widać, że sprzęt nie ma zasilania elektrycznego.
  unknown — ze zdjęcia nie da się tego ustalić.
- batteryPack to nazwa systemu albo model akumulatora tylko wtedy, gdy te słowa są na zdjęciu, np. "X-Change", "POWER FOR ALL 18V", "ONE+", "PBA 18V". Samo napięcie, samo "Li-ion" i samo "DC" zostaw jako pusty string.
- specs to pozostałe widoczne parametry jako pary nazwa–wartość, np. moc, obroty, uchwyt, ciśnienie, pojemność, IAN. Nazwa po polsku, wartość tak jak na tabliczce. Napięcia nie dubluj, jeśli jest w voltage.
- Pomiń puste pary.`;

export function sniffImageMime(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 12 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function messageText(content: unknown): string {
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

export async function readEquipmentPlate(image: {
  bytes: Uint8Array;
  mime: string;
}): Promise<
  {ok: true; data: EquipmentPlateRead} | {ok: false; status: number; message: string}
> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      message:
        "Odczyt ze zdjęcia jest niedostępny. Uzupełnij kartę ręcznie.",
    };
  }

  const model = process.env.EQUIPMENT_OCR_MODEL?.trim() || "gpt-4o-mini";
  const encoded = Buffer.from(image.bytes).toString("base64");

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 1200,
        response_format: {type: "json_object"},
        messages: [
          {role: "system", content: PLATE_PROMPT},
          {
            role: "user",
            content: [
              {type: "text", text: "Odczytaj tabliczkę z tego zdjęcia."},
              {
                type: "image_url",
                image_url: {
                  url: `data:${image.mime};base64,${encoded}`,
                  detail: "high",
                },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error("equipment plate read failed", response.status);
      return {ok: false, status: 502, message: MANUAL_FALLBACK};
    }

    const payload = (await response.json()) as {
      choices?: {message?: {content?: unknown}}[];
    };
    const text = messageText(payload.choices?.[0]?.message?.content);

    return {ok: true, data: parsePlateReading(text)};
  } catch (error) {
    console.error("equipment plate read error", error);
    return {ok: false, status: 502, message: MANUAL_FALLBACK};
  }
}
