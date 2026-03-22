import type { Gender, PreferenceLevel } from "@/lib/matching";

export type { Gender, PreferenceLevel };

export type RidePreferences = {
  maxDetourKm: number;
  timeFlexibilityMin: number;
  noiseLevelPreference: number;
  musicOk: boolean;
  scentFree: boolean;
  temperaturePreference: number;
  luggageSpace: "none" | "small" | "medium" | "large";
  vehicleSize: "compact" | "sedan" | "suv" | "van";
  conversationLevel: number;
  languages: string[];
  smokingOk: boolean;
  petsOk: boolean;
  wheelchairAccessible: boolean;
  mobilityAidSpace: boolean;
  verifiedOnly: boolean;
  sameGenderPreference: boolean;
  quietRide: PreferenceLevel;
  conversation: PreferenceLevel;
  music: PreferenceLevel;
  sameProgram: "prefer" | "neutral";
  requireDriverGender: Exclude<Gender, "prefer_not"> | null;
  requireAccessibility: boolean;
  requirePetsAllowed: boolean;
  genderOnly: Exclude<Gender, "prefer_not"> | null;
  program: string;
  gender: Gender;
  /** Rider preference: strict = no soft-weight reduction when few candidates; relaxed = allow. */
  matchStrictness?: "strict" | "relaxed";
};

export const defaultRidePreferences: RidePreferences = {
  maxDetourKm: 5,
  timeFlexibilityMin: 15,
  noiseLevelPreference: 50,
  musicOk: true,
  scentFree: false,
  temperaturePreference: 50,
  luggageSpace: "small",
  vehicleSize: "sedan",
  conversationLevel: 50,
  languages: ["English"],
  smokingOk: false,
  petsOk: false,
  wheelchairAccessible: false,
  mobilityAidSpace: false,
  verifiedOnly: true,
  sameGenderPreference: false,
  quietRide: "neutral",
  conversation: "neutral",
  music: "neutral",
  sameProgram: "neutral",
  requireDriverGender: null,
  requireAccessibility: false,
  requirePetsAllowed: false,
  genderOnly: null,
  program: "",
  gender: "prefer_not",
  matchStrictness: "relaxed",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseRidePreferences(value: unknown): RidePreferences | null {
  if (!isRecord(value)) return null;

  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  const stringArray = (v: unknown, fallback: string[]) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : fallback;
  const enumPref = (v: unknown, fallback: PreferenceLevel) =>
    v === "prefer" || v === "neutral" || v === "avoid" ? v : fallback;
  const enumProgramPref = (v: unknown, fallback: "prefer" | "neutral") =>
    v === "prefer" || v === "neutral" ? v : fallback;
  const enumGender = (v: unknown, fallback: Gender) =>
    v === "female" || v === "male" || v === "nonbinary" || v === "prefer_not" ? v : fallback;
  const enumRequiredGender = (v: unknown, fallback: Exclude<Gender, "prefer_not"> | null) =>
    v === "female" || v === "male" || v === "nonbinary" ? v : fallback;
  const stringValue = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);

  const luggageRaw = value.luggageSpace;
  const luggageSpace =
    luggageRaw === "none" || luggageRaw === "small" || luggageRaw === "medium" || luggageRaw === "large"
      ? luggageRaw
      : defaultRidePreferences.luggageSpace;

  const vehicleRaw = value.vehicleSize;
  const vehicleSize =
    vehicleRaw === "compact" || vehicleRaw === "sedan" || vehicleRaw === "suv" || vehicleRaw === "van"
      ? vehicleRaw
      : defaultRidePreferences.vehicleSize;

  const strictRaw = value.matchStrictness;
  const matchStrictness =
    strictRaw === "strict" || strictRaw === "relaxed" ? strictRaw : defaultRidePreferences.matchStrictness;

  return {
    maxDetourKm: num(value.maxDetourKm, defaultRidePreferences.maxDetourKm),
    timeFlexibilityMin: num(value.timeFlexibilityMin, defaultRidePreferences.timeFlexibilityMin),
    noiseLevelPreference: num(value.noiseLevelPreference, defaultRidePreferences.noiseLevelPreference),
    musicOk: bool(value.musicOk, defaultRidePreferences.musicOk),
    scentFree: bool(value.scentFree, defaultRidePreferences.scentFree),
    temperaturePreference: num(value.temperaturePreference, defaultRidePreferences.temperaturePreference),
    luggageSpace,
    vehicleSize,
    conversationLevel: num(value.conversationLevel, defaultRidePreferences.conversationLevel),
    languages: stringArray(value.languages, defaultRidePreferences.languages),
    smokingOk: bool(value.smokingOk, defaultRidePreferences.smokingOk),
    petsOk: bool(value.petsOk, defaultRidePreferences.petsOk),
    wheelchairAccessible: bool(value.wheelchairAccessible, defaultRidePreferences.wheelchairAccessible),
    mobilityAidSpace: bool(value.mobilityAidSpace, defaultRidePreferences.mobilityAidSpace),
    verifiedOnly: bool(value.verifiedOnly, defaultRidePreferences.verifiedOnly),
    sameGenderPreference: bool(value.sameGenderPreference, defaultRidePreferences.sameGenderPreference),
    quietRide: enumPref(value.quietRide, defaultRidePreferences.quietRide),
    conversation: enumPref(value.conversation, defaultRidePreferences.conversation),
    music: enumPref(value.music, defaultRidePreferences.music),
    sameProgram: enumProgramPref(value.sameProgram, defaultRidePreferences.sameProgram),
    requireDriverGender: enumRequiredGender(value.requireDriverGender, defaultRidePreferences.requireDriverGender),
    requireAccessibility: bool(value.requireAccessibility, defaultRidePreferences.requireAccessibility),
    requirePetsAllowed: bool(value.requirePetsAllowed, defaultRidePreferences.requirePetsAllowed),
    genderOnly: enumRequiredGender(value.genderOnly, defaultRidePreferences.genderOnly),
    program: stringValue(value.program, defaultRidePreferences.program),
    gender: enumGender(value.gender, defaultRidePreferences.gender),
    matchStrictness,
  };
}

