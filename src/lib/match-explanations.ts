import type { MatchExplanationBuckets } from "@/lib/matching";

type MatchSummaryInput = {
  explanation?: MatchExplanationBuckets;
  reasons?: string[];
  relaxedSoftPrefsUsed?: string[];
  hardRequirementsMet?: string[];
};

type RankedRequestSummaryInput = {
  rankReasons?: string[];
  isTopRanked?: boolean;
};

function topBucket(explanation?: MatchExplanationBuckets) {
  if (!explanation) return null;
  const entries: Array<["logistics" | "comfort" | "trust", number]> = [
    ["logistics", explanation.logistics],
    ["comfort", explanation.comfort],
    ["trust", explanation.trust],
  ];
  entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return entries[0]?.[0] ?? null;
}

function compactReason(reason: string) {
  const value = reason.trim();
  if (!value) return null;
  if (value.startsWith("Route fit:")) return "strong route alignment";
  if (value.includes("Verified")) return "verified user";
  if (value.includes("Comfort") || value.includes("quiet") || value.includes("music") || value.includes("conversation")) {
    return "high comfort compatibility";
  }
  if (value.includes("Time fit")) return "good time alignment";
  if (value.includes("Accessibility")) return "accessibility requirements met";
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function sentenceFromParts(parts: string[]) {
  const compact = Array.from(new Set(parts.filter(Boolean)));
  if (compact.length === 0) return "Strong overall compatibility.";
  if (compact.length === 1) return `${capitalize(compact[0])}.`;
  if (compact.length === 2) return `${capitalize(compact[0])} and ${compact[1]}.`;
  return `${capitalize(compact[0])}, ${compact[1]}, and ${compact[2]}.`;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function summarizeMatchForUser(input: MatchSummaryInput) {
  const parts: string[] = [];
  const bucket = topBucket(input.explanation);
  switch (bucket) {
    case "logistics":
      parts.push("strong route alignment");
      break;
    case "comfort":
      parts.push("high comfort compatibility");
      break;
    case "trust":
      parts.push("solid trust and verification fit");
      break;
    default:
      break;
  }

  for (const reason of input.reasons ?? []) {
    const compact = compactReason(reason);
    if (compact) parts.push(compact);
  }

  if ((input.hardRequirementsMet?.length ?? 0) > 0) {
    parts.push("meets your required constraints");
  }

  const summary = sentenceFromParts(parts.slice(0, 3));
  if ((input.relaxedSoftPrefsUsed?.length ?? 0) > 0) {
    return `${summary} Some non-critical preferences were relaxed to keep more viable matches visible.`;
  }
  return summary;
}

export function summarizeRankedRequestForDriver(input: RankedRequestSummaryInput) {
  const reasons = input.rankReasons ?? [];
  const leading: string[] = [];

  if (input.isTopRanked) {
    leading.push("Best request based on detour efficiency and rider compatibility");
  }

  for (const reason of reasons) {
    if (reason.toLowerCase().includes("detour")) {
      leading.push("strong route efficiency");
    } else if (reason.toLowerCase().includes("comfort")) {
      leading.push("good comfort fit");
    } else if (reason.toLowerCase().includes("verified")) {
      leading.push("verified rider requirements are clear");
    }
  }

  return sentenceFromParts(leading.slice(0, 3));
}
