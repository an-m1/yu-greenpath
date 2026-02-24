"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  MapPin,
  Navigation,
  Calendar,
  Clock,
  Users,
  DollarSign,
  FileText,
  AlertCircle,
  CheckCircle,
  Route as RouteIcon,
} from "lucide-react";

import { authedFetch } from "@/lib/authedFetch";
import type { LineString } from "geojson";
import { createSupabaseBrowserClient } from "@/lib/supabaseClient";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { defaultPreferences, RidePreferencesPanel } from "@/components/ride-preferences";

type LatLng = { lat: number; lng: number };
type NominatimResult = { display_name: string; lat: string; lon: string };
type GeoapifyResult = {
  formatted: string;
  lat: number;
  lon: number;
  place_id?: string;
  name?: string;
  address_line1?: string;
  address_line2?: string;
};

const OSMMap = dynamic(
  () => import("@/components/osm-map").then((mod) => mod.OSMMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[420px] w-full rounded-2xl bg-muted animate-pulse" />
    ),
  }
);

export default function PostTripPage() {
  const [mounted, setMounted] = useState(false);
  // ---------- Form fields (UI 1) ----------
  const [startArea, setStartArea] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");
  const [seats, setSeats] = useState("");
  const [costPerRider, setCostPerRider] = useState("");
  const [maxGapKm, setMaxGapKm] = useState("10");
  const [notes, setNotes] = useState("");
  const [driverPreferences, setDriverPreferences] = useState(defaultPreferences);

  const [startSuggestions, setStartSuggestions] = useState<GeoapifyResult[]>([]);
  const [endSuggestions, setEndSuggestions] = useState<GeoapifyResult[]>([]);
  const [startActive, setStartActive] = useState(0);
  const [endActive, setEndActive] = useState(0);
  const [startFocused, setStartFocused] = useState(false);
  const [endFocused, setEndFocused] = useState(false);
  const [startLoading, setStartLoading] = useState(false);
  const [endLoading, setEndLoading] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [endError, setEndError] = useState<string | null>(null);
  const startInputRef = useRef<HTMLInputElement | null>(null);
  const endInputRef = useRef<HTMLInputElement | null>(null);
  const [startDropdownRect, setStartDropdownRect] = useState<DOMRect | null>(null);
  const [endDropdownRect, setEndDropdownRect] = useState<DOMRect | null>(null);

  // ---------- Route + map (UI 2) ----------
  const [start, setStart] = useState<LatLng | null>(null);
  const [end, setEnd] = useState<LatLng | null>(null);
  const [startLabel, setStartLabel] = useState("");
  const [endLabel, setEndLabel] = useState("");

  const [route, setRoute] = useState<LineString | undefined>();
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const [durationS, setDurationS] = useState<number | null>(null);

  // ---------- UX state ----------
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [role, setRole] = useState<"rider" | "driver" | "both" | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const defaultBias = useMemo(() => ({ lat: 43.7735, lng: -79.5019 }), []);
  const [lastStartBias, setLastStartBias] = useState<LatLng | null>(null);
  const [lastEndBias, setLastEndBias] = useState<LatLng | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const s = window.localStorage.getItem("lastStartBias");
      const e = window.localStorage.getItem("lastEndBias");
      if (s) setLastStartBias(JSON.parse(s));
      if (e) setLastEndBias(JSON.parse(e));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const loadRole = async () => {
      const supabase = createSupabaseBrowserClient();
      const { data } = await supabase.auth.getSession();
      const r = data.session?.user?.user_metadata?.role;
      setRole(r === "rider" || r === "driver" || r === "both" ? r : null);
      setAuthChecked(true);
    };
    loadRole();
  }, []);

  useEffect(() => {
    if (!startFocused) return;
    const q = startArea.trim();
    if (q.length < 2) {
      setStartSuggestions([]);
      setStartActive(0);
      return;
    }

    const controller = new AbortController();
    const bias = start ?? lastStartBias ?? defaultBias;
    const timer = setTimeout(async () => {
      setStartLoading(true);
      setStartError(null);
      try {
        const res = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(q)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setStartError("Suggestions unavailable");
          return;
        }
        const data = await res.json();
        const results = Array.isArray(data?.results) ? (data.results as GeoapifyResult[]) : [];
        setStartSuggestions(results);
        setStartActive(0);
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setStartError("Suggestions unavailable");
      } finally {
        setStartLoading(false);
      }
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [startArea, startFocused, start, lastStartBias, defaultBias]);

  useEffect(() => {
    if (!endFocused) return;
    const q = destination.trim();
    if (q.length < 2) {
      setEndSuggestions([]);
      setEndActive(0);
      return;
    }

    const controller = new AbortController();
    const bias = end ?? lastEndBias ?? defaultBias;
    const timer = setTimeout(async () => {
      setEndLoading(true);
      setEndError(null);
      try {
        const res = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(q)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setEndError("Suggestions unavailable");
          return;
        }
        const data = await res.json();
        const results = Array.isArray(data?.results) ? (data.results as GeoapifyResult[]) : [];
        setEndSuggestions(results);
        setEndActive(0);
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setEndError("Suggestions unavailable");
      } finally {
        setEndLoading(false);
      }
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [destination, endFocused, end, lastEndBias, defaultBias]);

  useLayoutEffect(() => {
    if (!startFocused) return;
    const update = () => {
      const rect = startInputRef.current?.getBoundingClientRect() ?? null;
      setStartDropdownRect(rect);
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [startFocused, startSuggestions.length, startLoading, startError]);

  useLayoutEffect(() => {
    if (!endFocused) return;
    const update = () => {
      const rect = endInputRef.current?.getBoundingClientRect() ?? null;
      setEndDropdownRect(rect);
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [endFocused, endSuggestions.length, endLoading, endError]);

  const handleSelectSuggestion = (kind: "start" | "end", s: GeoapifyResult) => {
    const coords = { lat: s.lat, lng: s.lon };
    clearRoutePreview();
    if (kind === "start") {
      setStartArea(s.formatted);
      setStart(coords);
      setStartLabel(s.formatted);
      setStartSuggestions([]);
      setStartActive(0);
      setLastStartBias(coords);
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lastStartBias", JSON.stringify(coords));
      }
    } else {
      setDestination(s.formatted);
      setEnd(coords);
      setEndLabel(s.formatted);
      setEndSuggestions([]);
      setEndActive(0);
      setLastEndBias(coords);
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lastEndBias", JSON.stringify(coords));
      }
    }
  };

  // YorkU default center
  const center = useMemo(
    () => start ?? { lat: 43.7735, lng: -79.5019 },
    [start]
  );

  // ---------- Validation ----------
  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!startArea.trim()) newErrors.startArea = "Start area is required";
    if (!destination.trim()) newErrors.destination = "Destination is required";
    if (!date) newErrors.date = "Date is required";
    if (!timeFrom) newErrors.timeFrom = "Start time is required";
    if (!timeTo) newErrors.timeTo = "End time is required";
    if (!seats) newErrors.seats = "Number of seats is required";
    if (!maxGapKm) newErrors.maxGapKm = "Max gap is required";

    if (timeFrom && timeTo && timeFrom > timeTo) {
      newErrors.timeTo = "End time must be after start time";
    }

    if (costPerRider && Number(costPerRider) < 0) {
      newErrors.costPerRider = "Cost can’t be negative";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const resetForm = () => {
    setStartArea("");
    setDestination("");
    setDate("");
    setTimeFrom("");
    setTimeTo("");
    setSeats("");
    setCostPerRider("");
    setMaxGapKm("10");
    setNotes("");

    setStart(null);
    setEnd(null);
    setStartLabel("");
    setEndLabel("");
    setRoute(undefined);
    setDistanceM(null);
    setDurationS(null);

    setErrors({});
    setMsg(null);
    setIsSuccess(false);
  };

  const clearRoutePreview = () => {
    setRoute(undefined);
    setDistanceM(null);
    setDurationS(null);
  };

  // ---------- Geocode + route preview ----------
  async function geocode(q: string) {
    const endpoint = process.env.NEXT_PUBLIC_GEOCODE_ENDPOINT;
    if (!endpoint) throw new Error("Missing NEXT_PUBLIC_GEOCODE_ENDPOINT");

    const r = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`);
    const data: NominatimResult[] = await r.json();

    if (!Array.isArray(data) || data.length === 0) return null;

    return {
      lat: Number(data[0].lat),
      lng: Number(data[0].lon),
      label: data[0].display_name,
    };
  }

  async function fetchRouteMetrics(a: LatLng, b: LatLng) {
    const routeEndpoint = process.env.NEXT_PUBLIC_ROUTE_ENDPOINT;
    if (!routeEndpoint) throw new Error("Missing NEXT_PUBLIC_ROUTE_ENDPOINT");

    const r = await fetch(`${routeEndpoint}?start=${a.lat},${a.lng}&end=${b.lat},${b.lng}`);
    const data = await r.json();
    return {
      line: data?.routes?.[0]?.geometry as LineString | undefined,
      distance: typeof data?.routes?.[0]?.distance === "number" ? data.routes[0].distance : null,
      duration: typeof data?.routes?.[0]?.duration === "number" ? data.routes[0].duration : null,
    };
  }

  async function previewRoute() {
    setMsg(null);

    // basic guard so preview uses the same inputs as the form
    if (!startArea.trim() || !destination.trim()) {
      setMsg("Enter a Start Area and Destination first.");
      return;
    }

    setIsPreviewing(true);
    try {
      const startPoint = start ?? (await geocode(startArea));
      const endPoint = end ?? (await geocode(destination));

      if (!startPoint || !endPoint) {
        setMsg("Couldn’t find one of the addresses. Try being more specific.");
        return;
      }

      const a = { lat: startPoint.lat, lng: startPoint.lng };
      const b = { lat: endPoint.lat, lng: endPoint.lng };
      const startName = "label" in startPoint && typeof startPoint.label === "string" ? startPoint.label : startArea;
      const endName = "label" in endPoint && typeof endPoint.label === "string" ? endPoint.label : destination;

      setStart(a);
      setEnd(b);
      setStartLabel(startLabel || startName);
      setEndLabel(endLabel || endName);

      const { line, distance, duration } = await fetchRouteMetrics(a, b);
      setRoute(line);
      setDistanceM(distance);
      setDurationS(duration);

      if (!line) setMsg("Route service didn’t return a route.");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Route preview failed");
    } finally {
      setIsPreviewing(false);
    }
  }

  // ---------- Submit ----------
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (!validate()) return;

    // Require a preview so we have coordinates + distance/ETA
    if (!start || !end || !startLabel || !endLabel) {
      setMsg("Please preview the route first so we can save coordinates.");
      return;
    }

    setIsSubmitting(true);
    try {
      let routeDistanceM = distanceM;
      let routeDurationS = durationS;

      if (!(typeof routeDistanceM === "number" && routeDistanceM > 0) || !(typeof routeDurationS === "number" && routeDurationS > 0)) {
        const { line, distance, duration } = await fetchRouteMetrics(start, end);
        routeDistanceM = distance;
        routeDurationS = duration;
        setRoute(line);
        setDistanceM(distance);
        setDurationS(duration);
      }

      if (!(typeof routeDistanceM === "number" && routeDistanceM > 0) || !(typeof routeDurationS === "number" && routeDurationS > 0)) {
        setMsg("Couldn’t calculate route distance/ETA. Please click Preview Route and try again.");
        return;
      }

      const res = await authedFetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // original API shape (keep if your backend expects these)
          from: startArea,
          to: destination,
          date,
          timeFrom,
          timeTo,
          seats: Number(seats),
          costPerRider: costPerRider === "" ? null : Number(costPerRider),
          max_gap_m: Number(maxGapKm) > 0 ? Math.round(Number(maxGapKm) * 1000) : null,
          notes,
          driver_preferences: driverPreferences,

          // route/map fields (backend can ignore if not used)
          start_label: startLabel,
          end_label: endLabel,
          start_lat: start.lat,
          start_lng: start.lng,
          end_lat: end.lat,
          end_lng: end.lng,
          distance_m: routeDistanceM,
          duration_s: routeDurationS,

          // optional: store geometry if you want (comment out if not needed)
          route_geojson: route ?? null,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && (data.ok === undefined || data.ok === true)) {
        setIsSuccess(true);
      } else {
        setMsg(data.error || "Could not create trip.");
      }
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---------- Success screen ----------
  if (isSuccess) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-xl mx-auto">
          <Card className="border-border shadow-sm">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
                <CheckCircle className="h-8 w-8 text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                Trip Posted!
              </h2>
              <p className="text-muted-foreground text-center mb-6 max-w-sm">
                Your trip has been posted successfully. You&apos;ll receive
                notifications when riders request to join.
              </p>
              <div className="flex gap-4">
                <Button variant="outline" onClick={resetForm}>
                  Post Another Trip
                </Button>
                <Button asChild>
                  <a href="/my-trips">View My Trips</a>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // ---------- Main UI ----------
  if (authChecked && role === "rider") {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-xl mx-auto">
          <Card className="border-border shadow-sm">
            <CardHeader>
              <CardTitle>Drivers Only</CardTitle>
              <CardDescription>
                Your account is set to Rider. Switch to Driver or Both to post a trip.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                You can change your role in the Profile tab.
              </p>
              <Button asChild>
                <a href="/profile">Go to Profile</a>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Post a Trip
          </h1>
          <p className="text-muted-foreground">
            Share your upcoming trip and offer seats to fellow York members
          </p>
        </div>

        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle>Trip Details</CardTitle>
            <CardDescription>
              Fill in the details of your trip, preview the route, then post it.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Start Area */}
              <div className="space-y-2">
                <Label htmlFor="startArea">Start Area *</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="startArea"
                    placeholder="e.g., Vaughan Metropolitan Centre"
                    value={startArea}
                    ref={startInputRef}
                    onChange={(e) => {
                      setStartArea(e.target.value);
                      setStart(null);
                      setStartLabel("");
                      clearRoutePreview();
                    }}
                    onFocus={() => setStartFocused(true)}
                    onBlur={() => setTimeout(() => setStartFocused(false), 150)}
                    onKeyDown={(e) => {
                      if (!startSuggestions.length) return;
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setStartActive((i) => Math.min(i + 1, startSuggestions.length - 1));
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setStartActive((i) => Math.max(i - 1, 0));
                      } else if (e.key === "Home") {
                        e.preventDefault();
                        setStartActive(0);
                      } else if (e.key === "End") {
                        e.preventDefault();
                        setStartActive(startSuggestions.length - 1);
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        const s = startSuggestions[startActive];
                        if (s) handleSelectSuggestion("start", s);
                      } else if (e.key === "Escape") {
                        setStartSuggestions([]);
                      }
                    }}
                    className={`pl-10 ${
                      errors.startArea ? "border-destructive" : ""
                    }`}
                  />
                </div>
                {mounted &&
                  startFocused &&
                  (startLoading || startSuggestions.length > 0 || !!startError) &&
                  startDropdownRect &&
                  createPortal(
                    <div
                      className="rounded-md border shadow-2xl ring-1 ring-black/10"
                      style={{
                        position: "fixed",
                        top: startDropdownRect.bottom + 4,
                        left: startDropdownRect.left,
                        width: startDropdownRect.width,
                        zIndex: 2147483647,
                        pointerEvents: "auto",
                        isolation: "isolate",
                        backgroundColor: "#ffffff",
                      }}
                    >
                      <div
                        className="absolute inset-0 bg-white"
                        style={{ pointerEvents: "none", backgroundColor: "#ffffff" }}
                      />
                      <div className="relative z-10">
                        {startLoading && (
                          <div className="px-3 py-2 text-xs text-zinc-500">Searching…</div>
                        )}
                        {!startLoading && startError && (
                          <div className="px-3 py-2 text-xs text-red-600">{startError}</div>
                        )}
                        {!startLoading && startSuggestions.length === 0 && (
                          <div className="px-3 py-2 text-xs text-zinc-500">No results</div>
                        )}
                        {!startLoading &&
                          startSuggestions.map((s, idx) => (
                            <button
                              key={`${s.place_id ?? s.formatted}-${idx}`}
                              type="button"
                              className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-zinc-100 ${
                                idx === startActive ? "bg-zinc-100" : ""
                              }`}
                              style={{
                                cursor: "pointer",
                                backgroundColor: idx === startActive ? "#f4f4f5" : "transparent",
                              }}
                              onMouseDown={(e) => e.preventDefault()}
                              onMouseEnter={() => setStartActive(idx)}
                              onClick={() => handleSelectSuggestion("start", s)}
                            >
                              <div className="font-medium text-zinc-900">
                                {s.name ?? s.address_line1 ?? s.formatted}
                              </div>
                              <div className="text-xs text-zinc-500">
                                {s.address_line2 ?? s.formatted}
                              </div>
                            </button>
                          ))}
                      </div>
                    </div>,
                    document.body
                  )}
                {errors.startArea && (
                  <p className="text-sm text-destructive">{errors.startArea}</p>
                )}
              </div>

              {/* Destination */}
              <div className="space-y-2">
                <Label htmlFor="destination">Destination *</Label>
                <div className="relative">
                  <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="destination"
                    placeholder="e.g., York University (Keele Campus)"
                    value={destination}
                    ref={endInputRef}
                    onChange={(e) => {
                      setDestination(e.target.value);
                      setEnd(null);
                      setEndLabel("");
                      clearRoutePreview();
                    }}
                    onFocus={() => setEndFocused(true)}
                    onBlur={() => setTimeout(() => setEndFocused(false), 150)}
                    onKeyDown={(e) => {
                      if (!endSuggestions.length) return;
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setEndActive((i) => Math.min(i + 1, endSuggestions.length - 1));
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setEndActive((i) => Math.max(i - 1, 0));
                      } else if (e.key === "Home") {
                        e.preventDefault();
                        setEndActive(0);
                      } else if (e.key === "End") {
                        e.preventDefault();
                        setEndActive(endSuggestions.length - 1);
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        const s = endSuggestions[endActive];
                        if (s) handleSelectSuggestion("end", s);
                      } else if (e.key === "Escape") {
                        setEndSuggestions([]);
                      }
                    }}
                    className={`pl-10 ${
                      errors.destination ? "border-destructive" : ""
                    }`}
                  />
                </div>
                {mounted &&
                  endFocused &&
                  (endLoading || endSuggestions.length > 0 || !!endError) &&
                  endDropdownRect &&
                  createPortal(
                    <div
                      className="rounded-md border shadow-2xl ring-1 ring-black/10"
                      style={{
                        position: "fixed",
                        top: endDropdownRect.bottom + 4,
                        left: endDropdownRect.left,
                        width: endDropdownRect.width,
                        zIndex: 2147483647,
                        pointerEvents: "auto",
                        isolation: "isolate",
                        backgroundColor: "#ffffff",
                      }}
                    >
                      <div
                        className="absolute inset-0 bg-white"
                        style={{ pointerEvents: "none", backgroundColor: "#ffffff" }}
                      />
                      <div className="relative z-10">
                        {endLoading && (
                          <div className="px-3 py-2 text-xs text-zinc-500">Searching…</div>
                        )}
                        {!endLoading && endError && (
                          <div className="px-3 py-2 text-xs text-red-600">{endError}</div>
                        )}
                        {!endLoading && endSuggestions.length === 0 && (
                          <div className="px-3 py-2 text-xs text-zinc-500">No results</div>
                        )}
                        {!endLoading &&
                          endSuggestions.map((s, idx) => (
                            <button
                              key={`${s.place_id ?? s.formatted}-${idx}`}
                              type="button"
                              className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-zinc-100 ${
                                idx === endActive ? "bg-zinc-100" : ""
                              }`}
                              style={{
                                cursor: "pointer",
                                backgroundColor: idx === endActive ? "#f4f4f5" : "transparent",
                              }}
                              onMouseDown={(e) => e.preventDefault()}
                              onMouseEnter={() => setEndActive(idx)}
                              onClick={() => handleSelectSuggestion("end", s)}
                            >
                              <div className="font-medium text-zinc-900">
                                {s.name ?? s.address_line1 ?? s.formatted}
                              </div>
                              <div className="text-xs text-zinc-500">
                                {s.address_line2 ?? s.formatted}
                              </div>
                            </button>
                          ))}
                      </div>
                    </div>,
                    document.body
                  )}
                {errors.destination && (
                  <p className="text-sm text-destructive">
                    {errors.destination}
                  </p>
                )}
              </div>

              {/* Date */}
              <div className="space-y-2">
                <Label htmlFor="date">Date *</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    id="date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={`pl-10 ${
                      errors.date ? "border-destructive" : ""
                    }`}
                  />
                </div>
                {errors.date && (
                  <p className="text-sm text-destructive">{errors.date}</p>
                )}
              </div>

              {/* Time Window */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="timeFrom">Departure From *</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="timeFrom"
                      type="time"
                      value={timeFrom}
                      onChange={(e) => setTimeFrom(e.target.value)}
                      className={`pl-10 ${
                        errors.timeFrom ? "border-destructive" : ""
                      }`}
                    />
                  </div>
                  {errors.timeFrom && (
                    <p className="text-sm text-destructive">{errors.timeFrom}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="timeTo">Departure To *</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="timeTo"
                      type="time"
                      value={timeTo}
                      onChange={(e) => setTimeTo(e.target.value)}
                      className={`pl-10 ${
                        errors.timeTo ? "border-destructive" : ""
                      }`}
                    />
                  </div>
                  {errors.timeTo && (
                    <p className="text-sm text-destructive">{errors.timeTo}</p>
                  )}
                </div>
              </div>

              {/* Seats */}
              <div className="space-y-2">
                <Label htmlFor="seats">Available Seats *</Label>
                <Select value={seats} onValueChange={setSeats}>
                  <SelectTrigger
                    className={errors.seats ? "border-destructive" : ""}
                  >
                    <Users className="h-4 w-4 text-muted-foreground mr-2" />
                    <SelectValue placeholder="Select number of seats" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 seat</SelectItem>
                    <SelectItem value="2">2 seats</SelectItem>
                    <SelectItem value="3">3 seats</SelectItem>
                    <SelectItem value="4">4 seats</SelectItem>
                  </SelectContent>
                </Select>
                {errors.seats && (
                  <p className="text-sm text-destructive">{errors.seats}</p>
                )}
              </div>

              {/* Cost Per Rider */}
              <div className="space-y-2">
                <Label htmlFor="cost">
                  Cost Contribution per Rider (optional)
                </Label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="cost"
                    type="number"
                    min="0"
                    step="0.50"
                    placeholder="0.00"
                    value={costPerRider}
                    onChange={(e) => setCostPerRider(e.target.value)}
                    className={`pl-10 ${
                      errors.costPerRider ? "border-destructive" : ""
                    }`}
                  />
                </div>
                {errors.costPerRider && (
                  <p className="text-sm text-destructive">
                    {errors.costPerRider}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Leave blank for free rides. Suggested: $3-10 depending on
                  distance.
                </p>
              </div>

              {/* Max pickup/dropoff gap */}
              <div className="space-y-2">
                <Label htmlFor="maxGapKm">Max pickup/dropoff gap (km) *</Label>
                <Input
                  id="maxGapKm"
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  value={maxGapKm}
                  onChange={(e) => setMaxGapKm(e.target.value)}
                  className={errors.maxGapKm ? "border-destructive" : ""}
                />
                {errors.maxGapKm && (
                  <p className="text-sm text-destructive">{errors.maxGapKm}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Riders outside this gap from your start/end won&apos;t be matched.
                </p>
              </div>

              {/* Preferences Panel */}
                        <div className="mt-6">
                          <RidePreferencesPanel
                            mode="driver"
                            preferences={driverPreferences}
                            onChange={setDriverPreferences}
                          />
                        </div>

              {/* Notes */}
              <div className="space-y-2">
                <Label htmlFor="notes">Additional Notes (optional)</Label>
                <div className="relative">
                  <FileText className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Textarea
                    id="notes"
                    placeholder="e.g., Taking Highway 407, prefer quiet rides, can pick up near subway station..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="pl-10 min-h-[100px]"
                  />
                </div>
              </div>

              {/* Preview Route */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <RouteIcon className="h-4 w-4" />
                    <span>Preview route (recommended before posting)</span>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={previewRoute}
                    disabled={isPreviewing || isSubmitting}
                  >
                    {isPreviewing ? "Previewing..." : "Preview Route"}
                  </Button>
                </div>

                {/* Map */}
                <div className="relative z-0 rounded-lg overflow-hidden border">
                  <OSMMap
                    center={center}
                    start={start ?? undefined}
                    end={end ?? undefined}
                    routeGeoJson={route}
                  />
                </div>

                {(distanceM || durationS) && (
                  <div className="text-sm text-muted-foreground">
                    {distanceM && (
                      <div>Distance: {(distanceM / 1000).toFixed(1)} km</div>
                    )}
                    {durationS && (
                      <div>ETA: {(durationS / 60).toFixed(0)} min</div>
                    )}
                  </div>
                )}

                {/* Helpful labels after preview */}
                {(startLabel || endLabel) && (
                  <div className="text-xs text-muted-foreground space-y-1">
                    {startLabel && <div>Start: {startLabel}</div>}
                    {endLabel && <div>Destination: {endLabel}</div>}
                  </div>
                )}
              </div>

              {/* API message */}
              {msg && (
                <p className="text-sm text-destructive" role="alert">
                  {msg}
                </p>
              )}

              {/* Submit */}
              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={isSubmitting || isPreviewing}
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Posting Trip...
                  </span>
                ) : (
                  "Post Trip"
                )}
              </Button>

              <p className="text-xs text-muted-foreground">
                Tip: If you changed Start/Destination, preview again so the saved
                coordinates match your latest inputs.
              </p>
            </form>
          </CardContent>

          <CardFooter>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted w-full">
              <AlertCircle className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-sm text-muted-foreground">
                This platform facilitates matching only. Drivers and riders
                arrange details directly. URideYork is not responsible for
                payments or ride arrangements.
              </p>
            </div>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
