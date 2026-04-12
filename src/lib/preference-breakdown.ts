import { mergeRidePreferences, type RidePreferences } from "@/lib/preferences-schema";

export type PreferenceBreakdownStatus = "match" | "kind_of" | "mismatch";

export type PreferenceBreakdownItem = {
  key: string;
  label: string;
  status: PreferenceBreakdownStatus;
  yourValue: string;
  theirValue: string;
  detail: string;
};

function boolLabel(value: boolean, yes = "Yes", no = "No") {
  return value ? yes : no;
}

function prefLevelLabel(value: RidePreferences["quietRide"]) {
  switch (value) {
    case "prefer":
      return "Prefer";
    case "avoid":
      return "Avoid";
    default:
      return "Neutral";
  }
}

function statusForPreferenceLevel(
  viewer: RidePreferences["quietRide"],
  counterpart: RidePreferences["quietRide"]
): PreferenceBreakdownStatus {
  if (viewer === counterpart) return "match";
  if (viewer === "neutral" || counterpart === "neutral") return "kind_of";
  return "mismatch";
}

function statusForNumericGap(diff: number, exactCutoff: number, partialCutoff: number): PreferenceBreakdownStatus {
  if (diff <= exactCutoff) return "match";
  if (diff <= partialCutoff) return "kind_of";
  return "mismatch";
}

function statusForRequirement(required: boolean, supported: boolean): PreferenceBreakdownStatus {
  if (required) return supported ? "match" : "mismatch";
  return supported ? "kind_of" : "match";
}

function statusForBooleanPreference(viewer: boolean, counterpart: boolean): PreferenceBreakdownStatus {
  if (viewer === counterpart) return "match";
  if (!viewer) return "kind_of";
  return "mismatch";
}

function statusForRankedSize(
  viewer: RidePreferences["luggageSpace"] | RidePreferences["vehicleSize"],
  counterpart: RidePreferences["luggageSpace"] | RidePreferences["vehicleSize"],
  order: readonly string[]
): PreferenceBreakdownStatus {
  const viewerIndex = order.indexOf(viewer);
  const counterpartIndex = order.indexOf(counterpart);
  if (viewerIndex === counterpartIndex) return "match";
  if (counterpartIndex > viewerIndex) return "kind_of";
  return "mismatch";
}

function formatPercent(value: number) {
  return `${Math.round(value)}%`;
}

function languageSummary(viewer: string[], counterpart: string[]) {
  const overlap = viewer.filter((language) => counterpart.includes(language));
  if (overlap.length) {
    return {
      status: "match" as const,
      yourValue: viewer.join(", "),
      theirValue: counterpart.join(", "),
      detail: `Shared language${overlap.length === 1 ? "" : "s"}: ${overlap.join(", ")}.`,
    };
  }

  if (!viewer.length || !counterpart.length) {
    return {
      status: "kind_of" as const,
      yourValue: viewer.length ? viewer.join(", ") : "No preference set",
      theirValue: counterpart.length ? counterpart.join(", ") : "Not specified",
      detail: "Language preference is only set on one side.",
    };
  }

  return {
    status: "mismatch" as const,
    yourValue: viewer.join(", "),
    theirValue: counterpart.join(", "),
    detail: "No shared language was found.",
  };
}

function sameProgramSummary(viewer: RidePreferences, counterpart: RidePreferences) {
  const viewerProgram = viewer.program.trim();
  const counterpartProgram = counterpart.program.trim();
  const viewerPrefersSameProgram = viewer.sameProgram === "prefer";

  if (!viewerPrefersSameProgram) {
    return {
      status: "kind_of" as const,
      yourValue: "Nice to have",
      theirValue: counterpartProgram || "Not specified",
      detail: "You did not require a same-program match.",
    };
  }

  if (!viewerProgram || !counterpartProgram) {
    return {
      status: "kind_of" as const,
      yourValue: viewerProgram || "Not specified",
      theirValue: counterpartProgram || "Not specified",
      detail: "Program details are incomplete, so this could not be confirmed.",
    };
  }

  if (viewerProgram.toLowerCase() === counterpartProgram.toLowerCase()) {
    return {
      status: "match" as const,
      yourValue: viewerProgram,
      theirValue: counterpartProgram,
      detail: "Program preference aligns exactly.",
    };
  }

  return {
    status: "mismatch" as const,
    yourValue: viewerProgram,
    theirValue: counterpartProgram,
    detail: "Programs differ even though you prefer the same program.",
  };
}

