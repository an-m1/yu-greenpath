import { NextResponse } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase/server";
import { rankTripRequestsForDriver } from "@/lib/trip-request-ranking";

type CreateTripBody = {
  from?: string;
  to?: string;
  departureTime?: string | null;
  seats?: number | string | null;
  notes?: string | null;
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
  auto_accept?: boolean;
  trip_template_id?: string | null;
};

type TripRow = {
  id: string;
  user_id: string;
  from_text: string;
  to_text: string;
  start_label?: string | null;
  end_label?: string | null;
  departure_time?: string | null;
  seats?: number | null;
  notes?: string | null;
  created_at?: string;
};

type TripRequestRow = {
  id: string;
  trip_id: string;
  rider_user_id: string;
  rider_name?: string | null;
  driver_user_id: string;
  driver_name?: string | null;
  requested_seats: number;
  needs_luggage: boolean;
  status: string;
  message?: string | null;
  created_at: string;
  updated_at?: string | null;
  rider_preferences_snapshot?: unknown;
  rider_start_lat?: number | null;
  rider_start_lng?: number | null;
  rider_end_lat?: number | null;
  rider_end_lng?: number | null;
};

type PublicTripRow = {
  id: string;
  user_id?: string | null;
  from_text?: string | null;
  to_text?: string | null;
  start_label?: string | null;
  end_label?: string | null;
  departure_time?: string | null;
  seats?: number | null;
  notes?: string | null;
  created_at?: string | null;
};

type CancellationRow = {
  trip_id: string;
  created_at?: string | null;
};

type TripRequestEventRow = {
  id: string;
  request_id: string;
  trip_id: string;
  actor_user_id: string;
  actor_role: "rider" | "driver";
  event_type:
    | "REQUEST_CREATED"
    | "REQUEST_UPDATED"
    | "REQUEST_CANCELLED_BY_RIDER"
    | "REQUEST_ACCEPTED"
    | "REQUEST_REJECTED"
    | "TRIP_CANCELLED_BY_DRIVER";
  metadata?: Record<string, unknown> | null;
  created_at: string;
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

function isMissingSchemaError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    (typeof error.message === "string" && error.message.includes("trip_requests"))
  );
}

function titleCaseStatus(status: string) {
  const s = status.toUpperCase();
  if (s === "PENDING") return "Pending";
  if (s === "ACCEPTED") return "Accepted";
  if (s === "REJECTED") return "Rejected";
  if (s === "CANCELLED") return "Cancelled";
  if (s === "EXPIRED") return "Expired";
  return "Pending";
}

function isMissingCancellationSchemaError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    (typeof error.message === "string" && error.message.includes("trip_cancellations"))
  );
}

function isMissingEventsSchemaError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    (typeof error.message === "string" && error.message.includes("trip_request_events"))
  );
}

async function getAuthedSupabase(req: Request) {
  const token = getBearerToken(req);
  if (!token) return { ok: false as const, res: NextResponse.json({ error: "Not authenticated" }, { status: 401 }) };

  const supabase = createSupabaseServerClientWithToken(token);
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return { ok: false as const, res: NextResponse.json({ error: "Invalid auth" }, { status: 401 }) };
  }

  return { ok: true as const, supabase, user: userData.user };
}

async function getAcceptedSeatMap(
  supabase: ReturnType<typeof createSupabaseServerClientWithToken>,
  tripIds: string[]
) {
  const seatMap = new Map<string, number>();
  if (!tripIds.length) return seatMap;

  const { data, error } = await supabase
    .from("trip_requests")
    .select("trip_id, requested_seats")
    .in("trip_id", tripIds)
    .eq("status", "ACCEPTED");

  if (error) {
    if (isMissingSchemaError(error)) return seatMap;
    throw new Error(error.message);
  }

  for (const row of (data ?? []) as Array<{ trip_id: string; requested_seats?: number | null }>) {
    const taken = Number(row.requested_seats ?? 1);
    seatMap.set(row.trip_id, (seatMap.get(row.trip_id) ?? 0) + (Number.isFinite(taken) ? taken : 1));
  }

  return seatMap;
}

