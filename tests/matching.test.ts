import test from "node:test";
import assert from "node:assert/strict";
import {
  matchRiderToDrivers,
  type TripOffer,
  type TripRequest,
  type UserProfile,
} from "../src/lib/matching";
import { summarizeMatchForUser, summarizeRankedRequestForDriver } from "../src/lib/match-explanations";
import { buildPreferenceBreakdown } from "../src/lib/preference-breakdown";
import { evaluateHardPreferenceCompatibility } from "../src/lib/request-compatibility";
import { rankTripRequestsForDriver } from "../src/lib/trip-request-ranking";

const wideWindow = {
  earliest: "2020-01-01T00:00:00.000Z",
  latest: "2030-12-31T23:59:59.000Z",
};

const start: { lat: number; lng: number } = { lat: 43.7735, lng: -79.5019 };
const end: { lat: number; lng: number } = { lat: 43.7615, lng: -79.4112 };

function baseOffer(id: string, driverId: string): TripOffer {
  return {
    offerId: id,
    driverId,
    startGeo: start,
    endGeo: end,
    departureTimeWindow: wideWindow,
    seatsAvailable: 2,
    maxDetourKm: 100,
    hardConstraints: { petsAllowed: true, accessibilitySupported: true },
    softPrefs: {
      quietRide: "neutral",
      conversation: "neutral",
      music: "neutral",
      sameProgram: "neutral",
    },
  };
}

function baseRequest(strict: "strict" | "relaxed"): TripRequest {
  return {
    requestId: "req-1",
    riderId: "rider-1",
    startGeo: start,
    endGeo: end,
    arrivalTimeWindow: wideWindow,
    matchStrictness: strict,
    hardConstraints: {},
    softPrefs: {
      quietRide: "neutral",
      conversation: "neutral",
      music: "neutral",
      sameProgram: "neutral",
    },
  };
}

function driverProfile(id: string, driverVerified = true): UserProfile {
  return {
    userId: id,
    role: "driver",
    gender: "prefer_not",
    verification: { yorkEmailVerified: true, driverVerified },
    rating: 4.5,
  };
}

test("matchRiderToDrivers returns matches when route and time fit", () => {
  const offers = [baseOffer("o1", "d1")];
  const rider: UserProfile = {
    userId: "rider-1",
    role: "rider",
    gender: "prefer_not",
    verification: { yorkEmailVerified: true },
    rating: 4.5,
  };
  const drivers: Record<string, UserProfile> = { d1: driverProfile("d1") };
  const result = matchRiderToDrivers(baseRequest("relaxed"), offers, rider, drivers);
  assert.equal(result.matches.length, 1);
  assert.ok(result.matches[0].score > 0);
});

test("requireVerifiedDriver drops unverified drivers", () => {
  const offers = [baseOffer("o1", "d1")];
  const rider: UserProfile = {
    userId: "rider-1",
    role: "rider",
    gender: "prefer_not",
    verification: { yorkEmailVerified: true },
    rating: 4.5,
  };
  const drivers: Record<string, UserProfile> = { d1: driverProfile("d1", false) };
  const req = baseRequest("strict");
  req.hardConstraints = { requireVerifiedDriver: true };
  const result = matchRiderToDrivers(req, offers, rider, drivers);
  assert.equal(result.matches.length, 0);
  assert.ok((result.failReasons ?? []).some((r) => r.includes("verified")));
});

test("strict mode does not emit comfortWeightReducedForDensity when enough candidates", () => {
  const offers = [
    baseOffer("o1", "d1"),
    baseOffer("o2", "d2"),
    baseOffer("o3", "d3"),
  ];
  const rider: UserProfile = {
    userId: "rider-1",
    role: "rider",
    gender: "prefer_not",
    verification: { yorkEmailVerified: true },
    rating: 4.5,
  };
  const drivers: Record<string, UserProfile> = {
    d1: driverProfile("d1"),
    d2: driverProfile("d2"),
    d3: driverProfile("d3"),
  };
  const result = matchRiderToDrivers(baseRequest("strict"), offers, rider, drivers);
  assert.ok(result.matches.length >= 1);
  assert.equal(result.relaxedSoftPrefsUsed.includes("comfortWeightReducedForDensity"), false);
});