function genderSummary(viewer: RidePreferences, counterpart: RidePreferences) {
  const requestedGender = viewer.requireDriverGender ?? viewer.genderOnly;
  const counterpartGender = counterpart.gender;

  if (!requestedGender) {
    return {
      status: "kind_of" as const,
      yourValue: "No preference",
      theirValue: counterpartGender === "prefer_not" ? "Not specified" : counterpartGender,
      detail: "No gender requirement is set on your side.",
    };
  }

  if (counterpartGender === requestedGender) {
    return {
      status: "match" as const,
      yourValue: requestedGender,
      theirValue: counterpartGender,
      detail: "Gender preference is satisfied.",
    };
  }

  if (counterpartGender === "prefer_not") {
    return {
      status: "kind_of" as const,
      yourValue: requestedGender,
      theirValue: "Not specified",
      detail: "They did not share a gender, so this cannot be fully confirmed.",
    };
  }

  return {
    status: "mismatch" as const,
    yourValue: requestedGender,
    theirValue: counterpartGender,
    detail: "Gender preference does not align.",
  };
}

export function buildPreferenceBreakdown(viewerRaw: unknown, counterpartRaw: unknown): PreferenceBreakdownItem[] {
  const viewer = mergeRidePreferences(viewerRaw);
  const counterpart = mergeRidePreferences(counterpartRaw);

  const noiseDiff = Math.abs(viewer.noiseLevelPreference - counterpart.noiseLevelPreference);
  const tempDiff = Math.abs(viewer.temperaturePreference - counterpart.temperaturePreference);
  const conversationDiff = Math.abs(viewer.conversationLevel - counterpart.conversationLevel);
  const languages = languageSummary(viewer.languages, counterpart.languages);
  const sameProgram = sameProgramSummary(viewer, counterpart);
  const gender = genderSummary(viewer, counterpart);

  return [
    {
      key: "quietRide",
      label: "Quiet ride",
      status: statusForPreferenceLevel(viewer.quietRide, counterpart.quietRide),
      yourValue: prefLevelLabel(viewer.quietRide),
      theirValue: prefLevelLabel(counterpart.quietRide),
      detail: "Compares whether both sides want a quiet or more active ride.",
    },
    {
      key: "conversation",
      label: "Conversation vibe",
      status: statusForPreferenceLevel(viewer.conversation, counterpart.conversation),
      yourValue: prefLevelLabel(viewer.conversation),
      theirValue: prefLevelLabel(counterpart.conversation),
      detail: "Shows whether both sides want a chatty or low-conversation ride.",
    },
    {
      key: "music",
      label: "Music style",
      status: statusForPreferenceLevel(viewer.music, counterpart.music),
      yourValue: prefLevelLabel(viewer.music),
      theirValue: prefLevelLabel(counterpart.music),
      detail: "Compares music preference intensity, not a specific genre.",
    },
    {
      key: "noiseLevelPreference",
      label: "Noise level",
      status: statusForNumericGap(noiseDiff, 10, 25),
      yourValue: formatPercent(viewer.noiseLevelPreference),
      theirValue: formatPercent(counterpart.noiseLevelPreference),
      detail: "Smaller gaps mean both sides prefer a similar cabin volume.",
    },
    {
      key: "temperaturePreference",
      label: "Temperature",
      status: statusForNumericGap(tempDiff, 10, 25),
      yourValue: formatPercent(viewer.temperaturePreference),
      theirValue: formatPercent(counterpart.temperaturePreference),
      detail: "Compares whether both sides prefer a similar cabin temperature.",
    },
    {
      key: "conversationLevel",
      label: "Conversation level",
      status: statusForNumericGap(conversationDiff, 10, 25),
      yourValue: formatPercent(viewer.conversationLevel),
      theirValue: formatPercent(counterpart.conversationLevel),
      detail: "Captures how much back-and-forth each side is comfortable with.",
    },
    {
      key: "scentFree",
      label: "Scent-free",
      status: statusForRequirement(viewer.scentFree, counterpart.scentFree),
      yourValue: boolLabel(viewer.scentFree, "Required", "No preference"),
      theirValue: boolLabel(counterpart.scentFree, "Scent-free", "Not scent-free"),
      detail: "Useful for riders or drivers sensitive to perfumes or other scents.",
    },
    {
      key: "smokingOk",
      label: "Smoking",
      status: statusForBooleanPreference(viewer.smokingOk, counterpart.smokingOk),
      yourValue: boolLabel(viewer.smokingOk, "Smoking okay", "No smoking"),
      theirValue: boolLabel(counterpart.smokingOk, "Smoking okay", "No smoking"),
      detail: "Flags whether smoking is acceptable in the ride context.",
    },
    {
      key: "petsOk",
      label: "Pets",
      status: statusForRequirement(viewer.requirePetsAllowed || viewer.petsOk, counterpart.petsOk),
      yourValue: viewer.requirePetsAllowed ? "Required" : boolLabel(viewer.petsOk, "Okay", "Not okay"),
      theirValue: boolLabel(counterpart.petsOk, "Allowed", "Not allowed"),
      detail: "Shows whether pets are allowed when one side cares about that.",
    },
    {
      key: "wheelchairAccessible",
      label: "Wheelchair access",
      status: statusForRequirement(
        viewer.requireAccessibility || viewer.wheelchairAccessible,
        counterpart.wheelchairAccessible
      ),
      yourValue: viewer.requireAccessibility || viewer.wheelchairAccessible ? "Needed" : "Not needed",
      theirValue: boolLabel(counterpart.wheelchairAccessible, "Available", "Unavailable"),
      detail: "Checks whether wheelchair-friendly access is available when needed.",
    },
    {
      key: "mobilityAidSpace",
      label: "Mobility aid space",
      status: statusForRequirement(viewer.mobilityAidSpace, counterpart.mobilityAidSpace),
      yourValue: boolLabel(viewer.mobilityAidSpace, "Needed", "Not needed"),
      theirValue: boolLabel(counterpart.mobilityAidSpace, "Available", "Unavailable"),
      detail: "Looks at room for walkers, canes, or similar mobility aids.",
    },
    {
      key: "languages",
      label: "Languages",
      status: languages.status,
      yourValue: languages.yourValue,
      theirValue: languages.theirValue,
      detail: languages.detail,
    },
    {
      key: "luggageSpace",
      label: "Luggage space",
      status: statusForRankedSize(viewer.luggageSpace, counterpart.luggageSpace, ["none", "small", "medium", "large"]),
      yourValue: viewer.luggageSpace,
      theirValue: counterpart.luggageSpace,
      detail: "Compares whether available luggage space meets your expectation.",
    },
    {
      key: "vehicleSize",
      label: "Vehicle size",
      status: statusForRankedSize(viewer.vehicleSize, counterpart.vehicleSize, ["compact", "sedan", "suv", "van"]),
      yourValue: viewer.vehicleSize,
      theirValue: counterpart.vehicleSize,
      detail: "A larger vehicle than requested is treated as a partial fit, not a mismatch.",
    },
    {
      key: "sameProgram",
      label: "Same program",
      status: sameProgram.status,
      yourValue: sameProgram.yourValue,
      theirValue: sameProgram.theirValue,
      detail: sameProgram.detail,
    },
    {
      key: "genderPreference",
      label: "Gender preference",
      status: gender.status,
      yourValue: gender.yourValue,
      theirValue: gender.theirValue,
      detail: gender.detail,
    },
  ];
}
