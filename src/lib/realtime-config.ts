/**
 * Live updates configuration for Green Path.
 *
 * - Trip request changes use Supabase Realtime `postgres_changes` on `public.trip_requests`
 *   (see `useTripRequestsRealtime`). Row-level security still applies to payloads.
 *
 * Future extension points (not implemented):
 * - `broadcast` channels for typing / ephemeral UI
 * - `presence` for “who is viewing this trip”
 * - Dedicated `trip_updates` table for audit + fan-out if you outgrow postgres_changes volume
 */

export const TRIP_REQUESTS_REALTIME_TABLE = "trip_requests" as const;

/** When false, My Trips falls back to initial fetch + manual actions only. */
export function isTripRequestsRealtimeEnabled() {
  return process.env.NEXT_PUBLIC_ENABLE_TRIP_REQUESTS_REALTIME !== "false";
}