test("rankTripRequestsForDriver is deterministic by id tie-break", () => {
  const ranked = rankTripRequestsForDriver(
    [
      {
        id: "b",
        created_at: "2025-01-01T00:00:00Z",
        rider_start_lat: start.lat,
        rider_start_lng: start.lng,
        rider_end_lat: end.lat,
        rider_end_lng: end.lng,
      },
      {
        id: "a",
        created_at: "2025-01-01T00:00:00Z",
        rider_start_lat: start.lat,
        rider_start_lng: start.lng,
        rider_end_lat: end.lat,
        rider_end_lng: end.lng,
      },
    ],
    {},
    { start, end }
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 2);
  if (ranked[0].rank_score === ranked[1].rank_score) {
    assert.ok(ranked[0].id.localeCompare(ranked[1].id) < 0);
  }
  assert.equal(typeof ranked[0].rank_summary, "string");
  assert.ok(ranked[0].rank_summary.length > 0);
});

test("evaluateHardPreferenceCompatibility reports satisfied hard requirements", () => {
  const result = evaluateHardPreferenceCompatibility({
    driverPreferences: {
      wheelchairAccessible: true,
      mobilityAidSpace: true,
      petsOk: true,
      gender: "female",
    },
    riderPreferences: {
      requireAccessibility: true,
      requirePetsAllowed: true,
      requireDriverGender: "female",
      verifiedOnly: true,
    },
    driverVerified: true,
    riderGender: "female",
    driverGender: "female",
  });

  assert.equal(result.ok, true);
  assert.ok(result.hardRequirementsMet.includes("Verified driver"));
  assert.ok(result.hardRequirementsMet.includes("Accessibility support"));
  assert.ok(result.hardRequirementsMet.includes("Pets allowed"));
});

test("strict verified requirement still filters out unverified drivers", () => {
  const offers = [baseOffer("o1", "d1")];
  const rider: UserProfile = {
    userId: "rider-1",
    role: "rider",
    gender: "prefer_not",
    verification: { yorkEmailVerified: true },
  };
  const drivers: Record<string, UserProfile> = { d1: driverProfile("d1", false) };
  const req = baseRequest("strict");
  req.hardConstraints = { requireVerifiedDriver: true };
  const result = matchRiderToDrivers(req, offers, rider, drivers);
  assert.equal(result.matches.length, 0);
  assert.ok(result.failReasons?.some((reason) => reason.includes("verified")));
});

test("match explanation summary mentions relaxed preferences when used", () => {
  const summary = summarizeMatchForUser({
    explanation: { logistics: 38, comfort: 26, trust: 18 },
    reasons: ["Route fit: 1.2 km detour", "Verified driver profile"],
    relaxedSoftPrefsUsed: ["comfortWeightReducedForDensity"],
    hardRequirementsMet: ["Verified driver"],
  });

  assert.match(summary, /route alignment/i);
  assert.match(summary, /relaxed/i);
});

test("rank summary produces driver-facing request explanation", () => {
  const summary = summarizeRankedRequestForDriver({
    rankReasons: ["Comfort fit (quiet, music)", "Route efficiency ~1.2 km detour"],
    isTopRanked: true,
  });

  assert.match(summary, /best request/i);
  assert.match(summary, /route efficiency|detour efficiency/i);
});

test("preference breakdown distinguishes exact, partial, and mismatched preferences", () => {
  const items = buildPreferenceBreakdown(
    {
      quietRide: "prefer",
      conversation: "neutral",
      noiseLevelPreference: 35,
      languages: ["English"],
      requireAccessibility: true,
    },
    {
      quietRide: "prefer",
      conversation: "prefer",
      noiseLevelPreference: 52,
      languages: ["French"],
      wheelchairAccessible: false,
    }
  );

  const quietRide = items.find((item) => item.key === "quietRide");
  const conversation = items.find((item) => item.key === "conversation");
  const languages = items.find((item) => item.key === "languages");
  const wheelchair = items.find((item) => item.key === "wheelchairAccessible");

  assert.equal(quietRide?.status, "match");
  assert.equal(conversation?.status, "kind_of");
  assert.equal(languages?.status, "mismatch");
  assert.equal(wheelchair?.status, "mismatch");
});
