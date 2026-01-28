import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

type CreateTripBody = {
  from?: string;
  to?: string;
  departureTime?: string | null;
  seats?: number | string | null;
  notes?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function getNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function getBearerToken(req: Request) {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [type, token] = auth.split(" ");
  if (type !== "Bearer" || !token) return null;
  return token;
}

export async function GET(req: Request) {
  const token = getBearerToken(req);
  if (!token) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data: userRes, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userRes?.user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin
    .from("trips")
    .select("*")
    .eq("user_id", userRes.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, trips: data ?? [] });
}

export async function POST(req: Request) {
  const token = getBearerToken(req);
  if (!token) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data: userRes, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userRes?.user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const payload: CreateTripBody = isRecord(body) ? body : {};
  const from = getString(payload.from);
  const to = getString(payload.to);
  const departureTime = getString(payload.departureTime) ?? null;
  const seats = getNumber(payload.seats);
  const notes = getString(payload.notes) ?? null;

  if (!from || !to) {
    return NextResponse.json(
      { ok: false, error: "Missing required fields: from, to" },
      { status: 400 }
    );
  }

  // Who is the user? (auth.uid used by RLS)
  const insertPayload = {
    user_id: userRes.user.id,
    from_text: from,
    to_text: to,
    departure_time: departureTime,
    seats: seats ?? 1,
    notes,
  };

  const { data, error } = await supabaseAdmin
    .from("trips")
    .insert(insertPayload)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, trip: data }, { status: 201 });
}
