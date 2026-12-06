import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";
import mongoose from "mongoose";

import {todayCalendarDate} from "@/lib/calculateCurrentStock";
import {enrichEquipmentReminder} from "@/lib/equipmentHelpers";
import {connectDB} from "@/lib/mongodb";
import EquipmentReminder from "@/models/EquipmentReminder";

type RouteContext = {
  params: Promise<{id: string; reminderId: string}>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const {id, reminderId} = await context.params;

    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(reminderId)
    ) {
      return NextResponse.json({message: "Nieprawidłowe ID"}, {status: 400});
    }

    await connectDB();

    const existing = await EquipmentReminder.findOne({
      _id: reminderId,
      equipmentId: id,
      userId,
    });

    if (!existing) {
      return NextResponse.json(
        {message: "Nie znaleziono przypomnienia"},
        {status: 404}
      );
    }

    if (!existing.nextDueAt) {
      return NextResponse.json(
        {message: "Brak terminu do oznaczenia"},
        {status: 400}
      );
    }

    if (existing.reminderDismissed) {
      return NextResponse.json(
        enrichEquipmentReminder(existing.toObject(), todayCalendarDate())
      );
    }

    // Tylko schowaj „Po terminie” / powiadomienie — daty bez zmian.
    const item = await EquipmentReminder.findOneAndUpdate(
      {_id: reminderId, equipmentId: id, userId},
      {reminderDismissed: true},
      {new: true}
    );

    return NextResponse.json(
      enrichEquipmentReminder(item!.toObject(), todayCalendarDate())
    );
  } catch (error) {
    console.error("POST complete equipment reminder error:", error);

    return NextResponse.json(
      {message: "Nie udało się oznaczyć przypomnienia"},
      {status: 500}
    );
  }
}
