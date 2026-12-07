import {Readable} from "node:stream";
import mongoose from "mongoose";

import EquipmentManual from "@/models/EquipmentManual";
import EquipmentManualChunk from "@/models/EquipmentManualChunk";

const BUCKET = "equipmentManuals";

function bucket() {
  const db = mongoose.connection.db;

  if (!db) {
    throw new Error("Brak połączenia z bazą");
  }

  return new mongoose.mongo.GridFSBucket(db, {bucketName: BUCKET});
}

export async function saveManualBytes(
  bytes: Buffer,
  fileName: string,
  mimeType: string
) {
  const stream = bucket().openUploadStream(fileName, {
    metadata: {mimeType},
  });

  await new Promise<void>((resolve, reject) => {
    stream.once("error", reject);
    stream.once("finish", () => resolve());
    stream.end(bytes);
  });

  return stream.id;
}

export async function deleteManualBytes(fileId: unknown) {
  if (!fileId) return;

  try {
    await bucket().delete(new mongoose.Types.ObjectId(String(fileId)));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/not found|FileNotFound/i.test(message)) return;
    throw error;
  }
}

export function manualWebStream(fileId: unknown) {
  const download = bucket().openDownloadStream(
    new mongoose.Types.ObjectId(String(fileId))
  );

  return Readable.toWeb(download) as ReadableStream<Uint8Array>;
}

export async function deleteEquipmentManuals(
  userId: string,
  equipmentId: string
) {
  const manuals = await EquipmentManual.find({userId, equipmentId}).select(
    "fileId"
  );

  for (const manual of manuals) {
    if (manual.fileId) {
      await deleteManualBytes(manual.fileId);
    }
  }

  await EquipmentManual.deleteMany({userId, equipmentId});
  await EquipmentManualChunk.deleteMany({userId, equipmentId});
}