export function mergeRidePreferences(partial: unknown): RidePreferences {
  const parsed = parseRidePreferences(partial);
  if (!parsed) return { ...defaultRidePreferences };
  return { ...defaultRidePreferences, ...parsed };
}

/** Soft 0..1 alignment score for comfort/trust-style dimensions (not used as hard filters). */
export function preferenceSoftAlignment(driver: RidePreferences, rider: RidePreferences): {
  score01: number;
  labels: string[];
} {
  const labels: string[] = [];
  let sum = 0;
  let n = 0;

  const tol = 25;
  const noise =
    1 - Math.min(1, Math.abs(driver.noiseLevelPreference - rider.noiseLevelPreference) / 100);
  sum += noise;
  n += 1;
  if (noise >= 0.85) labels.push("noise level");

  const temp =
    1 - Math.min(1, Math.abs(driver.temperaturePreference - rider.temperaturePreference) / 100);
  sum += temp;
  n += 1;
  if (temp >= 0.85) labels.push("temperature");

  const conv =
    1 - Math.min(1, Math.abs(driver.conversationLevel - rider.conversationLevel) / 100);
  sum += conv;
  n += 1;
  if (conv >= 0.85) labels.push("conversation style");

  const scent = !rider.scentFree || driver.scentFree ? 1 : 0.4;
  sum += scent;
  n += 1;
  if (scent >= 0.95) labels.push("scent preferences");

  const smoke = rider.smokingOk || !driver.smokingOk ? 1 : 0.35;
  sum += smoke;
  n += 1;

  const pets = rider.petsOk || !driver.petsOk ? 1 : 0.4;
  sum += pets;
  n += 1;

  const petsHard = rider.requirePetsAllowed && !driver.petsOk ? 0 : 1;
  sum += petsHard;
  n += 1;

  const wheelchair = !rider.wheelchairAccessible || driver.wheelchairAccessible ? 1 : 0.2;
  sum += wheelchair;
  n += 1;

  const mobility = !rider.mobilityAidSpace || driver.mobilityAidSpace ? 1 : 0.2;
  sum += mobility;
  n += 1;

  const langs =
    !driver.languages?.length || !rider.languages?.length
      ? 0.7
      : rider.languages.some((l) => driver.languages.includes(l))
        ? 1
        : 0.4;
  sum += langs;
  n += 1;
  if (langs >= 0.95) labels.push("language overlap");

  const orderL = ["none", "small", "medium", "large"] as const;
  const luggage =
    orderL.indexOf(driver.luggageSpace) >= orderL.indexOf(rider.luggageSpace) ? 1 : 0.45;
  sum += luggage;
  n += 1;

  const orderV = ["compact", "sedan", "suv", "van"] as const;
  const veh = orderV.indexOf(driver.vehicleSize) >= orderV.indexOf(rider.vehicleSize) ? 1 : 0.45;
  sum += veh;
  n += 1;

  const score01 = n > 0 ? Math.max(0, Math.min(1, sum / n)) : 0.75;
  return { score01, labels };
}
