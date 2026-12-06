import {auth} from "@clerk/nextjs/server";
import {NextResponse} from "next/server";

import {readEquipmentInput} from "@/lib/equipmentHelpers";
import {connectDB} from "@/lib/mongodb";
import Equipment from "@/models/Equipment";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    await connectDB();

    const items = await Equipment.find({userId}).sort({name: 1}).lean();

    return NextResponse.json(items, {
      headers: {"Cache-Control": "no-store"},
    });
  } catch (error) {
    console.error("GET equipment error:", error);

    return NextResponse.json(
      {message: "Nie udało się pobrać sprzętów"},
      {status: 500}
    );
  }
}

export async function POST(request: Request) {
  try {
    const {userId} = await auth();

    if (!userId) {
      return NextResponse.json({message: "Brak autoryzacji"}, {status: 401});
    }

    const body = await request.json();
    const parsed = readEquipmentInput(body);

    if (!parsed.ok) {
      return NextResponse.json({message: parsed.message}, {status: 400});
    }

    await connectDB();

    const item = await Equipment.create({
      userId,
      ...parsed.data,
    });

    return NextResponse.json(item.toObject(), {status: 201});
  } catch (error) {
    console.error("POST equipment error:", error);

    return NextResponse.json(
      {message: "Nie udało się dodać sprzętu"},
      {status: 500}
    );
  }
}
