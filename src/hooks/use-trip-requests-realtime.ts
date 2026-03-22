"use client";

import { useEffect, useRef, useState } from "react";
import type {
  RealtimePostgresChangesPayload,
} from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isTripRequestsRealtimeEnabled, TRIP_REQUESTS_REALTIME_TABLE } from "@/lib/realtime-config";

export type TripRequestRealtimeStatus = "idle" | "connecting" | "subscribed" | "disabled" | "error";

type PostgresChangePayload = {
  eventType: "INSERT" | "UPDATE" | "DELETE";
};

type RealtimeRow = Record<string, unknown>;
type RealtimeSubscribeStatus =
  | "SUBSCRIBED"
  | "TIMED_OUT"
  | "CLOSED"
  | "CHANNEL_ERROR";

/**
 * Subscribes to `trip_requests` changes where the current user is rider or driver.
 * Use for refreshing lists (e.g. My Trips) when another party creates or updates a request.
 */
export function useTripRequestsRealtime(
  userId: string | null,
  onChange: (payload: PostgresChangePayload) => void,
  options?: { enabled?: boolean }
) {
  const [status, setStatus] = useState<TripRequestRealtimeStatus>("idle");
  const cbRef = useRef(onChange);
  cbRef.current = onChange;

  const enabled =
    (options?.enabled ?? true) && isTripRequestsRealtimeEnabled() && Boolean(userId);

  useEffect(() => {
    if (!enabled || !userId) {
      setStatus("disabled");
      return;
    }

    let cancelled = false;
    const supabase = createSupabaseBrowserClient();
    setStatus("connecting");

    const channel = supabase
      .channel(`trip_requests_live:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: TRIP_REQUESTS_REALTIME_TABLE,
          filter: `rider_user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresChangesPayload<RealtimeRow>) => {
          const eventType = payload.eventType as PostgresChangePayload["eventType"];
          cbRef.current({ eventType });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: TRIP_REQUESTS_REALTIME_TABLE,
          filter: `driver_user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresChangesPayload<RealtimeRow>) => {
          const eventType = payload.eventType as PostgresChangePayload["eventType"];
          cbRef.current({ eventType });
        }
      )
      .subscribe((subscribeStatus: RealtimeSubscribeStatus, err?: Error) => {
        if (cancelled) return;
        if (subscribeStatus === "SUBSCRIBED") {
          setStatus("subscribed");
        } else if (subscribeStatus === "CHANNEL_ERROR" || subscribeStatus === "TIMED_OUT") {
          setStatus("error");
          if (err) console.warn("[trip_requests realtime]", subscribeStatus, err);
        }
      });

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
      setStatus("idle");
    };
  }, [enabled, userId]);

  return { status: enabled ? status : ("disabled" as const) };
}
