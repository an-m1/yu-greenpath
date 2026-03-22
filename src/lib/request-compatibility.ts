import { mergeRidePreferences, type RidePreferences } from "@/lib/preferences-schema";
import type { Gender } from "@/lib/matching";

type CompatibilityInput = {
  driverPreferences: unknown;
  riderPreferences: unknown;
  driverVerified?: boolean;
  riderGender?: Gender | null;
  driverGender?: Gender | null;
};

export type HardCompatibilityResult = {
  ok: boolean;
  hardRequirementsMet: string[];
  failReasons: string[];
  driverPreferences: RidePreferences;
  riderPreferences: RidePreferences;
};

export function evaluateHardPreferenceCompatibility(input: CompatibilityInput): HardCompatibilityResult {
  const driverPreferences = mergeRidePreferences(input.driverPreferences);
  const riderPreferences = mergeRidePreferences(input.riderPreferences);
  const hardRequirementsMet: string[] = [];
  const failReasons: string[] = [];

  const riderGender = input.riderGender ?? riderPreferences.gender ?? "prefer_not";
  const driverGender = input.driverGender ?? driverPreferences.gender ?? "prefer_not";

  if (riderPreferences.verifiedOnly) {
    if (input.driverVerified) {
      hardRequirementsMet.push("Verified driver");
    } else {
      failReasons.push("Driver is not verified for driving");
    }
  }

  if (riderPreferences.requireAccessibility || riderPreferences.wheelchairAccessible || riderPreferences.mobilityAidSpace) {
    if (driverPreferences.wheelchairAccessible || driverPreferences.mobilityAidSpace) {
      hardRequirementsMet.push("Accessibility support");
    } else {
      failReasons.push("Accessibility requirement not met");
    }
  }

  if (riderPreferences.requirePetsAllowed) {
    if (driverPreferences.petsOk) {
      hardRequirementsMet.push("Pets allowed");
    } else {
      failReasons.push("Pets are required for this rider");
    }
  } else if (!riderPreferences.petsOk && driverPreferences.petsOk) {
    failReasons.push("Pets are not allowed by this rider");
  }

  if (riderPreferences.requireDriverGender) {
    if (driverGender === riderPreferences.requireDriverGender) {
      hardRequirementsMet.push("Requested driver gender");
    } else {
      failReasons.push("Requested driver gender unavailable");
    }
  }

  if (driverPreferences.genderOnly) {
    if (riderGender === driverPreferences.genderOnly) {
      hardRequirementsMet.push("Driver gender-only requirement");
    } else {
      failReasons.push("Driver gender-only requirement not met");
    }
  }

  return {
    ok: failReasons.length === 0,
    hardRequirementsMet,
    failReasons,
    driverPreferences,
    riderPreferences,
  };
}