export async function GET(req: Request) {
  const auth = await getAuthedSupabase(req);
  if (!auth.ok) return auth.res;

  const { data: driverTripsData, error: driverTripsErr } = await auth.supabase
    .from("trips")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (driverTripsErr) {
    return NextResponse.json({ ok: false, error: driverTripsErr.message }, { status: 500 });
  }

  const driverTrips = (driverTripsData ?? []) as TripRow[];
  const driverTripIds = driverTrips.map((t) => t.id);

  let driverRequests: TripRequestRow[] = [];
  if (driverTripIds.length) {
    const longSelect =
      "id,trip_id,rider_user_id,rider_name,driver_user_id,driver_name,requested_seats,needs_luggage,status,message,created_at,updated_at,rider_preferences_snapshot,rider_start_lat,rider_start_lng,rider_end_lat,rider_end_lng";
    const shortSelect =
      "id,trip_id,rider_user_id,rider_name,driver_user_id,driver_name,requested_seats,needs_luggage,status,message,created_at,updated_at";

    const initialQuery = await auth.supabase
      .from("trip_requests")
      .select(longSelect)
      .in("trip_id", driverTripIds)
      .order("created_at", { ascending: false });
    let data: unknown[] | null = initialQuery.data as unknown[] | null;
    let error = initialQuery.error;

    if (error?.code === "42703") {
      const retry = await auth.supabase
        .from("trip_requests")
        .select(shortSelect)
        .in("trip_id", driverTripIds)
        .order("created_at", { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error && !isMissingSchemaError(error)) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    driverRequests = ((data ?? []) as TripRequestRow[]).map((r) => ({
      ...r,
      status: String(r.status ?? "PENDING").toUpperCase(),
    }));
  }

  const riderRequestsByTrip = new Map<string, TripRequestRow[]>();
  for (const reqRow of driverRequests) {
    const current = riderRequestsByTrip.get(reqRow.trip_id) ?? [];
    current.push(reqRow);
    riderRequestsByTrip.set(reqRow.trip_id, current);
  }

  const riderPendingCount = driverRequests.filter((r) => r.status === "PENDING").length;

  let riderRequests: TripRequestRow[] = [];
  const { data: riderReqData, error: riderReqErr } = await auth.supabase
    .from("trip_requests")
    .select("id,trip_id,rider_user_id,rider_name,driver_user_id,driver_name,requested_seats,needs_luggage,status,message,created_at,updated_at")
    .eq("rider_user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (riderReqErr && !isMissingSchemaError(riderReqErr)) {
    return NextResponse.json({ ok: false, error: riderReqErr.message }, { status: 500 });
  }

  riderRequests = ((riderReqData ?? []) as TripRequestRow[]).map((r) => ({
    ...r,
    status: String(r.status ?? "PENDING").toUpperCase(),
  }));

  const riderTripIds = Array.from(new Set(riderRequests.map((r) => r.trip_id)));
  const allTripIds = Array.from(new Set([...driverTripIds, ...riderTripIds]));

  const { data: cancellationRows, error: cancellationErr } = await auth.supabase
    .from("trip_cancellations")
    .select("trip_id,created_at")
    .in("trip_id", allTripIds.length ? allTripIds : ["00000000-0000-0000-0000-000000000000"]);

  if (cancellationErr && !isMissingCancellationSchemaError(cancellationErr)) {
    return NextResponse.json({ ok: false, error: cancellationErr.message }, { status: 500 });
  }
  const cancellationMap = new Map<string, CancellationRow>(
    ((cancellationRows ?? []) as CancellationRow[]).map((c) => [c.trip_id, c])
  );

  let acceptedSeatMap: Map<string, number>;
  try {
    acceptedSeatMap = await getAcceptedSeatMap(auth.supabase, allTripIds);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to load seat inventory" },
      { status: 500 }
    );
  }

  let riderTripsMap = new Map<string, TripRow>();
  if (riderTripIds.length) {
    const { data: riderTripRows, error: riderTripsErr } = await auth.supabase
      .from("trips")
      .select("*")
      .in("id", riderTripIds);
    if (!riderTripsErr && riderTripRows) {
      riderTripsMap = new Map((riderTripRows as TripRow[]).map((t) => [t.id, t]));
    }

    const missingTripIds = riderTripIds.filter((id) => !riderTripsMap.has(id));
    if (missingTripIds.length) {
      const { data: publicRows, error: publicErr } = await auth.supabase
        .from("trips_public")
        .select("*")
        .in("id", missingTripIds);

      if (publicErr && publicErr.code !== "42P01") {
        return NextResponse.json({ ok: false, error: publicErr.message }, { status: 500 });
      }

      for (const row of (publicRows ?? []) as PublicTripRow[]) {
        riderTripsMap.set(row.id, {
          id: row.id,
          user_id: row.user_id ?? "",
          from_text: row.from_text ?? "—",
          to_text: row.to_text ?? "—",
          start_label: row.start_label ?? null,
          end_label: row.end_label ?? null,
          departure_time: row.departure_time ?? null,
          seats: row.seats ?? 1,
          notes: row.notes ?? null,
          created_at: row.created_at ?? undefined,
        });
      }
    }
  }

  const driverPayload = driverTrips.map((trip) => {
    const totalSeats = Math.max(1, Number(trip.seats ?? 1));
    const seatsTaken = acceptedSeatMap.get(trip.id) ?? 0;
    const seatsLeft = Math.max(0, totalSeats - seatsTaken);
    const tripRequests = riderRequestsByTrip.get(trip.id) ?? [];
    const byId = new Map(tripRequests.map((t) => [t.id, t]));

    const startLat = getFiniteNumber((trip as { start_lat?: unknown }).start_lat);
    const startLng = getFiniteNumber((trip as { start_lng?: unknown }).start_lng);
    const endLat = getFiniteNumber((trip as { end_lat?: unknown }).end_lat);
    const endLng = getFiniteNumber((trip as { end_lng?: unknown }).end_lng);

    let ridersOut: Array<Record<string, unknown>> = tripRequests.map((reqRow) => ({
      request_id: reqRow.id,
      rider_user_id: reqRow.rider_user_id,
      name: reqRow.rider_name ?? "Rider",
      status: reqRow.status,
      status_label: titleCaseStatus(reqRow.status),
      requested_seats: reqRow.requested_seats,
      needs_luggage: reqRow.needs_luggage,
      message: reqRow.message ?? null,
      requested_at: reqRow.created_at,
      updated_at: reqRow.updated_at ?? reqRow.created_at,
    }));

    if (
      tripRequests.length > 1 &&
      typeof startLat === "number" &&
      typeof startLng === "number" &&
      typeof endLat === "number" &&
      typeof endLng === "number"
    ) {
      try {
        const ranked = rankTripRequestsForDriver(
          tripRequests.map((tr) => ({
            id: tr.id,
            created_at: tr.created_at,
            rider_preferences_snapshot: tr.rider_preferences_snapshot,
            rider_start_lat: tr.rider_start_lat,
            rider_start_lng: tr.rider_start_lng,
            rider_end_lat: tr.rider_end_lat,
            rider_end_lng: tr.rider_end_lng,
          })),
          (trip as { driver_preferences?: unknown }).driver_preferences,
          {
            start: { lat: startLat, lng: startLng },
            end: { lat: endLat, lng: endLng },
          }
        );
        ridersOut = ranked.map((r) => {
          const row = byId.get(r.id);
          if (!row) return null;
          return {
            request_id: r.id,
            rider_user_id: row.rider_user_id,
            name: row.rider_name ?? "Rider",
            status: row.status,
            status_label: titleCaseStatus(row.status),
            requested_seats: row.requested_seats,
            needs_luggage: row.needs_luggage,
            message: row.message ?? null,
            requested_at: row.created_at,
            updated_at: row.updated_at ?? row.created_at,
            rank: r.rank,
            rank_score: r.rank_score,
            rank_reasons: r.rank_reasons,
            rank_summary: r.rank_summary,
          };
        }).filter((x): x is NonNullable<typeof x> => x !== null);
      } catch {
        // keep default order
      }
    }

    return {
      ...trip,
      role: "driver",
      status: cancellationMap.has(trip.id) ? "CANCELLED" : seatsLeft === 0 ? "FULL" : "OPEN",
      recurring_template_id: getString((trip as { trip_template_id?: unknown }).trip_template_id),
      recurrence_instance_date: getString((trip as { recurrence_instance_date?: unknown }).recurrence_instance_date),
      auto_accept: Boolean((trip as { auto_accept?: unknown }).auto_accept),
      seats_total: totalSeats,
      seats_taken: seatsTaken,
      seats_available: seatsLeft,
      riders: ridersOut,
    };
  });

  const riderPayload = riderRequests
    .map((reqRow) => {
      const trip = riderTripsMap.get(reqRow.trip_id);
      if (!trip) return null;

      const totalSeats = Math.max(1, Number(trip.seats ?? 1));
      const seatsTaken = acceptedSeatMap.get(reqRow.trip_id) ?? 0;
      const seatsLeft = Math.max(0, totalSeats - seatsTaken);
      const isTripCancelled = cancellationMap.has(reqRow.trip_id);
      const effectiveStatus = isTripCancelled ? "CANCELLED" : reqRow.status;

      return {
        ...trip,
        id: reqRow.id,
        role: "rider",
        trip_id: reqRow.trip_id,
        request_id: reqRow.id,
        status: effectiveStatus,
        status_label: isTripCancelled ? "Cancelled" : titleCaseStatus(reqRow.status),
        requested_seats: reqRow.requested_seats,
        needs_luggage: reqRow.needs_luggage,
        message: reqRow.message ?? null,
        request_created_at: reqRow.created_at,
        driver_name: reqRow.driver_name ?? "Driver",
        seats_total: totalSeats,
        seats_taken: seatsTaken,
        seats_available: seatsLeft,
        trip_cancelled_at: cancellationMap.get(reqRow.trip_id)?.created_at ?? null,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const allRequestRows = Array.from(new Map([...driverRequests, ...riderRequests].map((r) => [r.id, r])).values());
  const requestById = new Map(allRequestRows.map((r) => [r.id, r]));
  const requestIds = allRequestRows.map((r) => r.id);

  let requestEvents: TripRequestEventRow[] = [];
  if (requestIds.length > 0) {
    const { data: eventsData, error: eventsErr } = await auth.supabase
      .from("trip_request_events")
      .select("id,request_id,trip_id,actor_user_id,actor_role,event_type,metadata,created_at")
      .in("request_id", requestIds)
      .order("created_at", { ascending: false })
      .limit(200);

    if (eventsErr && !isMissingEventsSchemaError(eventsErr)) {
      return NextResponse.json({ ok: false, error: eventsErr.message }, { status: 500 });
    }
    requestEvents = (eventsData ?? []) as TripRequestEventRow[];
  }

  const driverNotifications = driverRequests
    .filter((reqRow) => reqRow.status === "PENDING" || reqRow.message === "[SYSTEM] Rider cancelled request.")
    .map((reqRow) => ({
      id: `driver-${reqRow.id}-${reqRow.updated_at ?? reqRow.created_at}`,
      scope: "driver",
      trip_id: reqRow.trip_id,
      request_id: reqRow.id,
      kind: reqRow.status === "PENDING" ? "REQUEST_PENDING" : "REQUEST_CANCELLED_BY_RIDER",
      title: reqRow.status === "PENDING" ? "New ride request" : "Rider cancelled request",
      body:
        reqRow.status === "PENDING"
          ? `${reqRow.rider_name ?? "Rider"} requested ${reqRow.requested_seats} seat(s).`
          : `${reqRow.rider_name ?? "Rider"} cancelled their request.`,
      created_at: reqRow.updated_at ?? reqRow.created_at,
    }));

  const riderNotifications = riderRequests
    .filter(
      (reqRow) =>
        reqRow.status === "ACCEPTED" ||
        reqRow.status === "REJECTED" ||
        reqRow.message === "[SYSTEM] Trip cancelled by driver."
    )
    .map((reqRow) => ({
      id: `rider-${reqRow.id}-${reqRow.updated_at ?? reqRow.created_at}`,
      scope: "rider",
      trip_id: reqRow.trip_id,
      request_id: reqRow.id,
      kind:
        reqRow.message === "[SYSTEM] Trip cancelled by driver."
          ? "TRIP_CANCELLED_BY_DRIVER"
          : reqRow.status === "ACCEPTED"
          ? "REQUEST_ACCEPTED"
          : "REQUEST_REJECTED",
      title:
        reqRow.message === "[SYSTEM] Trip cancelled by driver."
          ? "Trip cancelled by driver"
          : reqRow.status === "ACCEPTED"
          ? "Request accepted"
          : "Request rejected",
      body:
        reqRow.message === "[SYSTEM] Trip cancelled by driver."
          ? "Your matched trip was cancelled."
          : reqRow.status === "ACCEPTED"
          ? "The driver accepted your ride request."
          : "The driver rejected your ride request.",
      created_at: reqRow.updated_at ?? reqRow.created_at,
    }));

  const eventNotifications = requestEvents
    .map((eventRow) => {
      const reqRow = requestById.get(eventRow.request_id);
      if (!reqRow) return null;

      const isDriverParticipant = reqRow.driver_user_id === auth.user.id;
      const isRiderParticipant = reqRow.rider_user_id === auth.user.id;
      if (!isDriverParticipant && !isRiderParticipant) return null;

      if (eventRow.event_type === "REQUEST_UPDATED" && isDriverParticipant && eventRow.actor_role === "rider") {
        const meta = (eventRow.metadata ?? {}) as Record<string, unknown>;
        const seats = typeof meta.requested_seats === "number" ? meta.requested_seats : reqRow.requested_seats;
        const luggage = typeof meta.needs_luggage === "boolean" ? meta.needs_luggage : reqRow.needs_luggage;
        return {
          id: `driver-update-${eventRow.id}`,
          scope: "driver",
          trip_id: reqRow.trip_id,
          request_id: reqRow.id,
          kind: "REQUEST_UPDATED_BY_RIDER",
          title: "Rider updated request details.",
          body: `${reqRow.rider_name ?? "Rider"} updated to ${seats} seat(s)${luggage ? " with luggage/storage." : "."}`,
          created_at: eventRow.created_at,
        };
      }

      return null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const notificationsWithEvents = [...driverNotifications, ...riderNotifications, ...eventNotifications];
  const notifications = notificationsWithEvents.sort((a, b) => {
    const ta = Date.parse(a.created_at ?? "");
    const tb = Date.parse(b.created_at ?? "");
    const na = Number.isFinite(ta) ? ta : 0;
    const nb = Number.isFinite(tb) ? tb : 0;
    return nb - na;
  });

  return NextResponse.json({
    ok: true,
    pending_notifications: riderPendingCount,
    notifications,
    trips: [...driverPayload, ...riderPayload],
  });
}

export async function POST(req: Request) {
  const auth = await getAuthedSupabase(req);
  if (!auth.ok) return auth.res;

  const role = auth.user.user_metadata?.role;
  if (role === "rider") {
    return NextResponse.json({ ok: false, error: "Rider accounts cannot post trips." }, { status: 403 });
  }

  const requireDriverVerification = process.env.REQUIRE_DRIVER_VERIFICATION_FOR_POST === "true";
  if (requireDriverVerification) {
    const { data: prof, error: profErr } = await auth.supabase
      .from("profiles")
      .select("driver_verification_status")
      .eq("id", auth.user.id)
      .maybeSingle();
    if (!profErr && prof) {
      const status = (prof as { driver_verification_status?: string }).driver_verification_status ?? "none";
      if (status !== "verified") {
        return NextResponse.json(
          { ok: false, error: "Driver verification is required before posting trips. Complete verification in Profile." },
          { status: 403 }
        );
      }
    }
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const payload: CreateTripBody = (isRecord(body) ? body : {}) as CreateTripBody;

  const from = getString(payload.from);
  const to = getString(payload.to);
  const departureTime = getString(payload.departureTime) ?? null;
  const seats = getNumber(payload.seats);
  const notes = getString(payload.notes) ?? null;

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
  const auto_accept = Boolean(payload.auto_accept);
  const trip_template_id = typeof payload.trip_template_id === "string" ? payload.trip_template_id : null;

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

  const insertPayload: Record<string, unknown> = {
    user_id: auth.user.id,
    from_text: from!,
    to_text: to!,
    departure_time: departureTime,
    seats: seats ?? 1,
    notes,
    start_label: start_label!,
    end_label: end_label!,
    start_lat: start_lat!,
    start_lng: start_lng!,
    end_lat: end_lat!,
    end_lng: end_lng!,
    distance_m: Math.round(distance_m!),
    duration_s: Math.round(duration_s!),
    max_gap_m: Math.round(max_gap_m!),
    driver_preferences,
    auto_accept,
    trip_template_id,
  };

  if (route_geojson !== undefined) {
    insertPayload.route_geojson = route_geojson;
  }

  let { data, error } = await auth.supabase.from("trips").insert(insertPayload).select("*").single();

  if (error?.code === "42703" && (error.message.includes("auto_accept") || error.message.includes("trip_template_id"))) {
    const { auto_accept: _aa, trip_template_id: _tt, ...rest } = insertPayload;
    const retry = await auth.supabase.from("trips").insert(rest).select("*").single();
    data = retry.data;
    error = retry.error;
  }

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
      // ignore body parse failure
    }
  }

  if (!tripId) {
    return NextResponse.json({ ok: false, error: "Missing trip id" }, { status: 400 });
  }

  const { data: ownerTrip, error: ownerErr } = await auth.supabase
    .from("trips")
    .select("id")
    .eq("id", tripId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (ownerErr) {
    return NextResponse.json({ ok: false, error: ownerErr.message }, { status: 500 });
  }
  if (!ownerTrip) {
    return NextResponse.json({ ok: false, error: "Trip not found" }, { status: 404 });
  }

  const { error: cancelTripErr } = await auth.supabase
    .from("trip_cancellations")
    .upsert(
      {
        trip_id: tripId,
        cancelled_by_user_id: auth.user.id,
      },
      { onConflict: "trip_id" }
    );
  if (cancelTripErr && !isMissingCancellationSchemaError(cancelTripErr)) {
    return NextResponse.json({ ok: false, error: cancelTripErr.message }, { status: 500 });
  }

  const { data: cancelledRequests, error: cancelReqErr } = await auth.supabase
    .from("trip_requests")
    .update({ status: "CANCELLED", message: "[SYSTEM] Trip cancelled by driver." })
    .eq("trip_id", tripId)
    .in("status", ["PENDING", "ACCEPTED"])
    .select("id,trip_id");
  if (cancelReqErr && !isMissingSchemaError(cancelReqErr)) {
    return NextResponse.json({ ok: false, error: cancelReqErr.message }, { status: 500 });
  }

  if ((cancelledRequests ?? []).length > 0) {
    const eventRows = (cancelledRequests as Array<{ id: string; trip_id: string }>).map((r) => ({
      request_id: r.id,
      trip_id: r.trip_id,
      actor_user_id: auth.user.id,
      actor_role: "driver",
      event_type: "TRIP_CANCELLED_BY_DRIVER",
      metadata: {},
    }));

    const { error: eventErr } = await auth.supabase.from("trip_request_events").insert(eventRows);
    if (eventErr && !isMissingEventsSchemaError(eventErr)) {
      return NextResponse.json({ ok: false, error: eventErr.message }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true, deletedId: tripId });
}
