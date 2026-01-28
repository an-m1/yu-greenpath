import { NextResponse } from "next/server";

type ConfirmRequest = {
  tripId: string;
  matchedTripId: string;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<ConfirmRequest>;

    if (!body.tripId || !body.matchedTripId) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields: tripId, matchedTripId" },
        { status: 400 }
      );
    }

    // TODO: write "confirmed match" to DB
    const confirmationId = crypto.randomUUID();

    return NextResponse.json({
      ok: true,
      confirmation: {
        id: confirmationId,
        tripId: body.tripId,
        matchedTripId: body.matchedTripId,
        status: "confirmed",
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 }
    );
  }
}
