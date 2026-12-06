import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";
import mongoose from "mongoose";

import {todayCalendarDate} from "@/lib/calculateCurrentStock";
import {
  addMonths,
  addWeeks,
  enrichEquipmentReminder,
  parseRequiredDate,
} from "@/lib/equipmentHelpers";
import {connectDB} from "@/lib/mongodb";
import EquipmentReminder from "@/models/EquipmentReminder";

type RouteContext = {
  params: Promise<{id: string; reminderId: string}>;
};

export async function POST(request: Request, context: RouteContext) {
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

    const body = await request.json().catch(() => null);
    const done = body?.done;

    if (done !== true && done !== false) {
      return NextResponse.json(
        {message: "Potwierdź, czy przypomnienie zostało wykonane"},
        {status: 400}
      );
    }

    const completedAt = parseRequiredDate(body?.completedAt);

    if (!completedAt) {
      return NextResponse.json(
        {message: "Podaj datę potwierdzenia"},
        {status: 400}
      );
    }

    const today = todayCalendarDate();

    if (completedAt.getTime() > today.getTime()) {
      return NextResponse.json(
        {message: "Data potwierdzenia nie może być w przyszłości"},
        {status: 400}
      );
    }

    await connectDB();

    const existing = await EquipmentReminder.findOne({
      _id: reminderId,
      equipmentId: id,
      userId,
      reminderDismissed: {$ne: true},
      outcome: null,
    });

    if (!existing) {
      return NextResponse.json(
        {message: "Nie znaleziono otwartego przypomnienia"},
        {status: 404}
      );
    }

    if (!existing.nextDueAt) {
      return NextResponse.json(
        {message: "Brak terminu do potwierdzenia"},
        {status: 400}
      );
    }

    const weeks = Number(existing.intervalWeeks);
    const months = Number(existing.intervalMonths);
    const hasWeekCycle = Number.isFinite(weeks) && weeks > 0;
    const hasMonthCycle = Number.isFinite(months) && months > 0;
    const outcome = done ? "done" : "missed";

    const closed = await EquipmentReminder.findOneAndUpdate(
      {
        _id: reminderId,
        equipmentId: id,
        userId,
        reminderDismissed: {$ne: true},
        outcome: null,
      },
      {
        outcome,
        completedAt,
        lastDoneAt: done ? completedAt : existing.lastDoneAt,
        reminderDismissed: true,
      },
      {new: true}
    );

    if (!closed) {
      return NextResponse.json(
        {message: "Nie znaleziono otwartego przypomnienia"},
        {status: 404}
      );
    }

    if (hasWeekCycle || hasMonthCycle) {
      const base = done ? completedAt : existing.nextDueAt;
      const nextDueAt = hasWeekCycle
        ? addWeeks(base, weeks)
        : addMonths(base, months);

      try {
        await EquipmentReminder.create({
          userId,
          equipmentId: id,
          title: existing.title,
          notes: existing.notes || "",
          intervalWeeks: hasWeekCycle ? weeks : null,
          intervalMonths: hasMonthCycle ? months : null,
          lastDoneAt: done ? completedAt : existing.lastDoneAt,
          nextDueAt,
          outcome: null,
          completedAt: null,
          reminderDismissed: false,
        });
      } catch (createError) {
        await EquipmentReminder.updateOne(
          {_id: reminderId, equipmentId: id, userId},
          {
            outcome: null,
            completedAt: null,
            lastDoneAt: existing.lastDoneAt,
            reminderDismissed: false,
          }
        );
        throw createError;
      }
    }

    return NextResponse.json(
      enrichEquipmentReminder(closed.toObject(), today)
    );
  } catch (error) {
    console.error("POST complete equipment reminder error:", error);

    return NextResponse.json(
      {message: "Nie udało się zapisać potwierdzenia"},
      {status: 500}
    );
  }
}
