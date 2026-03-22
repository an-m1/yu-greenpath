export type ISOString = string;

export type UserRole = "driver" | "rider";
export type Gender = "female" | "male" | "nonbinary" | "prefer_not";
export type PreferenceLevel = "prefer" | "neutral" | "avoid";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface TimeWindow {
  earliest: ISOString;
  latest: ISOString;
}

export interface UserProfile {
  userId: string;
  role: UserRole;
  gender: Gender;
  program?: string;
  verification: { yorkEmailVerified: boolean; driverVerified?: boolean };
  rating?: number;
  flags?: { reportedCount: number };
}

export interface TripOffer {
  offerId: string;
  driverId: string;
  startGeo: GeoPoint;
  endGeo: GeoPoint;
  departureTimeWindow: TimeWindow;
  seatsAvailable: number;
  maxDetourKm: number;
  hardConstraints: {
    genderOnly?: Exclude<Gender, "prefer_not"> | null;
    petsAllowed: boolean;
    accessibilitySupported: boolean;
  };
  softPrefs: {
    quietRide: PreferenceLevel;
    conversation: PreferenceLevel;
    music: PreferenceLevel;
    sameProgram: "prefer" | "neutral";
  };
}

export interface TripRequest {
  requestId: string;
  riderId: string;
  startGeo: GeoPoint;
  endGeo: GeoPoint;
  arrivalTimeWindow: TimeWindow;
  /** strict = never down-weight comfort when match pool is small; relaxed = allow density-friendly weighting */
  matchStrictness?: "strict" | "relaxed";
  hardConstraints: {
    requireDriverGender?: Exclude<Gender, "prefer_not"> | null;
    petsAllowedOnly?: boolean;
    requireAccessibility?: boolean;
    /** When true, driver must be marked verified in profile (driver license flow). */
    requireVerifiedDriver?: boolean;
  };
  softPrefs: {
    quietRide: PreferenceLevel;
    conversation: PreferenceLevel;
    music: PreferenceLevel;
    sameProgram: "prefer" | "neutral";
  };
}

export interface MatchExplanationBuckets {
  logistics: number;
  comfort: number;
  trust: number;
}

export interface MatchCandidate {
  offerId: string;
  score: number;
  detourKm: number;
  matchReasons: string[];
  relaxedSoftPrefsUsed: string[];
  explanation?: MatchExplanationBuckets;
}

export interface MatchFailure {
  failReasons: string[];
  suggestion?: string;
}

export interface MatchResult {
  matches: MatchCandidate[];
  relaxedSoftPrefsUsed: string[];
  failReasons?: string[];
  suggestion?: string;
}

const MIN_CANDIDATES = 3;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function asMs(iso: ISOString) {
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : NaN;
}

function timeWindowsOverlapMinutes(a: TimeWindow, b: TimeWindow) {
  const aStart = asMs(a.earliest);
  const aEnd = asMs(a.latest);
  const bStart = asMs(b.earliest);
  const bEnd = asMs(b.latest);
  if ([aStart, aEnd, bStart, bEnd].some((v) => Number.isNaN(v))) return 0;

  const start = Math.max(aStart, bStart);
  const end = Math.min(aEnd, bEnd);
  return Math.max(0, (end - start) / 60000);
}

