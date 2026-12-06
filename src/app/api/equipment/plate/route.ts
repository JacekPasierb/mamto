import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";

import {readEquipmentPlate, sniffImageMime} from "@/lib/readEquipmentPlate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const form = await request.formData();
    const photo = form.get("photo");

    if (!(photo instanceof File)) {
      return NextResponse.json(
        {message: "Wybierz zdjęcie tabliczki."},
        {status: 400}
      );
    }

    if (photo.size <= 0 || photo.size > MAX_BYTES) {
      return NextResponse.json(
        {
          message:
            "Zdjęcie jest za duże albo puste. Możesz uzupełnić kartę ręcznie.",
        },
        {status: 400}
      );
    }

    const bytes = new Uint8Array(await photo.arrayBuffer());
    const mime = sniffImageMime(bytes);

    if (!mime) {
      return NextResponse.json(
        {
          message:
            "Wybierz zdjęcie JPG, PNG albo WEBP. Możesz uzupełnić kartę ręcznie.",
        },
        {status: 400}
      );
    }

    const result = await readEquipmentPlate({bytes, mime});

    if (!result.ok) {
      return NextResponse.json(
        {message: result.message},
        {status: result.status}
      );
    }

    return NextResponse.json(result.data);
  } catch (error) {
    console.error("POST equipment plate error:", error);

    return NextResponse.json(
      {
        message:
          "Nie udało się odczytać zdjęcia. Możesz uzupełnić kartę ręcznie.",
      },
      {status: 500}
    );
  }
}
