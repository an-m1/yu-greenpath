import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

type TripRow = {
  id: string;
  created_at: string;
  from_text: string;
  to_text: string;
  departure_time: string | null;
};

export async function GET() {
  const { data, error } = await supabaseServer
    .from("trips")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, trips: (data ?? []) as TripRow[] });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      from: string;
      to: string;
      departureTime?: string; // ISO string
    };

    if (!body.from || !body.to) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields: from, to" },
        { status: 400 }
      );
    }

    const insertPayload = {
      from_text: body.from,
      to_text: body.to,
      departure_time: body.departureTime ?? null,
    };

    const { data, error } = await supabaseServer
      .from("trips")
      .insert(insertPayload)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, trip: data }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }
}
