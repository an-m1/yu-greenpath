import { NextResponse } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase/server";

type RequestStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "EXPIRED";

type CreateRideRequestBody = {
  trip_id?: string;
  requested_seats?: number;
  passenger_count?: number;
  needs_luggage?: boolean;
  needs_storage?: boolean;
  message?: string | null;
};

type UpdateRideRequestBody = {
  id?: string;
  action?: "ACCEPT" | "REJECT" | "CANCEL" | "UPDATE";
  requested_seats?: number;
  passenger_count?: number;
  needs_luggage?: boolean;
  needs_storage?: boolean;
  message?: string | null;
};

type TripRow = {
  id: string;
  user_id: string;
  seats: number | null;
  departure_time: string | null;
  start_label?: string | null;
  end_label?: string | null;
};

type PublicTripRow = {
  id: string;
  user_id?: string | null;
  seats?: number | null;
  departure_time?: string | null;
  start_label?: string | null;
  end_label?: string | null;
};

type TripRequestRow = {
  id: string;
  trip_id: string;
  rider_user_id: string;
  driver_user_id: string;
  requested_seats: number;
  needs_luggage: boolean;
  status: RequestStatus;
  rider_name?: string | null;
  driver_name?: string | null;
  message?: string | null;
  created_at: string;
};

type TripRequestEventType =
  | "REQUEST_CREATED"
  | "REQUEST_UPDATED"
  | "REQUEST_CANCELLED_BY_RIDER"
  | "REQUEST_ACCEPTED"
  | "REQUEST_REJECTED"
  | "TRIP_CANCELLED_BY_DRIVER";

function getBearerToken(req: Request) {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [type, token] = auth.split(" ");
  if (type !== "Bearer" || !token) return null;
  return token;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMissingSchemaError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    (typeof error.message === "string" && error.message.includes("trip_requests"))
  );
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

function isMissingAcceptFnError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42883" ||
    (typeof error.message === "string" && error.message.includes("accept_trip_request_atomic"))
  );
}

