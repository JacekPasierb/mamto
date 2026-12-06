import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";
import mongoose from "mongoose";

import {todayCalendarDate} from "@/lib/calculateCurrentStock";
import {
  enrichEquipmentReminder,
  readReminderInput,
} from "@/lib/equipmentHelpers";
import {connectDB} from "@/lib/mongodb";
import Equipment from "@/models/Equipment";
import EquipmentReminder from "@/models/EquipmentReminder";

type RouteContext = {
  params: Promise<{id: string}>;
};

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: RouteContext) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const {id} = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({message: "Nieprawidłowe ID"}, {status: 400});
    }

    await connectDB();

    const equipment = await Equipment.findOne({_id: id, userId}).lean();

    if (!equipment) {
      return NextResponse.json(
        {message: "Nie znaleziono sprzętu"},
        {status: 404}
      );
    }

    const items = await EquipmentReminder.find({userId, equipmentId: id})
      .sort({nextDueAt: 1, title: 1})
      .lean();

    const now = todayCalendarDate();

    return NextResponse.json(
      items.map((item) =>
        enrichEquipmentReminder(
          item as Parameters<typeof enrichEquipmentReminder>[0],
          now
        )
      ),
      {headers: {"Cache-Control": "no-store"}}
    );
  } catch (error) {
    console.error("GET equipment reminders error:", error);

    return NextResponse.json(
      {message: "Nie udało się pobrać przypomnień"},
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

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({message: "Nieprawidłowe ID"}, {status: 400});
    }

    const body = await request.json();
    const parsed = readReminderInput(body);

    if (!parsed.ok) {
      return NextResponse.json({message: parsed.message}, {status: 400});
    }

    await connectDB();

    const equipment = await Equipment.findOne({_id: id, userId}).lean();

    if (!equipment) {
      return NextResponse.json(
        {message: "Nie znaleziono sprzętu"},
        {status: 404}
      );
    }

    const item = await EquipmentReminder.create({
      userId,
      equipmentId: id,
      ...parsed.data,
    });

    return NextResponse.json(
      enrichEquipmentReminder(item.toObject(), todayCalendarDate()),
      {status: 201}
    );
  } catch (error) {
    console.error("POST equipment reminder error:", error);

    return NextResponse.json(
      {message: "Nie udało się dodać przypomnienia"},
      {status: 500}
    );
  }
}
