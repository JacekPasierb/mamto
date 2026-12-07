import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";
import mongoose from "mongoose";

import {
  MANUAL_CHUNK_BYTES,
  MANUAL_MAX_BYTES,
  MANUAL_MAX_MB,
  manualContentDisposition,
  safeManualFileName,
  MANUAL_SPEC_VERSION,
  sniffManualMime,
  type ManualSpecs,
} from "@/lib/equipmentManual";
import {specsFromPdf} from "@/lib/readManualSpecs";
import {
  deleteEquipmentManuals,
  deleteManualBytes,
  manualWebStream,
  saveManualBytes,
} from "@/lib/equipmentManualStore";
import {connectDB} from "@/lib/mongodb";
import Equipment from "@/models/Equipment";
import EquipmentManual from "@/models/EquipmentManual";
import EquipmentManualChunk from "@/models/EquipmentManualChunk";

type RouteContext = {
  params: Promise<{id: string}>;
};

const MAX_CHUNKS = Math.ceil(MANUAL_MAX_BYTES / MANUAL_CHUNK_BYTES);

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

function readCount(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}

function manualHeaders(fileName: string, mimeType: string, size: number) {
  return {
    "Content-Type": mimeType,
    "Content-Length": String(size),
    "Content-Disposition": manualContentDisposition(fileName),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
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

    const manual = await EquipmentManual.findOne({userId, equipmentId: id}).select(
      "fileName mimeType size fileId data"
    );

    if (!manual) {
      return NextResponse.json({message: "Brak instrukcji"}, {status: 404});
    }

    if (manual.fileId) {
      return new NextResponse(manualWebStream(manual.fileId), {
        headers: manualHeaders(manual.fileName, manual.mimeType, manual.size),
      });
    }

    if (!manual.data || manual.data.length === 0) {
      return NextResponse.json({message: "Brak instrukcji"}, {status: 404});
    }

    const bytes = Buffer.isBuffer(manual.data)
      ? manual.data
      : Buffer.from(manual.data);

    return new NextResponse(new Uint8Array(bytes), {
      headers: manualHeaders(manual.fileName, manual.mimeType, bytes.length),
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
    const chunk = form.get("chunk");
    const uploadId = form.get("uploadId");
    const fileNameRaw = form.get("fileName");
    const index = readCount(form.get("index"));
    const total = readCount(form.get("total"));
    const fileSize = readCount(form.get("fileSize"));

    if (
      !chunk ||
      typeof chunk === "string" ||
      typeof uploadId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(uploadId) ||
      typeof fileNameRaw !== "string" ||
      index == null ||
      total == null ||
      fileSize == null
    ) {
      return NextResponse.json(
        {message: "Wybierz plik instrukcji."},
        {status: 400}
      );
    }

    if (fileSize <= 0 || fileSize > MANUAL_MAX_BYTES) {
      return NextResponse.json(
        {message: `Plik jest pusty albo większy niż ${MANUAL_MAX_MB} MB.`},
        {status: 400}
      );
    }

    const expectedTotal = Math.ceil(fileSize / MANUAL_CHUNK_BYTES);

    if (total !== expectedTotal || total > MAX_CHUNKS || index >= total) {
      return NextResponse.json(
        {message: "Nie udało się złożyć pliku. Spróbuj jeszcze raz."},
        {status: 400}
      );
    }

    const expectedSize = Math.min(
      MANUAL_CHUNK_BYTES,
      fileSize - index * MANUAL_CHUNK_BYTES
    );

    if (chunk.size !== expectedSize) {
      return NextResponse.json(
        {message: "Nie udało się złożyć pliku. Spróbuj jeszcze raz."},
        {status: 400}
      );
    }

    const bytes = Buffer.from(await chunk.arrayBuffer());

    await EquipmentManualChunk.findOneAndUpdate(
      {uploadId, userId, equipmentId: id, index},
      {
        uploadId,
        userId,
        equipmentId: id,
        index,
        total,
        fileSize,
        fileName: fileNameRaw.slice(0, 200),
        data: bytes,
        createdAt: new Date(),
      },
      {upsert: true}
    );

    if (index < total - 1) {
      return NextResponse.json({received: index + 1, total});
    }

    const parts = await EquipmentManualChunk.find({
      uploadId,
      userId,
      equipmentId: id,
    }).sort({index: 1});

    if (parts.length !== total || parts.some((part, partIndex) => part.index !== partIndex)) {
      return NextResponse.json(
        {message: "Nie dotarły wszystkie części pliku. Spróbuj jeszcze raz."},
        {status: 400}
      );
    }

    const combined = Buffer.concat(
      parts.map((part) =>
        Buffer.isBuffer(part.data) ? part.data : Buffer.from(part.data)
      )
    );

    if (combined.length !== fileSize) {
      return NextResponse.json(
        {message: "Nie udało się złożyć pliku. Spróbuj jeszcze raz."},
        {status: 400}
      );
    }

    const mimeType = sniffManualMime(combined.subarray(0, 32));

    if (!mimeType) {
      await EquipmentManualChunk.deleteMany({uploadId, userId, equipmentId: id});
      return NextResponse.json(
        {message: "Instrukcja może być PDF-em albo zdjęciem JPG, PNG, WEBP."},
        {status: 400}
      );
    }

    const fileName = safeManualFileName(fileNameRaw, mimeType);
    const previous = await EquipmentManual.findOne({
      userId,
      equipmentId: id,
    }).select("fileId");
    const fileId = await saveManualBytes(combined, fileName, mimeType);
    let specs: ManualSpecs | null = null;

    if (mimeType === "application/pdf") {
      try {
        specs = await specsFromPdf(combined);
      } catch (specError) {
        console.error("equipment manual spec error", specError);
        specs = {status: "failed", items: []};
      }
    }

    try {
      await EquipmentManual.findOneAndUpdate(
        {userId, equipmentId: id},
        {
          $set: {
            userId,
            equipmentId: id,
            fileName,
            mimeType,
            size: combined.length,
            fileId,
            ...(specs
              ? {
                  specStatus: specs.status,
                  specItems: specs.items,
                  specVersion: MANUAL_SPEC_VERSION,
                }
              : {}),
          },
          $unset: {
            data: "",
            maintenanceStatus: "",
            maintenanceItems: "",
            maintenanceVersion: "",
            ...(specs
              ? {}
              : {
                  specStatus: "",
                  specItems: "",
                  specVersion: "",
                }),
          },
        },
        {upsert: true}
      );
    } catch (saveError) {
      await deleteManualBytes(fileId);
      throw saveError;
    }

    if (previous?.fileId && String(previous.fileId) !== String(fileId)) {
      await deleteManualBytes(previous.fileId);
    }

    await EquipmentManualChunk.deleteMany({uploadId, userId, equipmentId: id});

    return NextResponse.json({
      fileName,
      mimeType,
      size: combined.length,
      specs,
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

    const existing = await EquipmentManual.findOne({
      userId,
      equipmentId: id,
    }).select("_id");

    if (!existing) {
      return NextResponse.json({message: "Brak instrukcji"}, {status: 404});
    }

    await deleteEquipmentManuals(userId, id);

    return NextResponse.json({message: "Usunięto"});
  } catch (error) {
    console.error("DELETE equipment manual error:", error);

    return NextResponse.json(
      {message: "Nie udało się usunąć instrukcji"},
      {status: 500}
    );
  }
}
