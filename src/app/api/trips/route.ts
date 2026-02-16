// app/api/trips/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase/server";

type CreateTripBody = {
  // "simple" trip fields
  from?: string;
  to?: string;
  departureTime?: string | null;
  seats?: number | string | null;
  notes?: string | null;

  // "route" trip fields
  start_label?: string;
  end_label?: string;
  start_lat?: number;
  start_lng?: number;
  end_lat?: number;
  end_lng?: number;
  distance_m?: number | null;
  duration_s?: number | null;
  route_geojson?: unknown;
  max_gap_m?: number | null;
  driver_preferences?: unknown;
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

function getFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function isLineString(value: unknown): value is { type: "LineString"; coordinates: [number, number][] } {
  if (!value || typeof value !== "object") return false;
  const v = value as { type?: unknown; coordinates?: unknown };
  if (v.type !== "LineString" || !Array.isArray(v.coordinates)) return false;
  return v.coordinates.every(
    (c) =>
      Array.isArray(c) &&
      c.length === 2 &&
      typeof c[0] === "number" &&
      Number.isFinite(c[0]) &&
      typeof c[1] === "number" &&
      Number.isFinite(c[1])
  );
}

function getBearerToken(req: Request) {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [type, token] = auth.split(" ");
  if (type !== "Bearer" || !token) return null;
  return token;
}

async function getAuthedSupabase(req: Request) {
  const token = getBearerToken(req);
  if (!token) return { ok: false as const, res: NextResponse.json({ error: "Not authenticated" }, { status: 401 }) };

  const supabase = createSupabaseServerClientWithToken(token);

  // Validate user from the token
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return { ok: false as const, res: NextResponse.json({ error: "Invalid auth" }, { status: 401 }) };
  }

  const role = userData.user.user_metadata?.role;
  if (role === "rider") {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Rider accounts cannot post trips." }, { status: 403 }),
    };
  }

  return { ok: true as const, supabase, user: userData.user };
}

export async function GET(req: Request) {
  const auth = await getAuthedSupabase(req);
  if (!auth.ok) return auth.res;

  const { data, error } = await auth.supabase
    .from("trips")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, trips: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await getAuthedSupabase(req);
  if (!auth.ok) return auth.res;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const payload: CreateTripBody = (isRecord(body) ? body : {}) as CreateTripBody;

  // --- Parse "simple" fields ---
  const from = getString(payload.from);
  const to = getString(payload.to);
  const departureTime = getString(payload.departureTime) ?? null;
  const seats = getNumber(payload.seats);
  const notes = getString(payload.notes) ?? null;

  // --- Parse "route" fields ---
  const start_label = getString(payload.start_label);
  const end_label = getString(payload.end_label);
  const start_lat = getFiniteNumber(payload.start_lat);
  const start_lng = getFiniteNumber(payload.start_lng);
  const end_lat = getFiniteNumber(payload.end_lat);
  const end_lng = getFiniteNumber(payload.end_lng);
  const distance_m = getFiniteNumber(payload.distance_m);
  const duration_s = getFiniteNumber(payload.duration_s);
  const route_geojson = payload.route_geojson;
  const max_gap_m = getFiniteNumber(payload.max_gap_m);
  const driver_preferences = isRecord(payload.driver_preferences) ? payload.driver_preferences : null;

  const hasSimple = !!from && !!to;
  const hasRoute =
    !!start_label &&
    !!end_label &&
    [start_lat, start_lng, end_lat, end_lng].every((n) => typeof n === "number" && Number.isFinite(n));
  const hasMetrics =
    typeof distance_m === "number" &&
    typeof duration_s === "number" &&
    distance_m > 0 &&
    duration_s > 0;
  const hasGap = typeof max_gap_m === "number" && max_gap_m > 0;

  if (!hasSimple || !hasRoute || !hasMetrics || !hasGap) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Missing/invalid fields. Required: (from, to), (start_label, end_label, start_lat, start_lng, end_lat, end_lng), positive distance_m/duration_s, and positive max_gap_m.",
      },
      { status: 400 }
    );
  }

  if (route_geojson !== undefined && route_geojson !== null && !isLineString(route_geojson)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid route_geojson. Expected a GeoJSON LineString.",
      },
      { status: 400 }
    );
  }

  // Build insert object (supports either shape or both)
  const insertPayload: Record<string, unknown> = {
    user_id: auth.user.id,
  };

  insertPayload.from_text = from!;
  insertPayload.to_text = to!;
  insertPayload.departure_time = departureTime;
  insertPayload.seats = seats ?? 1;
  insertPayload.notes = notes;

  insertPayload.start_label = start_label!;
  insertPayload.end_label = end_label!;
  insertPayload.start_lat = start_lat!;
  insertPayload.start_lng = start_lng!;
  insertPayload.end_lat = end_lat!;
  insertPayload.end_lng = end_lng!;
  insertPayload.distance_m = Math.round(distance_m!);
  insertPayload.duration_s = Math.round(duration_s!);
  insertPayload.max_gap_m = Math.round(max_gap_m!);
  insertPayload.driver_preferences = driver_preferences;
  if (route_geojson !== undefined) {
    insertPayload.route_geojson = route_geojson;
  }

  const { data, error } = await auth.supabase
    .from("trips")
    .insert(insertPayload)
    .select("*")
    .single();

  if (error) {
    if (error.code === "42703" && error.message.includes("driver_preferences")) {
      return NextResponse.json(
        { ok: false, error: "Database is missing trips.driver_preferences. Run the SQL migration for preferences support." },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, trip: data }, { status: 201 });
}

export async function DELETE(req: Request) {
  const auth = await getAuthedSupabase(req);
  if (!auth.ok) return auth.res;

  const url = new URL(req.url);
  let tripId = url.searchParams.get("id");

  if (!tripId) {
    try {
      const body: unknown = await req.json();
      if (isRecord(body) && typeof body.id === "string") {
        tripId = body.id;
      }
    } catch {
      // ignore body parse failure; handled by validation below
    }
  }

  if (!tripId) {
    return NextResponse.json({ ok: false, error: "Missing trip id" }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("trips")
    .delete()
    .eq("id", tripId)
    .eq("user_id", auth.user.id)
    .select("id");

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  if (!data || data.length === 0) {
    return NextResponse.json({ ok: false, error: "Trip not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, deletedId: tripId });
}
