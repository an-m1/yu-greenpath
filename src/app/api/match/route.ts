// app/api/trips/match/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase/server";
import {
  matchRiderToDrivers,
  estimateDetourKm,
  type PreferenceLevel,
  type TimeWindow,
  type TripOffer,
  type TripRequest,
  type UserProfile,
} from "@/lib/matching";
import {
  defaultRidePreferences,
  parseRidePreferences,
  preferenceSoftAlignment,
  type RidePreferences,
} from "@/lib/preferences-schema";
import { summarizeMatchForUser } from "@/lib/match-explanations";
import { evaluateHardPreferenceCompatibility } from "@/lib/request-compatibility";

/**
 * Combined route module:
 * - POST: text-based matching against `trips_public`
 * - GET: coordinate-based matching against `trips` (requires Bearer token)
 */

function getBearerToken(req: Request) {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  const [type, token] = auth.split(" ");
  if (type !== "Bearer" || !token) return null;
  return token;
}

function getPreferenceMinPercent() {
  const raw = Number(process.env.MATCH_MIN_PREFERENCE_PERCENT ?? "0");
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

type LineString = { type: "LineString"; coordinates: [number, number][] }; // [lng, lat]

function lineStringFromGeoJson(g: unknown): LineString | null {
  if (!g || typeof g !== "object") return null;
  const v = g as { type?: unknown; coordinates?: unknown };
  if (v.type !== "LineString" || !Array.isArray(v.coordinates)) return null;
  const coords = v.coordinates as unknown[];
  if (
    !coords.every(
      (c) =>
        Array.isArray(c) &&
        c.length === 2 &&
        typeof c[0] === "number" &&
        Number.isFinite(c[0]) &&
        typeof c[1] === "number" &&
        Number.isFinite(c[1])
    )
  ) {
    return null;
  }
  return g as LineString;
}

// ---- Types for POST (public view scoring) ----
type MatchRequest = {
  from: string;
  to: string;
  departureTime?: string | null;
  limit?: number;
  rider_route_geojson?: unknown;
  rider_preferences?: unknown;
  start_lat?: number;
  start_lng?: number;
  end_lat?: number;
  end_lng?: number;
};

type PublicTrip = {
  id: string;
  user_id?: string;
  created_at: string;
  from_text: string;
  to_text: string;
  start_label?: string | null;
  end_label?: string | null;
  departure_time: string | null;
  seats: number;
  seats_left?: number;
  notes: string | null;
  driver_preferences?: unknown;
  route_geojson?: unknown;
  start_lat?: number | null;
  start_lng?: number | null;
  end_lat?: number | null;
  end_lng?: number | null;
  max_gap_m?: number | null;
};

function isMissingCancellationSchemaError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    (typeof error.message === "string" && error.message.includes("trip_cancellations"))
  );
}

function toSoftLevelFromNoise(noiseLevel: number): PreferenceLevel {
  if (noiseLevel <= 33) return "prefer";
  if (noiseLevel >= 67) return "avoid";
  return "neutral";
}

function toSoftLevelFromConversation(level: number): PreferenceLevel {
  if (level <= 33) return "avoid";
  if (level >= 67) return "prefer";
  return "neutral";
}

function toSoftLevelFromMusic(musicOk: boolean): PreferenceLevel {
  return musicOk ? "prefer" : "avoid";
}

function buildTimeWindow(centerIso: string | null | undefined, flexMin: number): TimeWindow {
  const center = centerIso ? new Date(centerIso).getTime() : NaN;
  if (!Number.isFinite(center)) {
    return {
      earliest: "1970-01-01T00:00:00.000Z",
      latest: "9999-12-31T23:59:59.000Z",
    };
  }
  const delta = Math.max(0, flexMin) * 60 * 1000;
  return {
    earliest: new Date(center - delta).toISOString(),
    latest: new Date(center + delta).toISOString(),
  };
}

type PreferenceSummary = {
  matchCount: number;
  totalComparable: number;
  matchPercent: number;
  mismatchedKeys: string[];
  softAlignment01: number;
};

