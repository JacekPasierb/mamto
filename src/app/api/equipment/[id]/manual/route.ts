import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";
import mongoose from "mongoose";

import {
  MANUAL_MAX_BYTES,
  manualContentDisposition,
  safeManualFileName,
  sniffManualMime,
} from "@/lib/equipmentManual";
import {connectDB} from "@/lib/mongodb";
import Equipment from "@/models/Equipment";
import EquipmentManual from "@/models/EquipmentManual";

type RouteContext = {
  params: Promise<{id: string}>;
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function ownedEquipment(userId: string, id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({message: "Nieprawidłowe ID"}, {status: 400});
  }

  await connectDB();

  const equipment = await Equipment.findOne({_id: id, userId}).select("_id").lean();

  if (!equipment) {
    return NextResponse.json({message: "Nie znaleziono sprzętu"}, {status: 404});
  }

  return null;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const {id} = await context.params;
    const denied = await ownedEquipment(userId, id);

    if (denied) {
      return denied;
    }

    const manual = await EquipmentManual.findOne({userId, equipmentId: id});

    if (!manual) {
      return NextResponse.json(
        {message: "Brak instrukcji"},
        {status: 404}
      );
    }

    const bytes = Buffer.isBuffer(manual.data)
      ? manual.data
      : Buffer.from(manual.data);

    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": manual.mimeType,
        "Content-Length": String(bytes.length),
        "Content-Disposition": manualContentDisposition(manual.fileName),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET equipment manual error:", error);

    return NextResponse.json(
      {message: "Nie udało się otworzyć instrukcji"},
      {status: 500}
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const {id} = await context.params;
    const denied = await ownedEquipment(userId, id);

    if (denied) {
      return denied;
    }

    const form = await request.formData();
    const file = form.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json(
        {message: "Wybierz plik instrukcji."},
        {status: 400}
      );
    }

    if (file.size <= 0 || file.size > MANUAL_MAX_BYTES) {
      return NextResponse.json(
        {message: "Plik jest pusty albo większy niż 5 MB."},
        {status: 400}
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const mimeType = sniffManualMime(bytes);

    if (!mimeType) {
      return NextResponse.json(
        {message: "Instrukcja może być PDF-em albo zdjęciem JPG, PNG, WEBP."},
        {status: 400}
      );
    }

    const fileName = safeManualFileName(file.name || "", mimeType);

    await EquipmentManual.findOneAndUpdate(
      {userId, equipmentId: id},
      {
        userId,
        equipmentId: id,
        fileName,
        mimeType,
        size: bytes.length,
        data: Buffer.from(bytes),
      },
      {upsert: true, new: true, setDefaultsOnInsert: true}
    );

    return NextResponse.json({
      fileName,
      mimeType,
      size: bytes.length,
    });
  } catch (error) {
    console.error("POST equipment manual error:", error);

    return NextResponse.json(
      {message: "Nie udało się załączyć instrukcji"},
      {status: 500}
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const {id} = await context.params;
    const denied = await ownedEquipment(userId, id);

    if (denied) {
      return denied;
    }

    const manual = await EquipmentManual.findOneAndDelete({
      userId,
      equipmentId: id,
    });

    if (!manual) {
      return NextResponse.json({message: "Brak instrukcji"}, {status: 404});
    }

    return NextResponse.json({message: "Usunięto"});
  } catch (error) {
    console.error("DELETE equipment manual error:", error);

    return NextResponse.json(
      {message: "Nie udało się usunąć instrukcji"},
      {status: 500}
    );
  }
}