function midpointMs(window: TimeWindow) {
  const start = asMs(window.earliest);
  const end = asMs(window.latest);
  if (Number.isNaN(start) || Number.isNaN(end)) return NaN;
  return Math.round((start + end) / 2);
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function pointToSegmentDistanceKm(p: GeoPoint, a: GeoPoint, b: GeoPoint): number {
  const kmPerDegLat = 111.32;
  const midLatRad = ((a.lat + b.lat + p.lat) / 3) * (Math.PI / 180);
  const kmPerDegLng = 111.32 * Math.cos(midLatRad);

  const ax = a.lng * kmPerDegLng;
  const ay = a.lat * kmPerDegLat;
  const bx = b.lng * kmPerDegLng;
  const by = b.lat * kmPerDegLat;
  const px = p.lng * kmPerDegLng;
  const py = p.lat * kmPerDegLat;

  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const ab2 = abx * abx + aby * aby;
  if (ab2 <= 1e-9) {
    const dx = px - ax;
    const dy = py - ay;
    return Math.sqrt(dx * dx + dy * dy);
  }

  const t = clamp((apx * abx + apy * aby) / ab2, 0, 1);
  const qx = ax + t * abx;
  const qy = ay + t * aby;
  const dx = px - qx;
  const dy = py - qy;
  return Math.sqrt(dx * dx + dy * dy);
}

export function estimateDetourKm(
  driverStart: GeoPoint,
  driverEnd: GeoPoint,
  riderStart: GeoPoint,
  riderEnd: GeoPoint
): number {
  const direct = haversineKm(driverStart, driverEnd);
  const withPickupDrop =
    haversineKm(driverStart, riderStart) +
    haversineKm(riderStart, riderEnd) +
    haversineKm(riderEnd, driverEnd);
  return Math.max(0, withPickupDrop - direct);
}

export function timeOverlapScore(requestWindow: TimeWindow, offerWindow: TimeWindow): number {
  const overlapMin = timeWindowsOverlapMinutes(requestWindow, offerWindow);
  if (overlapMin <= 0) return 0;

  const reqSpan = Math.max(1, (asMs(requestWindow.latest) - asMs(requestWindow.earliest)) / 60000);
  const offerSpan = Math.max(1, (asMs(offerWindow.latest) - asMs(offerWindow.earliest)) / 60000);
  const overlapRatio = overlapMin / Math.min(reqSpan, offerSpan);

  const reqMid = midpointMs(requestWindow);
  const offerMid = midpointMs(offerWindow);
  const midPenalty = Number.isNaN(reqMid) || Number.isNaN(offerMid)
    ? 0
    : clamp(Math.abs(reqMid - offerMid) / (90 * 60 * 1000), 0, 1);

  return clamp(0.75 * overlapRatio + 0.25 * (1 - midPenalty), 0, 1);
}

export function softPrefScore(requestPref: PreferenceLevel, offerPref: PreferenceLevel): number {
  if (requestPref === "prefer" && offerPref === "prefer") return 1;
  if (requestPref === "avoid" && offerPref === "avoid") return 0.6;
  if (requestPref === "prefer" && offerPref === "avoid") return 0.05;
  if (requestPref === "avoid" && offerPref === "prefer") return 0.05;
  if (requestPref === "neutral" || offerPref === "neutral") return 0.6;
  return 0.7;
}

function sameProgramScore(
  riderProgram: string | undefined,
  driverProgram: string | undefined,
  riderPref: "prefer" | "neutral",
  offerPref: "prefer" | "neutral"
): number {
  if (riderPref !== "prefer" && offerPref !== "prefer") return 0.5;
  if (!riderProgram || !driverProgram) return 0;
  return riderProgram.trim().toLowerCase() === driverProgram.trim().toLowerCase() ? 1 : 0;
}

function trustScore(profile: UserProfile): number {
  const ratingNorm = typeof profile.rating === "number" ? clamp(profile.rating / 5, 0, 1) : 0.75;
  const reports = profile.flags?.reportedCount ?? 0;
  const reportPenalty = clamp(reports / 8, 0, 0.6);
  return clamp(ratingNorm - reportPenalty, 0, 1);
}

function formatWindow(window: TimeWindow): string {
  const e = new Date(window.earliest);
  const l = new Date(window.latest);
  const fmt = (d: Date) =>
    Number.isFinite(d.getTime())
      ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : "unknown";
  return `${fmt(e)}-${fmt(l)}`;
}

function sortDeterministic(a: MatchCandidate, b: MatchCandidate, offersById: Map<string, TripOffer>) {
  if (b.score !== a.score) return b.score - a.score;
  if (a.detourKm !== b.detourKm) return a.detourKm - b.detourKm;

  const aEarliest = asMs(offersById.get(a.offerId)?.departureTimeWindow.earliest ?? "");
  const bEarliest = asMs(offersById.get(b.offerId)?.departureTimeWindow.earliest ?? "");
  const aSafe = Number.isNaN(aEarliest) ? Number.MAX_SAFE_INTEGER : aEarliest;
  const bSafe = Number.isNaN(bEarliest) ? Number.MAX_SAFE_INTEGER : bEarliest;
  if (aSafe !== bSafe) return aSafe - bSafe;

  return a.offerId.localeCompare(b.offerId);
}

export function matchRiderToDrivers(
  request: TripRequest,
  offers: TripOffer[],
  riderProfile: UserProfile,
  driverProfiles: Record<string, UserProfile>
): MatchResult {
  const failReasonCounts = new Map<string, number>();
  const hardCandidates: Array<{ offer: TripOffer; profile: UserProfile; detourKm: number }> = [];

  const addFailReason = (reason: string) => {
    failReasonCounts.set(reason, (failReasonCounts.get(reason) ?? 0) + 1);
  };

  for (const offer of offers) {
    const driver = driverProfiles[offer.driverId];
    if (!driver) {
      addFailReason("Driver profile unavailable");
      continue;
    }

    if (!driver.verification.yorkEmailVerified) {
      addFailReason("Driver is not York-email verified");
      continue;
    }

    if (request.hardConstraints.requireVerifiedDriver && !driver.verification.driverVerified) {
      addFailReason("Driver is not verified for driving");
      continue;
    }

    if (offer.seatsAvailable <= 0) {
      addFailReason("No seats left");
      continue;
    }

    if (timeWindowsOverlapMinutes(request.arrivalTimeWindow, offer.departureTimeWindow) <= 0) {
      addFailReason("No time window overlap");
      continue;
    }

    const riderGender = riderProfile.gender;
    const requiredRiderGender = offer.hardConstraints.genderOnly;
    if (requiredRiderGender && riderGender !== requiredRiderGender) {
      addFailReason("Driver gender-only requirement not met");
      continue;
    }

    const requiredDriverGender = request.hardConstraints.requireDriverGender;
    if (requiredDriverGender && driver.gender !== requiredDriverGender) {
      addFailReason("Requested driver gender unavailable");
      continue;
    }

    if (request.hardConstraints.petsAllowedOnly === false && offer.hardConstraints.petsAllowed) {
      addFailReason("Pets are not allowed by your required settings");
      continue;
    }

    if (request.hardConstraints.petsAllowedOnly === true && !offer.hardConstraints.petsAllowed) {
      addFailReason("This ride does not allow pets");
      continue;
    }

    if (request.hardConstraints.requireAccessibility && !offer.hardConstraints.accessibilitySupported) {
      addFailReason("Accessibility requirement not met");
      continue;
    }

    const detourKm = estimateDetourKm(
      offer.startGeo,
      offer.endGeo,
      request.startGeo,
      request.endGeo
    );

    if (detourKm > offer.maxDetourKm) {
      addFailReason("Detour exceeds driver max detour");
      continue;
    }

    hardCandidates.push({ offer, profile: driver, detourKm });
  }

  if (hardCandidates.length === 0) {
    const failReasons = [...failReasonCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([reason]) => reason);

    const hardConstraintCount = [
      Boolean(request.hardConstraints.requireDriverGender),
      request.hardConstraints.petsAllowedOnly !== undefined,
      Boolean(request.hardConstraints.requireAccessibility),
      Boolean(request.hardConstraints.requireVerifiedDriver),
    ].filter(Boolean).length;

    const suggestion =
      hardConstraintCount >= 2
        ? "No matches found with your required settings. Try widening your time window or removing required constraints."
        : undefined;

    return {
      matches: [],
      relaxedSoftPrefsUsed: [],
      failReasons,
      suggestion,
    };
  }

  /** 40 / 40 / 20 default: logistics / comfort / trust (percent of total score) */
  let logisticsPct = 40;
  let comfortPct = 40;
  let trustPct = 20;
  const relaxedSoftPrefsUsed: string[] = [];
  const strictMode = request.matchStrictness === "strict";

  if (!strictMode && hardCandidates.length < MIN_CANDIDATES) {
    logisticsPct = 50;
    comfortPct = 30;
    trustPct = 20;
    relaxedSoftPrefsUsed.push("comfortWeightReducedForDensity");
  }
  if (!strictMode && hardCandidates.length <= 1) {
    logisticsPct = 55;
    comfortPct = 25;
    trustPct = 20;
    relaxedSoftPrefsUsed.push("comfortWeightReducedFurther");
  }

  const offersById = new Map(offers.map((o) => [o.offerId, o]));

  const matches = hardCandidates.map(({ offer, profile, detourKm }) => {
    const detourNorm = offer.maxDetourKm > 0 ? clamp(1 - detourKm / offer.maxDetourKm, 0, 1) : 1;
    const timeNorm = timeOverlapScore(request.arrivalTimeWindow, offer.departureTimeWindow);

    const riderStartNearRoute = pointToSegmentDistanceKm(request.startGeo, offer.startGeo, offer.endGeo);
    const riderEndNearRoute = pointToSegmentDistanceKm(request.endGeo, offer.startGeo, offer.endGeo);
    const corridorNorm = clamp(1 - (riderStartNearRoute + riderEndNearRoute) / 6, 0, 1);

    const logistics01 = clamp(0.5 * detourNorm + 0.3 * timeNorm + 0.2 * corridorNorm, 0, 1);

    const quietNorm = softPrefScore(request.softPrefs.quietRide, offer.softPrefs.quietRide);
    const convoNorm = softPrefScore(request.softPrefs.conversation, offer.softPrefs.conversation);
    const musicNorm = softPrefScore(request.softPrefs.music, offer.softPrefs.music);
    const programNorm = sameProgramScore(
      riderProfile.program,
      profile.program,
      request.softPrefs.sameProgram,
      offer.softPrefs.sameProgram
    );

    const comfort01 = clamp((quietNorm + convoNorm + musicNorm + programNorm) / 4, 0, 1);
    const trust01 = trustScore(profile);

    const logisticsPoints = logisticsPct * logistics01;
    const comfortPoints = comfortPct * comfort01;
    const trustPoints = trustPct * trust01;
    const score = Math.round((logisticsPoints + comfortPoints + trustPoints) * 100) / 100;

    const matchReasons = [
      `Route fit: ${detourKm.toFixed(1)} km detour (max ${offer.maxDetourKm.toFixed(1)} km) — logistics ${Math.round(logisticsPoints)} / ${logisticsPct}`,
      `Time overlap with ${formatWindow(offer.departureTimeWindow)} vs your ${formatWindow(request.arrivalTimeWindow)} window`,
      `Comfort alignment ~${Math.round(comfort01 * 100)}% — comfort ${Math.round(comfortPoints)} / ${comfortPct}`,
      `Trust score ${Math.round(trustPoints)} / ${trustPct}`,
    ];

    if (quietNorm >= 0.95) matchReasons.push("Strong quiet-ride match.");
    if (convoNorm >= 0.95) matchReasons.push("Strong conversation-style match.");
    if (musicNorm >= 0.95) matchReasons.push("Strong music preference match.");
    if (programNorm >= 1) {
      matchReasons.push(`Same program: ${profile.program ?? ""}`);
    }
    if (relaxedSoftPrefsUsed.length > 0) {
      matchReasons.push(
        "Match density mode: we weighted route and time a bit higher so you still see viable options."
      );
    }

    return {
      offerId: offer.offerId,
      score,
      detourKm: Math.round(detourKm * 100) / 100,
      matchReasons,
      relaxedSoftPrefsUsed: [...relaxedSoftPrefsUsed],
      explanation: {
        logistics: Math.round(logisticsPoints * 10) / 10,
        comfort: Math.round(comfortPoints * 10) / 10,
        trust: Math.round(trustPoints * 10) / 10,
      },
    } as MatchCandidate;
  });

  matches.sort((a, b) => sortDeterministic(a, b, offersById));

  return {
    matches,
    relaxedSoftPrefsUsed,
  };
}

export const MVP_PREFERENCE_WARNING = "Selecting more preferences can reduce your match chances.";
export const MVP_NO_MATCH_WARNING =
  "No matches found with your required settings. Try widening your time window or removing required constraints.";

export const fixtureProfiles: {
  rider: UserProfile;
  drivers: Record<string, UserProfile>;
} = {
  rider: {
    userId: "r1",
    role: "rider",
    gender: "female",
    program: "Lassonde",
    verification: { yorkEmailVerified: true },
    rating: 4.8,
  },
  drivers: {
    d1: {
      userId: "d1",
      role: "driver",
      gender: "female",
      program: "Lassonde",
      verification: { yorkEmailVerified: true },
      rating: 4.9,
    },
    d2: {
      userId: "d2",
      role: "driver",
      gender: "male",
      program: "Schulich",
      verification: { yorkEmailVerified: true },
      rating: 4.4,
      flags: { reportedCount: 1 },
    },
    d3: {
      userId: "d3",
      role: "driver",
      gender: "female",
      program: "LAPS",
      verification: { yorkEmailVerified: false },
      rating: 4.7,
    },
  },
};

export const fixtureRequest: TripRequest = {
  requestId: "rq1",
  riderId: "r1",
  startGeo: { lat: 43.7602, lng: -79.509 },
  endGeo: { lat: 43.7735, lng: -79.5019 },
  arrivalTimeWindow: {
    earliest: "2026-02-18T08:00:00-05:00",
    latest: "2026-02-18T09:00:00-05:00",
  },
  hardConstraints: {
    requireDriverGender: "female",
    petsAllowedOnly: false,
    requireAccessibility: false,
  },
  softPrefs: {
    quietRide: "prefer",
    conversation: "neutral",
    music: "avoid",
    sameProgram: "prefer",
  },
};

export const fixtureOffers: TripOffer[] = [
  {
    offerId: "o1",
    driverId: "d1",
    startGeo: { lat: 43.748, lng: -79.53 },
    endGeo: { lat: 43.7735, lng: -79.5019 },
    departureTimeWindow: {
      earliest: "2026-02-18T08:10:00-05:00",
      latest: "2026-02-18T08:40:00-05:00",
    },
    seatsAvailable: 2,
    maxDetourKm: 6,
    hardConstraints: {
      genderOnly: "female",
      petsAllowed: false,
      accessibilitySupported: true,
    },
    softPrefs: {
      quietRide: "prefer",
      conversation: "neutral",
      music: "avoid",
      sameProgram: "prefer",
    },
  },
  {
    offerId: "o2",
    driverId: "d2",
    startGeo: { lat: 43.71, lng: -79.4 },
    endGeo: { lat: 43.7735, lng: -79.5019 },
    departureTimeWindow: {
      earliest: "2026-02-18T08:15:00-05:00",
      latest: "2026-02-18T08:35:00-05:00",
    },
    seatsAvailable: 1,
    maxDetourKm: 5,
    hardConstraints: {
      genderOnly: null,
      petsAllowed: true,
      accessibilitySupported: true,
    },
    softPrefs: {
      quietRide: "neutral",
      conversation: "prefer",
      music: "prefer",
      sameProgram: "neutral",
    },
  },
  {
    offerId: "o3",
    driverId: "d3",
    startGeo: { lat: 43.751, lng: -79.47 },
    endGeo: { lat: 43.7735, lng: -79.5019 },
    departureTimeWindow: {
      earliest: "2026-02-18T08:05:00-05:00",
      latest: "2026-02-18T08:20:00-05:00",
    },
    seatsAvailable: 2,
    maxDetourKm: 6,
    hardConstraints: {
      genderOnly: null,
      petsAllowed: false,
      accessibilitySupported: false,
    },
    softPrefs: {
      quietRide: "prefer",
      conversation: "neutral",
      music: "neutral",
      sameProgram: "neutral",
    },
  },
];

export const fixtureOutput: MatchResult = matchRiderToDrivers(
  fixtureRequest,
  fixtureOffers,
  fixtureProfiles.rider,
  fixtureProfiles.drivers
);
