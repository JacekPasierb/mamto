import {auth} from "@clerk/nextjs/server";
import mongoose from "mongoose";
import {notFound, redirect} from "next/navigation";

import AppShell from "@/components/dashboard/AppShell";
import EquipmentDetail from "@/components/equipment/EquipmentDetail";
import {connectDB} from "@/lib/mongodb";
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
    .select("fileName mimeType size")
    .lean();

  return (
    <AppShell>
      <EquipmentDetail
        manual={
          manual
            ? {
                fileName: manual.fileName,
                mimeType: manual.mimeType,
                size: manual.size,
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