/** Soft alignment score (comfort / logistics-adjacent) — not used as a hard filter by default. */
function preferenceCompatibilitySummary(driverRaw: unknown, riderRaw: unknown): PreferenceSummary {
  const driver = parseRidePreferences(driverRaw);
  const rider = parseRidePreferences(riderRaw);
  if (!driver || !rider) {
    return { matchCount: 0, totalComparable: 0, matchPercent: 100, mismatchedKeys: [], softAlignment01: 1 };
  }

  const { score01, labels } = preferenceSoftAlignment(driver, rider);
  const matchPercent = Math.round(score01 * 100);
  const approxComparable = 12;
  return {
    matchCount: Math.round(score01 * approxComparable),
    totalComparable: approxComparable,
    matchPercent,
    mismatchedKeys: labels.length ? [] : [],
    softAlignment01: score01,
  };
}

async function getLatestRiderPreferences(
  supabase: ReturnType<typeof createSupabaseServerClientWithToken>,
  userId: string
): Promise<RidePreferences | null> {
  const { data: prof, error: profErr } = await supabase
    .from("profiles")
    .select("rider_preferences")
    .eq("id", userId)
    .maybeSingle();

  if (!profErr && prof) {
    const parsed = parseRidePreferences(prof.rider_preferences);
    if (parsed) return parsed;
  }

  const { data, error } = await supabase
    .from("rider_requests")
    .select("rider_preferences")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return null;
  return parseRidePreferences(data?.rider_preferences);
}

async function loadDriverVerificationMap(
  supabase: ReturnType<typeof createSupabaseServerClientWithToken>,
  driverIds: string[]
): Promise<Map<string, boolean>> {
  const map = new Map<string, boolean>();
  const unique = Array.from(new Set(driverIds.filter(Boolean)));
  if (!unique.length) return map;

  const { data, error } = await supabase
    .from("profiles")
    .select("id,driver_verification_status")
    .in("id", unique);

  if (error?.code === "42P01" || error?.message?.includes("does not exist")) {
    for (const id of unique) map.set(id, true);
    return map;
  }

  if (error || !data) return map;
  for (const row of data as Array<{ id: string; driver_verification_status?: string }>) {
    map.set(row.id, row.driver_verification_status === "verified");
  }
  return map;
}

function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(x));
}

// sample points every ~stepMeters along the polyline
function sampleLine(line: LineString, stepMeters = 250) {
  const coords = line.coordinates;
  if (coords.length < 2) return [];

  const samples: { lat: number; lng: number }[] = [];
  let acc = 0;

  // always include first point
  samples.push({ lng: coords[0][0], lat: coords[0][1] });

  for (let i = 1; i < coords.length; i++) {
    const [lng1, lat1] = coords[i - 1];
    const [lng2, lat2] = coords[i];
    const seg = haversineMeters(lat1, lng1, lat2, lng2);

    acc += seg;
    if (acc >= stepMeters) {
      samples.push({ lng: lng2, lat: lat2 });
      acc = 0;
    }
  }

  // include last point
  const last = coords[coords.length - 1];
  samples.push({ lng: last[0], lat: last[1] });

  return samples;
}

// overlap: fraction of rider samples that are within corridorMeters of ANY driver sample
function overlapFraction(rider: LineString, driver: LineString, step = 250, corridorMeters = 400) {
  const rPts = sampleLine(rider, step);
  const dPts = sampleLine(driver, step);

  if (rPts.length === 0 || dPts.length === 0) return 0;

  let hit = 0;
  for (const rp of rPts) {
    let ok = false;
    for (const dp of dPts) {
      if (haversineMeters(rp.lat, rp.lng, dp.lat, dp.lng) <= corridorMeters) {
        ok = true;
        break;
      }
    }
    if (ok) hit++;
  }
  return hit / rPts.length;
}

