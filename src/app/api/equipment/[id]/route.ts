import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";
import mongoose from "mongoose";

import {readEquipmentInput} from "@/lib/equipmentHelpers";
import {connectDB} from "@/lib/mongodb";
import Equipment from "@/models/Equipment";
import EquipmentManual from "@/models/EquipmentManual";
import EquipmentReminder from "@/models/EquipmentReminder";

type RouteContext = {
  params: Promise<{id: string}>;
};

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

    const item = await Equipment.findOne({_id: id, userId}).lean();

    if (!item) {
      return NextResponse.json(
        {message: "Nie znaleziono sprzętu"},
        {status: 404}
      );
    }

    return NextResponse.json(item);
  } catch (error) {
    console.error("GET equipment error:", error);

    return NextResponse.json(
      {message: "Nie udało się pobrać sprzętu"},
      {status: 500}
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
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
    const parsed = readEquipmentInput(body);

    if (!parsed.ok) {
      return NextResponse.json({message: parsed.message}, {status: 400});
    }

    await connectDB();

    const item = await Equipment.findOneAndUpdate(
      {_id: id, userId},
      parsed.data,
      {new: true}
    );

    if (!item) {
      return NextResponse.json(
        {message: "Nie znaleziono sprzętu"},
        {status: 404}
      );
    }

    return NextResponse.json(item.toObject());
  } catch (error) {
    console.error("PUT equipment error:", error);

    return NextResponse.json(
      {message: "Nie udało się zaktualizować sprzętu"},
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

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({message: "Nieprawidłowe ID"}, {status: 400});
    }

    await connectDB();

    const item = await Equipment.findOneAndDelete({_id: id, userId});

    if (!item) {
      return NextResponse.json(
        {message: "Nie znaleziono sprzętu"},
        {status: 404}
      );
    }

    await EquipmentReminder.deleteMany({userId, equipmentId: id});
    await EquipmentManual.deleteMany({userId, equipmentId: id});

    return NextResponse.json({message: "Usunięto"});
  } catch (error) {
    console.error("DELETE equipment error:", error);

    return NextResponse.json(
      {message: "Nie udało się usunąć sprzętu"},
      {status: 500}
    );
  }
}
