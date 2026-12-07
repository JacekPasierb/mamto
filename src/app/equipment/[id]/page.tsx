import {auth} from "@clerk/nextjs/server";
import mongoose from "mongoose";
import {notFound, redirect} from "next/navigation";

import AppShell from "@/components/dashboard/AppShell";
import EquipmentDetail from "@/components/equipment/EquipmentDetail";
import {MANUAL_SPEC_VERSION, type ManualSpecs} from "@/lib/equipmentManual";
import {readManualBytes} from "@/lib/equipmentManualStore";
import {connectDB} from "@/lib/mongodb";
import {specsFromPdf} from "@/lib/readManualSpecs";
import Equipment from "@/models/Equipment";
import EquipmentManual from "@/models/EquipmentManual";
import UserSettings from "@/models/UserSettings";

type EquipmentPageProps = {
  params: Promise<{id: string}>;
};

export default async function EquipmentItemPage({params}: EquipmentPageProps) {
  const {userId} = await auth();

  if (!userId) {
    redirect("/login");
  }

  await connectDB();

  const settings = await UserSettings.findOne({userId}).lean();

  if (settings?.modules?.equipment === false) {
    redirect("/settings");
  }

  const {id} = await params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    notFound();
  }

  const item = await Equipment.findOne({_id: id, userId}).lean();

  if (!item) {
    notFound();
  }

  const manual = await EquipmentManual.findOne({userId, equipmentId: id})
    .select("fileName mimeType size fileId data specStatus specVersion specItems")
    .lean();

  let specs: ManualSpecs | null = null;

  if (manual?.mimeType === "application/pdf") {
    const storedStatus = manual.specStatus;
    const storedIsCurrent = manual.specVersion === MANUAL_SPEC_VERSION;

    if (
      storedIsCurrent &&
      (storedStatus === "ready" || storedStatus === "empty" || storedStatus === "failed")
    ) {
      specs = {
        status: storedStatus,
        items: (manual.specItems || []).map((entry) => ({
          kind: entry.kind,
          name: entry.name,
          detail: entry.detail || "",
          page: entry.page ?? null,
          source: entry.source || "",
        })),
      };
    } else {
      try {
        const bytes = await readManualBytes(manual);
        specs = await specsFromPdf(bytes);
      } catch (error) {
        console.error("equipment manual spec error", error);
        specs = {status: "failed", items: []};
      }

      await EquipmentManual.updateOne(
        {_id: manual._id, userId},
        {
          $set: {
            specStatus: specs.status,
            specItems: specs.items,
            specVersion: MANUAL_SPEC_VERSION,
          },
        }
      );
    }
  }

  return (
    <AppShell>
      <EquipmentDetail
        manual={
          manual
            ? {
                fileName: manual.fileName,
                mimeType: manual.mimeType,
                size: manual.size,
                specs,
              }
            : null
        }
        equipment={{
          _id: String(item._id),
          name: item.name,
          brand: item.brand || "",
          model: item.model || "",
          serialNumber: item.serialNumber || "",
          powerSource: item.powerSource || "unknown",
          batteries: item.batteries || "",
          parts: item.parts || "",
          notes: item.notes || "",
          specs: (item.specs || []).map((spec) => ({
            name: spec.name,
            value: spec.value,
          })),
        }}
      />
    </AppShell>
  );
}