// =======================
// POST: text-based matching
// =======================
export async function POST(req: Request) {
  const minPreferencePercent = getPreferenceMinPercent();
  const token = getBearerToken(req);
  if (!token) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createSupabaseServerClientWithToken(token);
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return NextResponse.json({ ok: false, error: "Invalid auth" }, { status: 401 });
  }

  let body: MatchRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const from = body?.from;
  const to = body?.to;
  const departureTime = body?.departureTime ?? null;
  const limit = Math.max(1, Math.min(20, body?.limit ?? 10));
  const riderRoute = lineStringFromGeoJson(body?.rider_route_geojson);
  const riderStart =
    typeof body?.start_lat === "number" && typeof body?.start_lng === "number"
      ? { lat: body.start_lat, lng: body.start_lng }
      : null;
  const riderEnd =
    typeof body?.end_lat === "number" && typeof body?.end_lng === "number"
      ? { lat: body.end_lat, lng: body.end_lng }
      : null;
  let riderPreferences = parseRidePreferences(body?.rider_preferences);
  if (!riderPreferences) {
    riderPreferences = await getLatestRiderPreferences(supabase, userData.user.id);
  }
  const effectiveRiderPreferences = riderPreferences ?? defaultRidePreferences;

  if (!from || !to) {
    return NextResponse.json(
      { ok: false, error: "Missing required fields: from, to" },
      { status: 400 }
    );
  }

  // Persist rider search + preferences snapshot (best-effort; matching still runs if table is absent).
  const { error: persistErr } = await supabase.from("rider_requests").insert({
    user_id: userData.user.id,
    from_text: from,
    to_text: to,
    start_lat: riderStart?.lat ?? null,
    start_lng: riderStart?.lng ?? null,
    end_lat: riderEnd?.lat ?? null,
    end_lng: riderEnd?.lng ?? null,
    rider_route_geojson: riderRoute,
    rider_preferences: effectiveRiderPreferences,
  });
  if (persistErr && persistErr.code !== "42P01" && persistErr.code !== "42703") {
    return NextResponse.json({ ok: false, error: persistErr.message }, { status: 500 });
  }

  // Pull candidate trips from the public view
  // (Optionally you can filter by recency to reduce dataset size)
  const { data, error } = await supabase
    .from("trips_public")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const candidateTrips = (data ?? []) as PublicTrip[];
  const candidateTripIds = candidateTrips.map((t) => t.id);
  const { data: cancellationRows, error: cancellationErr } = await supabase
    .from("trip_cancellations")
    .select("trip_id")
    .in("trip_id", candidateTripIds.length ? candidateTripIds : ["00000000-0000-0000-0000-000000000000"]);
  if (cancellationErr && !isMissingCancellationSchemaError(cancellationErr)) {
    return NextResponse.json({ ok: false, error: cancellationErr.message }, { status: 500 });
  }
  const cancelledTripIds = new Set(((cancellationRows ?? []) as Array<{ trip_id: string }>).map((r) => r.trip_id));
  const acceptedSeatMap = new Map<string, number>();

  if (candidateTripIds.length > 0) {
    const { data: acceptedRows, error: acceptedErr } = await supabase
      .from("trip_requests")
      .select("trip_id,requested_seats")
      .in("trip_id", candidateTripIds)
      .eq("status", "ACCEPTED");

    if (acceptedErr && acceptedErr.code !== "42P01" && acceptedErr.code !== "42703") {
      return NextResponse.json({ ok: false, error: acceptedErr.message }, { status: 500 });
    }

    for (const row of (acceptedRows ?? []) as Array<{ trip_id: string; requested_seats?: number | null }>) {
      const taken = Number(row.requested_seats ?? 1);
      acceptedSeatMap.set(row.trip_id, (acceptedSeatMap.get(row.trip_id) ?? 0) + (Number.isFinite(taken) ? taken : 1));
    }
  }

  const riderMeta = isRecord(userData.user.user_metadata) ? userData.user.user_metadata : {};
  const riderGenderFromMeta =
    riderMeta.gender === "female" || riderMeta.gender === "male" || riderMeta.gender === "nonbinary"
      ? riderMeta.gender
      : effectiveRiderPreferences.gender;
  const riderProgramFromMeta =
    typeof riderMeta.program === "string" && riderMeta.program.trim() !== ""
      ? riderMeta.program
      : effectiveRiderPreferences.program || undefined;
  const riderProfile: UserProfile = {
    userId: userData.user.id,
    role: "rider",
    gender: riderGenderFromMeta,
    program: riderProgramFromMeta,
    verification: { yorkEmailVerified: Boolean(userData.user.email_confirmed_at) },
    rating: 4.5,
    flags: { reportedCount: 0 },
  };

  const requestWindow = buildTimeWindow(departureTime, effectiveRiderPreferences.timeFlexibilityMin);
  const riderRequest: TripRequest = {
    requestId: `req-${userData.user.id}`,
    riderId: userData.user.id,
    startGeo: riderStart ?? { lat: 43.7735, lng: -79.5019 },
    endGeo: riderEnd ?? { lat: 43.7735, lng: -79.5019 },
    arrivalTimeWindow: requestWindow,
    matchStrictness: effectiveRiderPreferences.matchStrictness ?? "relaxed",
    hardConstraints: {
      requireDriverGender:
        effectiveRiderPreferences.requireDriverGender ??
        (effectiveRiderPreferences.sameGenderPreference && riderProfile.gender !== "prefer_not"
          ? riderProfile.gender
          : null),
      petsAllowedOnly: effectiveRiderPreferences.requirePetsAllowed
        ? true
        : (effectiveRiderPreferences.petsOk ? undefined : false),
      requireAccessibility:
        effectiveRiderPreferences.requireAccessibility ||
        effectiveRiderPreferences.wheelchairAccessible ||
        effectiveRiderPreferences.mobilityAidSpace,
      requireVerifiedDriver: effectiveRiderPreferences.verifiedOnly === true,
    },
    softPrefs: {
      quietRide: effectiveRiderPreferences.quietRide ?? toSoftLevelFromNoise(effectiveRiderPreferences.noiseLevelPreference),
      conversation: effectiveRiderPreferences.conversation ?? toSoftLevelFromConversation(effectiveRiderPreferences.conversationLevel),
      music: effectiveRiderPreferences.music ?? toSoftLevelFromMusic(effectiveRiderPreferences.musicOk),
      sameProgram: effectiveRiderPreferences.sameProgram,
    },
  };

  const driverIdsForTrips: string[] = [];
  for (const trip of candidateTrips) {
    if (cancelledTripIds.has(trip.id)) continue;
    if (typeof trip.user_id === "string" && trip.user_id === userData.user.id) continue;
    if (
      typeof trip.start_lat === "number" &&
      typeof trip.start_lng === "number" &&
      typeof trip.end_lat === "number" &&
      typeof trip.end_lng === "number" &&
      typeof trip.user_id === "string"
    ) {
      driverIdsForTrips.push(trip.user_id);
    }
  }
  const driverVerifiedMap = await loadDriverVerificationMap(supabase, driverIdsForTrips);

  const offers: TripOffer[] = [];
  const driverProfiles: Record<string, UserProfile> = {};
  const tripByOfferId = new Map<string, PublicTrip>();
  const seatByOfferId = new Map<string, { seatsTotal: number; seatsLeft: number }>();

  for (const trip of candidateTrips) {
    if (cancelledTripIds.has(trip.id)) continue;
    if (typeof trip.user_id === "string" && trip.user_id === userData.user.id) continue;
    if (
      typeof trip.start_lat !== "number" ||
      typeof trip.start_lng !== "number" ||
      typeof trip.end_lat !== "number" ||
      typeof trip.end_lng !== "number"
    ) {
      continue;
    }

    const driverPrefs = parseRidePreferences(trip.driver_preferences) ?? defaultRidePreferences;
    const seatsTotal = Math.max(1, Number(trip.seats ?? 1));
    const seatsTaken = acceptedSeatMap.get(trip.id) ?? 0;
    const seatsLeft = Math.max(0, seatsTotal - seatsTaken);
    const driverId = typeof trip.user_id === "string" ? trip.user_id : `driver-${trip.id}`;
    const inferredDriverGender =
      driverPrefs.gender === "female" || driverPrefs.gender === "male" || driverPrefs.gender === "nonbinary"
        ? driverPrefs.gender
        : "prefer_not";
    const driverProgram = driverPrefs.program?.trim() ? driverPrefs.program : undefined;
    const maxDetourKm =
      driverPrefs.maxDetourKm > 0
        ? driverPrefs.maxDetourKm
        : typeof trip.max_gap_m === "number" && trip.max_gap_m > 0
          ? Math.max(1, Math.round((trip.max_gap_m / 1000) * 10) / 10)
          : 5;

    const flex = Math.max(0, driverPrefs.timeFlexibilityMin);
    const departureWindow = buildTimeWindow(trip.departure_time, flex);

    const offer: TripOffer = {
      offerId: trip.id,
      driverId,
      startGeo: { lat: trip.start_lat, lng: trip.start_lng },
      endGeo: { lat: trip.end_lat, lng: trip.end_lng },
      departureTimeWindow: departureWindow,
      seatsAvailable: seatsLeft,
      maxDetourKm,
      hardConstraints: {
        genderOnly:
          driverPrefs.genderOnly ??
          (driverPrefs.sameGenderPreference && inferredDriverGender !== "prefer_not"
            ? inferredDriverGender
            : null),
        petsAllowed: driverPrefs.petsOk,
        accessibilitySupported: driverPrefs.wheelchairAccessible || driverPrefs.mobilityAidSpace,
      },
      softPrefs: {
        quietRide: driverPrefs.quietRide ?? toSoftLevelFromNoise(driverPrefs.noiseLevelPreference),
        conversation: driverPrefs.conversation ?? toSoftLevelFromConversation(driverPrefs.conversationLevel),
        music: driverPrefs.music ?? toSoftLevelFromMusic(driverPrefs.musicOk),
        sameProgram: driverPrefs.sameProgram,
      },
    };

    offers.push(offer);
    tripByOfferId.set(trip.id, trip);
    seatByOfferId.set(trip.id, { seatsTotal, seatsLeft });
    driverProfiles[driverId] = {
      userId: driverId,
      role: "driver",
      gender: inferredDriverGender,
      program: driverProgram,
      verification: {
        yorkEmailVerified: true,
        driverVerified: driverVerifiedMap.get(driverId) === true,
      },
      rating: 4.5,
      flags: { reportedCount: 0 },
    };
  }

  const matchResult = matchRiderToDrivers(riderRequest, offers, riderProfile, driverProfiles);

  const matches = matchResult.matches
    .map((m) => {
      const trip = tripByOfferId.get(m.offerId);
      if (!trip) return null;
      const prefSummary = preferenceCompatibilitySummary(trip.driver_preferences, effectiveRiderPreferences);
      const seats = seatByOfferId.get(m.offerId);
      const driverRoute = lineStringFromGeoJson(trip.route_geojson);
      const overlap = riderRoute && driverRoute ? overlapFraction(riderRoute, driverRoute, 250, 400) : 0;
      const compatibility = evaluateHardPreferenceCompatibility({
        driverPreferences: trip.driver_preferences,
        riderPreferences: effectiveRiderPreferences,
        driverVerified: driverVerifiedMap.get(trip.user_id ?? "") === true,
        riderGender: riderProfile.gender,
        driverGender: driverProfiles[trip.user_id ?? ""]?.gender ?? "prefer_not",
      });
      const dStartM =
        riderStart && typeof trip.start_lat === "number" && typeof trip.start_lng === "number"
          ? Math.round(haversineMeters(riderStart.lat, riderStart.lng, trip.start_lat, trip.start_lng))
          : undefined;
      const dEndM =
        riderEnd && typeof trip.end_lat === "number" && typeof trip.end_lng === "number"
          ? Math.round(haversineMeters(riderEnd.lat, riderEnd.lng, trip.end_lat, trip.end_lng))
          : undefined;

      return {
        candidateTripId: trip.id,
        score: m.score,
        reasons: m.matchReasons,
        relaxedSoftPrefsUsed: m.relaxedSoftPrefsUsed,
        hard_requirements_met: compatibility.hardRequirementsMet,
        summary: summarizeMatchForUser({
          explanation: m.explanation,
          reasons: m.matchReasons,
          relaxedSoftPrefsUsed: m.relaxedSoftPrefsUsed,
          hardRequirementsMet: compatibility.hardRequirementsMet,
        }),
        overlap: Math.round(overlap * 1000) / 1000,
        dStartM,
        dEndM,
        detourKm:
          riderStart && riderEnd
            ? Math.round(
                estimateDetourKm(
                  { lat: trip.start_lat ?? riderStart.lat, lng: trip.start_lng ?? riderStart.lng },
                  { lat: trip.end_lat ?? riderEnd.lat, lng: trip.end_lng ?? riderEnd.lng },
                  riderStart,
                  riderEnd
                ) * 100
              ) / 100
            : undefined,
        trip: {
          id: trip.id,
          start_label: trip.start_label ?? undefined,
          end_label: trip.end_label ?? undefined,
          from_text: trip.from_text,
          to_text: trip.to_text,
          departure_time: trip.departure_time,
          seats: seats?.seatsTotal ?? Math.max(1, Number(trip.seats ?? 1)),
          seats_left: seats?.seatsLeft ?? Math.max(0, Number(trip.seats ?? 1)),
          notes: trip.notes,
          created_at: trip.created_at,
          driver_preferences: trip.driver_preferences ?? undefined,
          start_lat: trip.start_lat ?? undefined,
          start_lng: trip.start_lng ?? undefined,
          end_lat: trip.end_lat ?? undefined,
          end_lng: trip.end_lng ?? undefined,
          max_gap_m: trip.max_gap_m ?? undefined,
          route_geojson: trip.route_geojson ?? undefined,
          preference_match_count: prefSummary.matchCount,
          preference_total: prefSummary.totalComparable,
          preference_match_percent: prefSummary.matchPercent,
          preference_mismatches: prefSummary.mismatchedKeys,
          preference_soft_alignment: prefSummary.softAlignment01,
        },
        explanation_buckets: m.explanation,
      };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null)
    .filter((m) => {
      const pct = m.trip.preference_match_percent;
      return typeof pct === "number" ? pct >= minPreferencePercent : true;
    })
    .slice(0, limit);

  const densityHints = {
    hard_filter_relaxed_count: matchResult.failReasons?.length ?? 0,
    strict_mode: riderRequest.matchStrictness === "strict",
    note:
      matchResult.matches.length === 0 && (matchResult.failReasons?.length ?? 0) > 0
        ? "No trips passed your required constraints (time, route, accessibility, verification, etc.). Try relaxing optional filters."
        : matchResult.matches.length > 0 && (matchResult.relaxedSoftPrefsUsed?.length ?? 0) > 0
          ? "We adjusted comfort weighting so you still see viable route matches."
          : null,
  };

  return NextResponse.json({
    ok: true,
    matches,
    fail_reasons: matchResult.failReasons ?? [],
    relaxed_soft_prefs_used: matchResult.relaxedSoftPrefsUsed,
    no_match_suggestion: matchResult.suggestion ?? null,
    applied_rider_preferences: effectiveRiderPreferences,
    applied_preference_min_percent: minPreferencePercent,
    density_hints: densityHints,
  });
}

// =============================
// GET: coordinate-based matching (delegates to POST engine for parity with POST /api/match)
// =============================
export async function GET(req: Request) {
  const url = new URL(req.url);

  const start_lat = Number(url.searchParams.get("start_lat"));
  const start_lng = Number(url.searchParams.get("start_lng"));
  const end_lat = Number(url.searchParams.get("end_lat"));
  const end_lng = Number(url.searchParams.get("end_lng"));

  if (![start_lat, start_lng, end_lat, end_lng].every((n) => Number.isFinite(n))) {
    return NextResponse.json({ error: "Missing/invalid coordinates" }, { status: 400 });
  }

  const token = getBearerToken(req);
  if (!token) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const limitParam = Math.max(1, Math.min(20, Math.floor(Number(url.searchParams.get("limit")) || 20)));

  const internalBody: MatchRequest = {
    from: "Coordinate search",
    to: "Coordinate search",
    departureTime: null,
    limit: limitParam,
    start_lat,
    start_lng,
    end_lat,
    end_lng,
    rider_preferences: undefined,
  };

  const postReq = new Request(req.url, {
    method: "POST",
    headers: new Headers(req.headers),
    body: JSON.stringify(internalBody),
  });

  return POST(postReq);
}
