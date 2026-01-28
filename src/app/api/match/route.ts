import { NextResponse } from "next/server";

type MatchRequest = {
  tripId?: string; // optional if you're matching from raw inputs
  from: string;
  to: string;
  departureTime?: string;
};

type MatchResult = {
  candidateTripId: string;
  score: number; // 0..1
  reasons: string[];
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<MatchRequest>;

    if (!body.from || !body.to) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields: from, to" },
        { status: 400 }
      );
    }

    // TODO: load candidate trips from DB and compute real scores
    const matches: MatchResult[] = [
      {
        candidateTripId: "example-candidate-id",
        score: 0.82,
        reasons: ["Similar route", "Similar time window"],
      },
    ];

    // Sort best-first (real code should do this after scoring)
    matches.sort((a, b) => b.score - a.score);

    return NextResponse.json({ ok: true, matches });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 }
    );
  }
}
