import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";
import mongoose from "mongoose";

import {todayCalendarDate} from "@/lib/calculateCurrentStock";
import {
  enrichEquipmentReminder,
  readReminderInput,
} from "@/lib/equipmentHelpers";
import {connectDB} from "@/lib/mongodb";
import EquipmentReminder from "@/models/EquipmentReminder";

type RouteContext = {
  params: Promise<{id: string; reminderId: string}>;
};

function isValidPair(id: string, reminderId: string) {
  return (
    mongoose.Types.ObjectId.isValid(id) &&
    mongoose.Types.ObjectId.isValid(reminderId)
  );
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const {id, reminderId} = await context.params;

    if (!isValidPair(id, reminderId)) {
      return NextResponse.json({message: "Nieprawidłowe ID"}, {status: 400});
    }

    const body = await request.json();
    const parsed = readReminderInput(body);

    if (!parsed.ok) {
      return NextResponse.json({message: parsed.message}, {status: 400});
    }

    await connectDB();

    const item = await EquipmentReminder.findOneAndUpdate(
      {_id: reminderId, equipmentId: id, userId},
      {
        ...parsed.data,
        reminderDismissed: false,
      },
      {new: true}
    );

    if (!item) {
      return NextResponse.json(
        {message: "Nie znaleziono przypomnienia"},
        {status: 404}
      );
    }

    return NextResponse.json(
      enrichEquipmentReminder(item.toObject(), todayCalendarDate())
    );
  } catch (error) {
    console.error("PUT equipment reminder error:", error);

    return NextResponse.json(
      {message: "Nie udało się zaktualizować przypomnienia"},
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

    const {id, reminderId} = await context.params;

    if (!isValidPair(id, reminderId)) {
      return NextResponse.json({message: "Nieprawidłowe ID"}, {status: 400});
    }

    await connectDB();

    const item = await EquipmentReminder.findOneAndDelete({
      _id: reminderId,
      equipmentId: id,
      userId,
    });

    if (!item) {
      return NextResponse.json(
        {message: "Nie znaleziono przypomnienia"},
        {status: 404}
      );
    }

    return NextResponse.json({message: "Usunięto"});
  } catch (error) {
    console.error("DELETE equipment reminder error:", error);

    return NextResponse.json(
      {message: "Nie udało się usunąć przypomnienia"},
      {status: 500}
    );
  }
}