function getDisplayName(user: { email?: string | null; user_metadata?: Record<string, unknown> }) {
  const meta = user.user_metadata ?? {};
  const fullName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    null;
  if (fullName) return fullName;
  const email = user.email ?? "";
  return email.includes("@") ? email.split("@")[0] : "User";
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

async function getSeatInventory(
  supabase: ReturnType<typeof createSupabaseServerClientWithToken>,
  tripId: string,
  excludeRequestId?: string
) {
  const { data: cancellation, error: cancellationErr } = await supabase
    .from("trip_cancellations")
    .select("trip_id")
    .eq("trip_id", tripId)
    .maybeSingle();
  if (cancellationErr && !isMissingCancellationSchemaError(cancellationErr)) {
    throw new Error(cancellationErr.message);
  }
  if (cancellation) {
    throw new Error("Trip has been cancelled by the driver.");
  }

  const { data: privateTripData, error: privateTripErr } = await supabase
    .from("trips")
    .select("id,user_id,seats,departure_time,start_label,end_label")
    .eq("id", tripId)
    .maybeSingle();

  let tripData = privateTripData as TripRow | null;

  if (!tripData) {
    const { data: publicTripData, error: publicTripErr } = await supabase
      .from("trips_public")
      .select("id,user_id,seats,departure_time,start_label,end_label")
      .eq("id", tripId)
      .maybeSingle();

    if (publicTripErr) {
      throw new Error(publicTripErr.message);
    }

    if (!publicTripData) {
      if (privateTripErr) throw new Error(privateTripErr.message);
      throw new Error("Trip not found");
    }

    const publicTrip = publicTripData as PublicTripRow;
    const publicDriverId = typeof publicTrip.user_id === "string" ? publicTrip.user_id : "";
    if (!publicDriverId) {
      throw new Error("Trip is missing driver information");
    }

    tripData = {
      id: publicTrip.id,
      user_id: publicDriverId,
      seats: typeof publicTrip.seats === "number" ? publicTrip.seats : 1,
      departure_time: publicTrip.departure_time ?? null,
      start_label: publicTrip.start_label ?? null,
      end_label: publicTrip.end_label ?? null,
    };
  }

  let requestQuery = supabase
    .from("trip_requests")
    .select("id,requested_seats")
    .eq("trip_id", tripId)
    .eq("status", "ACCEPTED");

  if (excludeRequestId) {
    requestQuery = requestQuery.neq("id", excludeRequestId);
  }

  const { data: acceptedRows, error: acceptedErr } = await requestQuery;
  if (acceptedErr) {
    if (isMissingSchemaError(acceptedErr)) {
      return {
        trip: tripData,
        seatsTotal: Math.max(1, Number(tripData.seats ?? 1)),
        seatsTaken: 0,
        seatsLeft: Math.max(1, Number(tripData.seats ?? 1)),
      };
    }
    throw new Error(acceptedErr.message);
  }

  const seatsTotal = Math.max(1, Number(tripData.seats ?? 1));
  const seatsTaken = (acceptedRows ?? []).reduce((sum, row) => {
    const n = Number(row.requested_seats ?? 1);
    return sum + (Number.isFinite(n) ? n : 1);
  }, 0);

  return {
    trip: tripData,
    seatsTotal,
    seatsTaken,
    seatsLeft: Math.max(0, seatsTotal - seatsTaken),
  };
}

async function appendRequestEvent(
  supabase: ReturnType<typeof createSupabaseServerClientWithToken>,
  params: {
    requestId: string;
    tripId: string;
    actorUserId: string;
    actorRole: "rider" | "driver";
    eventType: TripRequestEventType;
    metadata?: Record<string, unknown>;
  }
) {
  const { error } = await supabase.from("trip_request_events").insert({
    request_id: params.requestId,
    trip_id: params.tripId,
    actor_user_id: params.actorUserId,
    actor_role: params.actorRole,
    event_type: params.eventType,
    metadata: params.metadata ?? {},
  });
  if (error && !isMissingEventsSchemaError(error)) {
    throw new Error(error.message);
  }
}

export async function GET(req: Request) {
  const auth = await getAuthedSupabase(req);
  if (!auth.ok) return auth.res;

  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") ?? "all";

  let query = auth.supabase
    .from("trip_requests")
    .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (scope === "driver") {
    query = query.eq("driver_user_id", auth.user.id);
  } else if (scope === "rider") {
    query = query.eq("rider_user_id", auth.user.id);
  } else {
    query = query.or(`driver_user_id.eq.${auth.user.id},rider_user_id.eq.${auth.user.id}`);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json({ ok: false, error: "trip_requests table is missing. Run the SQL migration first." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, requests: data ?? [] });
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

  const payload = (isRecord(body) ? body : {}) as CreateRideRequestBody;
  const tripId = typeof payload.trip_id === "string" ? payload.trip_id : "";
  const requestedSeats = Math.max(
    1,
    Math.floor(Number(payload.passenger_count ?? payload.requested_seats ?? 1))
  );
  const needsLuggage = Boolean(payload.needs_storage ?? payload.needs_luggage);
  const message = typeof payload.message === "string" ? payload.message.trim().slice(0, 500) : null;

  if (!tripId) {
    return NextResponse.json({ ok: false, error: "Missing trip_id" }, { status: 400 });
  }

  if (!Number.isFinite(requestedSeats) || requestedSeats < 1) {
    return NextResponse.json({ ok: false, error: "requested_seats must be at least 1" }, { status: 400 });
  }

  let inventory;
  try {
    inventory = await getSeatInventory(auth.supabase, tripId);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Trip not found" },
      { status: 404 }
    );
  }

  if (inventory.trip.user_id === auth.user.id) {
    return NextResponse.json({ ok: false, error: "You cannot request your own trip." }, { status: 400 });
  }

  if (inventory.seatsLeft <= 0) {
    return NextResponse.json({ ok: false, error: "Trip is full." }, { status: 409 });
  }

  if (requestedSeats > inventory.seatsLeft) {
    return NextResponse.json(
      { ok: false, error: `Only ${inventory.seatsLeft} seat${inventory.seatsLeft === 1 ? "" : "s"} left.` },
      { status: 409 }
    );
  }

  const { data: existingActive, error: activeErr } = await auth.supabase
    .from("trip_requests")
    .select("id,status")
    .eq("trip_id", tripId)
    .eq("rider_user_id", auth.user.id)
    .in("status", ["PENDING", "ACCEPTED"])
    .limit(1)
    .maybeSingle();

  if (activeErr) {
    if (isMissingSchemaError(activeErr)) {
      return NextResponse.json({ ok: false, error: "trip_requests table is missing. Run the SQL migration first." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: activeErr.message }, { status: 500 });
  }

  if (existingActive) {
    return NextResponse.json({ ok: false, error: "You already have an active request for this trip." }, { status: 409 });
  }

  const riderName = getDisplayName(auth.user);

  const { data: created, error: createErr } = await auth.supabase
    .from("trip_requests")
    .insert({
      trip_id: tripId,
      rider_user_id: auth.user.id,
      driver_user_id: inventory.trip.user_id,
      rider_name: riderName,
      requested_seats: requestedSeats,
      needs_luggage: needsLuggage,
      message,
      status: "PENDING",
    })
    .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
    .single();

  if (createErr) {
    if (isMissingSchemaError(createErr)) {
      return NextResponse.json({ ok: false, error: "trip_requests table is missing. Run the SQL migration first." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: createErr.message }, { status: 500 });
  }

  try {
    await appendRequestEvent(auth.supabase, {
      requestId: created.id,
      tripId: created.trip_id,
      actorUserId: auth.user.id,
      actorRole: "rider",
      eventType: "REQUEST_CREATED",
      metadata: {
        requested_seats: requestedSeats,
        needs_luggage: needsLuggage,
      },
    });
  } catch (eventErr) {
    return NextResponse.json(
      { ok: false, error: eventErr instanceof Error ? eventErr.message : "Failed to write request event" },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      request: created,
      seats_total: inventory.seatsTotal,
      seats_taken: inventory.seatsTaken,
      seats_left: inventory.seatsLeft,
    },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const auth = await getAuthedSupabase(req);
  if (!auth.ok) return auth.res;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const payload = (isRecord(body) ? body : {}) as UpdateRideRequestBody;
  const requestId = typeof payload.id === "string" ? payload.id : "";
  const action = typeof payload.action === "string" ? payload.action.toUpperCase() : "";
  const nextSeats = Number(payload.passenger_count ?? payload.requested_seats ?? 1);
  const nextNeedsLuggage = Boolean(payload.needs_storage ?? payload.needs_luggage);
  const nextMessage = typeof payload.message === "string" ? payload.message.trim().slice(0, 500) : null;

  if (!requestId || !["ACCEPT", "REJECT", "CANCEL", "UPDATE"].includes(action)) {
    return NextResponse.json({ ok: false, error: "Provide id and action (ACCEPT, REJECT, CANCEL, UPDATE)." }, { status: 400 });
  }

  const { data: requestRow, error: reqErr } = await auth.supabase
    .from("trip_requests")
    .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
    .eq("id", requestId)
    .maybeSingle();

  if (reqErr) {
    if (isMissingSchemaError(reqErr)) {
      return NextResponse.json({ ok: false, error: "trip_requests table is missing. Run the SQL migration first." }, { status: 500 });
    }
    return NextResponse.json({ ok: false, error: reqErr.message }, { status: 500 });
  }

  if (!requestRow) {
    return NextResponse.json({ ok: false, error: "Ride request not found." }, { status: 404 });
  }

  const requestData = requestRow as TripRequestRow;

  if (action === "UPDATE") {
    if (requestData.rider_user_id !== auth.user.id) {
      return NextResponse.json({ ok: false, error: "Only the rider can edit this request." }, { status: 403 });
    }
    if (requestData.status !== "PENDING" && requestData.status !== "ACCEPTED") {
      return NextResponse.json({ ok: false, error: `Cannot edit request in ${requestData.status} state.` }, { status: 409 });
    }
    if (!Number.isFinite(nextSeats) || nextSeats < 1) {
      return NextResponse.json({ ok: false, error: "requested_seats must be at least 1." }, { status: 400 });
    }

    if (requestData.status === "ACCEPTED") {
      let departureTime: string | null = null;
      const { data: tripRow, error: tripErr } = await auth.supabase
        .from("trips")
        .select("departure_time")
        .eq("id", requestData.trip_id)
        .maybeSingle();
      if (tripErr && tripErr.code !== "42501") {
        return NextResponse.json({ ok: false, error: tripErr.message }, { status: 500 });
      }
      departureTime = tripRow?.departure_time ?? null;
      if (!departureTime) {
        const { data: publicTrip, error: publicTripErr } = await auth.supabase
          .from("trips_public")
          .select("departure_time")
          .eq("id", requestData.trip_id)
          .maybeSingle();
        if (publicTripErr && publicTripErr.code !== "42P01") {
          return NextResponse.json({ ok: false, error: publicTripErr.message }, { status: 500 });
        }
        departureTime = publicTrip?.departure_time ?? null;
      }
      if (departureTime) {
        const departureMs = Date.parse(String(departureTime));
        if (Number.isFinite(departureMs) && departureMs <= Date.now()) {
          return NextResponse.json(
            { ok: false, error: "Cannot edit an accepted request after trip departure." },
            { status: 409 }
          );
        }
      }
    }

    let inventory;
    try {
      inventory = await getSeatInventory(auth.supabase, requestData.trip_id, requestData.id);
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Failed to validate seats" },
        { status: 500 }
      );
    }

    if (nextSeats > inventory.seatsLeft) {
      return NextResponse.json(
        {
          ok: false,
          error: `Not enough seats left. Requested ${nextSeats}, only ${inventory.seatsLeft} left.`,
        },
        { status: 409 }
      );
    }

    const { data: updated, error: updateErr } = await auth.supabase
      .from("trip_requests")
      .update({
        requested_seats: Math.floor(nextSeats),
        needs_luggage: nextNeedsLuggage,
        message: nextMessage,
      })
      .eq("id", requestData.id)
      .in("status", ["PENDING", "ACCEPTED"])
      .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
      .single();

    if (updateErr) {
      return NextResponse.json({ ok: false, error: updateErr.message }, { status: 500 });
    }

    try {
      await appendRequestEvent(auth.supabase, {
        requestId: updated.id,
        tripId: updated.trip_id,
        actorUserId: auth.user.id,
        actorRole: "rider",
        eventType: "REQUEST_UPDATED",
        metadata: {
          requested_seats: Math.floor(nextSeats),
          needs_luggage: nextNeedsLuggage,
          message: nextMessage,
        },
      });
    } catch (eventErr) {
      return NextResponse.json(
        { ok: false, error: eventErr instanceof Error ? eventErr.message : "Failed to write request event" },
        { status: 500 }
      );
    }

    const updatedInventory = await getSeatInventory(auth.supabase, requestData.trip_id);

    return NextResponse.json({
      ok: true,
      request: updated,
      seats_total: updatedInventory.seatsTotal,
      seats_taken: updatedInventory.seatsTaken,
      seats_left: updatedInventory.seatsLeft,
    });
  }

  if (action === "ACCEPT" || action === "REJECT") {
    if (requestData.driver_user_id !== auth.user.id) {
      return NextResponse.json({ ok: false, error: "Only the driver can review this request." }, { status: 403 });
    }
    if (requestData.status !== "PENDING") {
      return NextResponse.json({ ok: false, error: `Request is already ${requestData.status}.` }, { status: 409 });
    }

    let updated:
      | {
          id: string;
          trip_id: string;
          rider_user_id: string;
          driver_user_id: string;
          requested_seats: number;
          needs_luggage: boolean;
          status: RequestStatus;
          rider_name?: string | null;
          driver_name?: string | null;
          message?: string | null;
          created_at: string;
        }
      | null = null;

    if (action === "ACCEPT") {
      const { data: acceptData, error: acceptErr } = await auth.supabase.rpc("accept_trip_request_atomic", {
        p_request_id: requestData.id,
        p_driver_user_id: auth.user.id,
      });

      if (acceptErr && !isMissingAcceptFnError(acceptErr)) {
        return NextResponse.json({ ok: false, error: acceptErr.message }, { status: 500 });
      }

      if (!acceptErr && Array.isArray(acceptData) && acceptData.length > 0) {
        const r = acceptData[0] as { ok?: boolean; error?: string };
        if (!r.ok) {
          return NextResponse.json({ ok: false, error: r.error || "Unable to accept request" }, { status: 409 });
        }

        const { data: updatedRow, error: updatedErr } = await auth.supabase
          .from("trip_requests")
          .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
          .eq("id", requestData.id)
          .maybeSingle();
        if (updatedErr || !updatedRow) {
          return NextResponse.json(
            { ok: false, error: updatedErr?.message || "Failed to load accepted request" },
            { status: 500 }
          );
        }
        updated = updatedRow;
      } else {
        // Fallback for environments where the atomic DB function is not yet applied.
        let inventory;
        try {
          inventory = await getSeatInventory(auth.supabase, requestData.trip_id, requestData.id);
        } catch (err) {
          return NextResponse.json(
            { ok: false, error: err instanceof Error ? err.message : "Failed to validate seats" },
            { status: 500 }
          );
        }

        if (requestData.requested_seats > inventory.seatsLeft) {
          return NextResponse.json(
            {
              ok: false,
              error: `Not enough seats left. Requested ${requestData.requested_seats}, only ${inventory.seatsLeft} left.`,
            },
            { status: 409 }
          );
        }

        const { data: updatedRow, error: updateErr } = await auth.supabase
          .from("trip_requests")
          .update({ status: "ACCEPTED" })
          .eq("id", requestData.id)
          .eq("status", "PENDING")
          .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
          .single();
        if (updateErr) {
          return NextResponse.json({ ok: false, error: updateErr.message }, { status: 500 });
        }
        updated = updatedRow;
      }
    } else {
      const { data: updatedRow, error: updateErr } = await auth.supabase
        .from("trip_requests")
        .update({ status: "REJECTED" })
        .eq("id", requestData.id)
        .eq("status", "PENDING")
        .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
        .single();
      if (updateErr) {
        return NextResponse.json({ ok: false, error: updateErr.message }, { status: 500 });
      }
      updated = updatedRow;
    }

    try {
      await appendRequestEvent(auth.supabase, {
        requestId: updated.id,
        tripId: updated.trip_id,
        actorUserId: auth.user.id,
        actorRole: "driver",
        eventType: action === "ACCEPT" ? "REQUEST_ACCEPTED" : "REQUEST_REJECTED",
      });
    } catch (eventErr) {
      return NextResponse.json(
        { ok: false, error: eventErr instanceof Error ? eventErr.message : "Failed to write request event" },
        { status: 500 }
      );
    }

    const inventory = await getSeatInventory(auth.supabase, requestData.trip_id);

    return NextResponse.json({
      ok: true,
      request: updated,
      seats_total: inventory.seatsTotal,
      seats_taken: inventory.seatsTaken,
      seats_left: inventory.seatsLeft,
    });
  }

  if (requestData.rider_user_id !== auth.user.id) {
    return NextResponse.json({ ok: false, error: "Only the rider can cancel this request." }, { status: 403 });
  }

  if (requestData.status !== "PENDING" && requestData.status !== "ACCEPTED") {
    return NextResponse.json({ ok: false, error: `Cannot cancel request in ${requestData.status} state.` }, { status: 409 });
  }

  let departureTime: string | null = null;
  const { data: tripRow, error: tripErr } = await auth.supabase
    .from("trips")
    .select("departure_time")
    .eq("id", requestData.trip_id)
    .maybeSingle();

  if (tripErr && tripErr.code !== "42501") {
    return NextResponse.json({ ok: false, error: tripErr.message }, { status: 500 });
  }

  departureTime = tripRow?.departure_time ?? null;
  if (!departureTime) {
    const { data: publicTrip, error: publicTripErr } = await auth.supabase
      .from("trips_public")
      .select("departure_time")
      .eq("id", requestData.trip_id)
      .maybeSingle();

    if (publicTripErr && publicTripErr.code !== "42P01") {
      return NextResponse.json({ ok: false, error: publicTripErr.message }, { status: 500 });
    }
    departureTime = publicTrip?.departure_time ?? null;
  }

  if (requestData.status === "ACCEPTED" && departureTime) {
    const departureMs = Date.parse(String(departureTime));
    if (Number.isFinite(departureMs) && departureMs <= Date.now()) {
      return NextResponse.json(
        { ok: false, error: "Cannot cancel an accepted request after trip departure." },
        { status: 409 }
      );
    }
  }

  const { data: updated, error: updateErr } = await auth.supabase
    .from("trip_requests")
    .update({ status: "CANCELLED", message: "[SYSTEM] Rider cancelled request." })
    .eq("id", requestData.id)
    .in("status", ["PENDING", "ACCEPTED"])
    .select("id,trip_id,rider_user_id,driver_user_id,requested_seats,needs_luggage,status,rider_name,driver_name,message,created_at")
    .single();

  if (updateErr) {
    return NextResponse.json({ ok: false, error: updateErr.message }, { status: 500 });
  }

  try {
    await appendRequestEvent(auth.supabase, {
      requestId: updated.id,
      tripId: updated.trip_id,
      actorUserId: auth.user.id,
      actorRole: "rider",
      eventType: "REQUEST_CANCELLED_BY_RIDER",
    });
  } catch (eventErr) {
    return NextResponse.json(
      { ok: false, error: eventErr instanceof Error ? eventErr.message : "Failed to write request event" },
      { status: 500 }
    );
  }

  const inventory = await getSeatInventory(auth.supabase, requestData.trip_id);

  return NextResponse.json({
    ok: true,
    request: updated,
    seats_total: inventory.seatsTotal,
    seats_taken: inventory.seatsTaken,
    seats_left: inventory.seatsLeft,
  });
}
