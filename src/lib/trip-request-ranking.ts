import { estimateDetourKm, type GeoPoint } from "@/lib/matching";
import { summarizeRankedRequestForDriver } from "@/lib/match-explanations";
import { defaultRidePreferences, parseRidePreferences, preferenceSoftAlignment } from "@/lib/preferences-schema";

export type TripRequestRankInput = {
  id: string;
  created_at: string;
  rider_preferences_snapshot?: unknown;
  rider_start_lat?: number | null;
  rider_start_lng?: number | null;
  rider_end_lat?: number | null;
  rider_end_lng?: number | null;
};

export type RankedTripRequest = TripRequestRankInput & {
  rank: number;
  rank_score: number;
  rank_reasons: string[];
  rank_summary: string;
};

function scoreRequest(
  req: TripRequestRankInput,
  driverPrefsRaw: unknown,
  driverRoute: { start: GeoPoint; end: GeoPoint }
): { score: number; reasons: string[] } {
  const riderPrefs = parseRidePreferences(req.rider_preferences_snapshot) ?? defaultRidePreferences;
  const driverPrefs = parseRidePreferences(driverPrefsRaw) ?? defaultRidePreferences;
  const { score01, labels } = preferenceSoftAlignment(driverPrefs, riderPrefs);
  let score = 55 * score01;
  const reasons: string[] = [];
  if (labels.length) reasons.push(`Comfort fit (${labels.slice(0, 3).join(", ")})`);

  const rs =
    typeof req.rider_start_lat === "number" &&
    typeof req.rider_start_lng === "number" &&
    typeof req.rider_end_lat === "number" &&
    typeof req.rider_end_lng === "number"
      ? { lat: req.rider_start_lat, lng: req.rider_start_lng }
      : null;
  const re =
    typeof req.rider_end_lat === "number" &&
    typeof req.rider_end_lng === "number" &&
    rs
      ? { lat: req.rider_end_lat, lng: req.rider_end_lng }
      : null;

  if (rs && re) {
    const detour = estimateDetourKm(driverRoute.start, driverRoute.end, rs, re);
    const detourScore = Math.max(0, 1 - Math.min(1, detour / 25));
    score += 35 * detourScore;
    reasons.push(`Route efficiency ~${Math.round(detour * 10) / 10} km detour`);
  } else {
    score += 20;
    reasons.push("Route details not provided — ranked by preferences");
  }

  if (riderPrefs.verifiedOnly) {
    reasons.push("Requested verified-only preferences");
  }

  score += 10 * (riderPrefs.verifiedOnly ? 0.2 : 0.5);

  return { score, reasons };
}

export function rankTripRequestsForDriver(
  requests: TripRequestRankInput[],
  driverPrefsRaw: unknown,
  driverRoute: { start: GeoPoint; end: GeoPoint }
): RankedTripRequest[] {
  const scored = requests.map((r) => {
    const { score, reasons } = scoreRequest(r, driverPrefsRaw, driverRoute);
    return { ...r, rank_score: Math.round(score * 100) / 100, rank_reasons: reasons };
  });

  scored.sort((a, b) => {
    if (b.rank_score !== a.rank_score) return b.rank_score - a.rank_score;
    return a.id.localeCompare(b.id);
  });

  return scored.map((r, i) => ({
    ...r,
    rank: i + 1,
    rank_summary: summarizeRankedRequestForDriver({
      rankReasons: r.rank_reasons,
      isTopRanked: i === 0,
    }),
  }));
}
