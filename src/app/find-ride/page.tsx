"use client"

import { createPortal } from "react-dom"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { PreferenceBreakdownDialog } from "@/components/preference-breakdown-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RidePreferencesPanel, defaultPreferences } from "@/components/ride-preferences"
import { RideRequestModal } from "@/components/ride-request-modal"
import { MapView, type Location, type Route } from "@/components/map-view"
import { authedFetch } from "@/lib/authedFetch"
import { mergeRidePreferences } from "@/lib/preferences-schema"
import { cn } from "@/lib/utils"
import { Clock, Crosshair, Filter, MapPin, Navigation, Search, Users } from "lucide-react"

type LatLng = { lat: number; lng: number }

type SavedRouteRow = {
  id: string
  label: string
  start_label?: string | null
  end_label?: string | null
  start_lat?: number | null
  start_lng?: number | null
  end_lat?: number | null
  end_lng?: number | null
  default_max_gap_m?: number | null
}
type LineString = { type: "LineString"; coordinates: [number, number][] }

type Match = {
  trip: {
    id: string
    start_label?: string
    end_label?: string
    start_lat?: number
    start_lng?: number
    end_lat?: number
    end_lng?: number
    route_geojson?: unknown
    driver_name?: string
    driver_rating?: number
    seats?: number
    seats_left?: number
    departure_time?: string | null
    notes?: string | null
    driver_preferences?: unknown
    preference_match_count?: number
    preference_total?: number
    preference_match_percent?: number
    preference_mismatches?: string[]
  }
  score: number
  overlap?: number
  dStartM?: number
  dEndM?: number
  summary?: string
  hard_requirements_met?: string[]
  relaxedSoftPrefsUsed?: string[]
}

type NominatimResult = { display_name: string; lat: string; lon: string }
type GeoapifyResult = {
  formatted: string
  lat: number
  lon: number
  place_id?: string
  name?: string
  address_line1?: string
  address_line2?: string
}

function isLineString(value: unknown): value is LineString {
  if (!value || typeof value !== "object") return false
  const candidate = value as { type?: unknown; coordinates?: unknown }
  return (
    candidate.type === "LineString" &&
    Array.isArray(candidate.coordinates) &&
    candidate.coordinates.every(
      (point) =>
        Array.isArray(point) &&
        point.length === 2 &&
        typeof point[0] === "number" &&
        typeof point[1] === "number"
    )
  )
}

function lineStringToPoints(line: LineString): Location[] {
  return line.coordinates.map(([lng, lat]) => ({ lat, lng }))
}

function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const radius = 6371000
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const lat1 = toRad(aLat)
  const lat2 = toRad(bLat)
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * radius * Math.asin(Math.sqrt(x))
}

function getMatchScoreColor(score: number) {
  if (score >= 75) return "border-green-300 bg-green-50 text-green-700"
  if (score >= 50) return "border-amber-300 bg-amber-50 text-amber-700"
  return "border-zinc-300 bg-zinc-50 text-zinc-600"
}

function formatMismatchKey(key: string) {
  switch (key) {
    case "scentFree":
      return "perfume/scent"
    case "smoking":
      return "smoking"
    case "pets":
      return "pets"
    case "music":
      return "music"
    case "wheelchairAccessible":
      return "wheelchair access"
    case "mobilityAidSpace":
      return "mobility aid space"
    case "languages":
      return "language"
    case "luggageSpace":
      return "luggage space"
    case "vehicleSize":
      return "vehicle size"
    case "noiseLevel":
      return "noise level"
    case "temperature":
      return "temperature"
    case "conversation":
      return "conversation"
    default:
      return key
  }
}

async function geocode(query: string, endpoint: string) {
  const response = await fetch(`${endpoint}?q=${encodeURIComponent(query)}`)
  if (!response.ok) throw new Error("Geocode failed")
  return (await response.json()) as NominatimResult[]
}

async function route(start: LatLng, end: LatLng, endpoint: string) {
  const response = await fetch(`${endpoint}?start=${start.lat},${start.lng}&end=${end.lat},${end.lng}`)
  if (!response.ok) throw new Error("Route failed")
  return response.json()
}

export default function FindRidePage() {
  const [mounted, setMounted] = useState(false)
  const [startText, setStartText] = useState("")
  const [endText, setEndText] = useState("")
  const [start, setStart] = useState<LatLng | null>(null)
  const [end, setEnd] = useState<LatLng | null>(null)
  const [riderRoute, setRiderRoute] = useState<LineString | null>(null)
  const [matches, setMatches] = useState<Match[]>([])
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null)
  const [showMap, setShowMap] = useState(true)
  const [maxKm, setMaxKm] = useState(10)
  const [visibleCount, setVisibleCount] = useState(3)
  const [hasSearched, setHasSearched] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null)
  const [showPreferences, setShowPreferences] = useState(false)
  const [preferenceMinPercent, setPreferenceMinPercent] = useState(0)
  const [riderPreferences, setRiderPreferences] = useState(defaultPreferences)
  const [densityHint, setDensityHint] = useState<string | null>(null)
  const [savedRoutesFull, setSavedRoutesFull] = useState<SavedRouteRow[]>([])
  const [selectedSavedRouteId, setSelectedSavedRouteId] = useState<string>("__none__")
  const [savingRoute, setSavingRoute] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [startSuggestions, setStartSuggestions] = useState<GeoapifyResult[]>([])
  const [endSuggestions, setEndSuggestions] = useState<GeoapifyResult[]>([])
  const [startActive, setStartActive] = useState(0)
  const [endActive, setEndActive] = useState(0)
  const [startFocused, setStartFocused] = useState(false)
  const [endFocused, setEndFocused] = useState(false)
  const [startLoading, setStartLoading] = useState(false)
  const [endLoading, setEndLoading] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [endError, setEndError] = useState<string | null>(null)
  const [locatingStart, setLocatingStart] = useState(false)
  const [startLocationError, setStartLocationError] = useState<string | null>(null)
  const startInputRef = useRef<HTMLInputElement | null>(null)
  const endInputRef = useRef<HTMLInputElement | null>(null)
  const startRequestRef = useRef(0)
  const endRequestRef = useRef(0)
  const [startDropdownRect, setStartDropdownRect] = useState<DOMRect | null>(null)
  const [endDropdownRect, setEndDropdownRect] = useState<DOMRect | null>(null)
  const preferencesPanelRef = useRef<HTMLDivElement | null>(null)
  const defaultBias = useMemo(() => ({ lat: 43.7735, lng: -79.5019 }), [])
  const [lastStartBias, setLastStartBias] = useState<LatLng | null>(null)
  const [lastEndBias, setLastEndBias] = useState<LatLng | null>(null)

  const geocodeEndpoint = process.env.NEXT_PUBLIC_GEOCODE_ENDPOINT || "/api/geocode"
  const routeEndpoint = process.env.NEXT_PUBLIC_ROUTE_ENDPOINT || "/api/route"

  const filteredMatches = useMemo(() => {
    const maxMeters = maxKm * 1000
    return matches.filter((match) => {
      if (typeof match.dStartM === "number" && typeof match.dEndM === "number") {
        return match.dStartM <= maxMeters && match.dEndM <= maxMeters
      }

      const hasTripCoords =
        typeof match.trip.start_lat === "number" &&
        typeof match.trip.start_lng === "number" &&
        typeof match.trip.end_lat === "number" &&
        typeof match.trip.end_lng === "number" &&
        !!start &&
        !!end

      if (!hasTripCoords) return true

      const dStart = haversineMeters(start!.lat, start!.lng, match.trip.start_lat!, match.trip.start_lng!)
      const dEnd = haversineMeters(end!.lat, end!.lng, match.trip.end_lat!, match.trip.end_lng!)
      return dStart <= maxMeters && dEnd <= maxMeters
    })
  }, [end, matches, maxKm, start])

  const visibleMatches = useMemo(
    () => filteredMatches.slice(0, visibleCount),
    [filteredMatches, visibleCount]
  )

  const pickupLocation = useMemo<Location | null>(
    () => (start ? { ...start, label: startText || "Pickup" } : null),
    [start, startText]
  )

  const destinationLocation = useMemo<Location | null>(
    () => (end ? { ...end, label: endText || "Destination" } : null),
    [end, endText]
  )

  const mapRoutes = useMemo<Route[]>(() => {
    const riderBase = riderRoute ? lineStringToPoints(riderRoute) : []
    const searchRoute =
      riderBase.length > 1
        ? [
            {
              id: "search-route",
              points: riderBase,
              color: "#2563eb",
              isOptimal: filteredMatches.length === 0,
              duration: "Fastest route",
              trafficLevel: "low" as const,
            },
          ]
        : []

    const matchedRoutes = filteredMatches.map((match, index) => {
      const geometry = isLineString(match.trip.route_geojson) ? lineStringToPoints(match.trip.route_geojson) : riderBase
      const points =
        geometry.length > 1
          ? geometry
          : [
              pickupLocation ?? {
                lat: match.trip.start_lat ?? 43.7735,
                lng: match.trip.start_lng ?? -79.5019,
                label: match.trip.start_label,
              },
              destinationLocation ?? {
                lat: match.trip.end_lat ?? 43.7615,
                lng: match.trip.end_lng ?? -79.4112,
                label: match.trip.end_label,
              },
            ]

      const detourKm =
        typeof match.dStartM === "number" && typeof match.dEndM === "number"
          ? `${((match.dStartM + match.dEndM) / 1000).toFixed(1)} km detour`
          : undefined

      return {
        id: match.trip.id,
        points,
        isOptimal: index === 0,
        color: index === 0 ? "#2563eb" : undefined,
        duration: match.trip.departure_time
          ? new Date(match.trip.departure_time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
          : "Time TBD",
        distance: detourKm,
        trafficLevel: (match.score >= 75 ? "low" : match.score >= 50 ? "moderate" : "heavy") as
          | "low"
          | "moderate"
          | "heavy",
      }
    })
    return [...searchRoute, ...matchedRoutes]
  }, [destinationLocation, filteredMatches, pickupLocation, riderRoute])

  const selectedRouteId = selectedTripId ?? filteredMatches[0]?.trip.id ?? mapRoutes[0]?.id ?? ""

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    try {
      const storedStart = window.localStorage.getItem("lastStartBias")
      const storedEnd = window.localStorage.getItem("lastEndBias")
      if (storedStart) setLastStartBias(JSON.parse(storedStart))
      if (storedEnd) setLastEndBias(JSON.parse(storedEnd))
    } catch {
      // ignore storage issues
    }
  }, [])

  useEffect(() => {
    if (!mounted) return
    let cancelled = false
    void (async () => {
      try {
        const res = await authedFetch("/api/profile")
        if (!res.ok || cancelled) return
        const data = (await res.json()) as { profile?: { rider_preferences?: unknown } }
        const prefs = data?.profile?.rider_preferences
        if (prefs !== undefined && !cancelled) {
          setRiderPreferences(mergeRidePreferences(prefs))
        }
      } catch {
        // ignore
      }
    })()
    return () => {
      cancelled = true
    }
  }, [mounted])

  useEffect(() => {
    if (!mounted) return
    let cancelled = false
    void (async () => {
      try {
        const res = await authedFetch("/api/saved-routes")
        if (!res.ok || cancelled) return
        const data = (await res.json()) as { routes?: SavedRouteRow[] }
        if (Array.isArray(data?.routes) && !cancelled) {
          setSavedRoutesFull(data.routes)
        }
      } catch {
        // ignore
      }
    })()
    return () => {
      cancelled = true
    }
  }, [mounted])

  function applySavedRoute(id: string) {
    const r = savedRoutesFull.find((x) => x.id === id)
    if (!r) return
    const s1 = r.start_label?.trim() ?? ""
    const s2 = r.end_label?.trim() ?? ""
    if (s1) setStartText(s1)
    if (s2) setEndText(s2)
    if (typeof r.start_lat === "number" && typeof r.start_lng === "number") {
      setStart({ lat: r.start_lat, lng: r.start_lng })
    } else {
      setStart(null)
    }
    if (typeof r.end_lat === "number" && typeof r.end_lng === "number") {
      setEnd({ lat: r.end_lat, lng: r.end_lng })
    } else {
      setEnd(null)
    }
    setRiderRoute(null)
    if (typeof r.default_max_gap_m === "number" && r.default_max_gap_m > 0) {
      setMaxKm(Math.max(2, Math.min(25, Math.round(r.default_max_gap_m / 1000))))
    }
  }

  useEffect(() => {
    if (!startFocused) return
    const query = startText.trim()
    if (query.length < 2) {
      setStartSuggestions([])
      setStartActive(0)
      return
    }

    const bias = start ?? lastStartBias ?? defaultBias
    const requestId = ++startRequestRef.current
    const timer = window.setTimeout(async () => {
      setStartLoading(true)
      setStartError(null)
      try {
        const response = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(query)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`
        )
        if (requestId !== startRequestRef.current) return
        if (!response.ok) {
          setStartError("Suggestions unavailable")
          return
        }
        const data = await response.json()
        setStartSuggestions(Array.isArray(data?.results) ? data.results : [])
        setStartActive(0)
      } catch {
        if (requestId !== startRequestRef.current) return
        setStartError("Suggestions unavailable")
      } finally {
        if (requestId === startRequestRef.current) setStartLoading(false)
      }
    }, 250)

    return () => window.clearTimeout(timer)
  }, [defaultBias, lastStartBias, start, startFocused, startText])

  useEffect(() => {
    if (!endFocused) return
    const query = endText.trim()
    if (query.length < 2) {
      setEndSuggestions([])
      setEndActive(0)
      return
    }

    const bias = end ?? lastEndBias ?? defaultBias
    const requestId = ++endRequestRef.current
    const timer = window.setTimeout(async () => {
      setEndLoading(true)
      setEndError(null)
      try {
        const response = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(query)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`
        )
        if (requestId !== endRequestRef.current) return
        if (!response.ok) {
          setEndError("Suggestions unavailable")
          return
        }
        const data = await response.json()
        setEndSuggestions(Array.isArray(data?.results) ? data.results : [])
        setEndActive(0)
      } catch {
        if (requestId !== endRequestRef.current) return
        setEndError("Suggestions unavailable")
      } finally {
        if (requestId === endRequestRef.current) setEndLoading(false)
      }
    }, 250)

    return () => window.clearTimeout(timer)
  }, [defaultBias, end, endFocused, endText, lastEndBias])

  useLayoutEffect(() => {
    if (!startFocused) return
    const update = () => setStartDropdownRect(startInputRef.current?.getBoundingClientRect() ?? null)
    update()
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [startError, startFocused, startLoading, startSuggestions.length])

  useLayoutEffect(() => {
    if (!endFocused) return
    const update = () => setEndDropdownRect(endInputRef.current?.getBoundingClientRect() ?? null)
    update()
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [endError, endFocused, endLoading, endSuggestions.length])

  const handleSelectSuggestion = (kind: "start" | "end", suggestion: GeoapifyResult) => {
    const coords = { lat: suggestion.lat, lng: suggestion.lon }
    if (kind === "start") {
      setStartText(suggestion.formatted)
      setStart(coords)
      setStartSuggestions([])
      setStartActive(0)
      setLastStartBias(coords)
      window.localStorage.setItem("lastStartBias", JSON.stringify(coords))
    } else {
      setEndText(suggestion.formatted)
      setEnd(coords)
      setEndSuggestions([])
      setEndActive(0)
      setLastEndBias(coords)
      window.localStorage.setItem("lastEndBias", JSON.stringify(coords))
    }
  }

  async function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setStartLocationError("Geolocation is not supported on this device.")
      return
    }

    setLocatingStart(true)
    setStartLocationError(null)

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        })
      })

      const coords = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      }

      setStart(coords)
      setStartText("Current location")
      setLastStartBias(coords)
      window.localStorage.setItem("lastStartBias", JSON.stringify(coords))
    } catch {
      setStartLocationError("Could not access your location. Please allow location permission.")
    } finally {
      setLocatingStart(false)
    }
  }

  async function handleSearch() {
    setLoading(true)
    setError(null)
    setMatches([])
    setSelectedTripId(null)
    setVisibleCount(3)
    setHasSearched(true)

    try {
      let startPoint = start
      let endPoint = end

      if (!startPoint) {
        const startResults = await geocode(startText, geocodeEndpoint)
        const first = startResults[0]
        if (!first) throw new Error("Could not find the start address")
        startPoint = { lat: Number(first.lat), lng: Number(first.lon) }
        setStart(startPoint)
      }

      if (!endPoint) {
        const endResults = await geocode(endText, geocodeEndpoint)
        const first = endResults[0]
        if (!first) throw new Error("Could not find the destination address")
        endPoint = { lat: Number(first.lat), lng: Number(first.lon) }
        setEnd(endPoint)
      }

      const routeResponse = await route(startPoint, endPoint, routeEndpoint)
      const firstRoute = routeResponse?.routes?.[0]
      if (!firstRoute?.geometry) throw new Error("Routing returned no geometry")
      setRiderRoute(firstRoute.geometry as LineString)

      const response = await authedFetch("/api/match", {
        method: "POST",
        body: JSON.stringify({
          from: startText,
          to: endText,
          start_lat: startPoint.lat,
          start_lng: startPoint.lng,
          end_lat: endPoint.lat,
          end_lng: endPoint.lng,
          rider_route_geojson: firstRoute.geometry,
          rider_preferences: riderPreferences,
          limit: 30,
        }),
      })

      const data = await response.json()
      if (!response.ok || !data?.ok) throw new Error(data?.error || "Match search failed")

      const hint = data?.density_hints?.note
      setDensityHint(typeof hint === "string" && hint.trim() ? hint : null)

      setPreferenceMinPercent(
        typeof data?.applied_preference_min_percent === "number"
          ? Math.max(0, Math.min(100, Math.round(data.applied_preference_min_percent)))
          : 0
      )

      const hydratedMatches: Match[] = (data.matches ?? []).map((match: Match) => ({
        ...match,
        trip: {
          ...match.trip,
          driver_name: match.trip.driver_name ?? "York Driver",
          driver_rating: match.trip.driver_rating ?? 4.3,
          seats: match.trip.seats ?? 3,
          seats_left:
            typeof match.trip.seats_left === "number"
              ? Math.max(0, match.trip.seats_left)
              : match.trip.seats ?? 3,
          preference_match_percent:
            typeof match.trip.preference_match_percent === "number"
              ? match.trip.preference_match_percent
              : 100,
          preference_mismatches: Array.isArray(match.trip.preference_mismatches)
            ? match.trip.preference_mismatches
            : [],
        },
      }))

      hydratedMatches.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score
        return (b.trip.preference_match_percent ?? 0) - (a.trip.preference_match_percent ?? 0)
      })

      setMatches(hydratedMatches)
      if (hydratedMatches[0]) setSelectedTripId(hydratedMatches[0].trip.id)
    } catch (value: unknown) {
      setError(value instanceof Error ? value.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveCurrentRoute() {
    if (!startText.trim() || !endText.trim() || !start || !end) {
      setError("Select both pickup and destination before saving a route.")
      return
    }

    try {
      setSavingRoute(true)
      setError(null)
      const response = await authedFetch("/api/saved-routes", {
        method: "POST",
        body: JSON.stringify({
          label: `${startText} → ${endText}`.slice(0, 120),
          start_label: startText,
          end_label: endText,
          start_lat: start.lat,
          start_lng: start.lng,
          end_lat: end.lat,
          end_lng: end.lng,
          default_max_gap_m: maxKm * 1000,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data?.ok) throw new Error(data?.error || "Could not save route")
      const refresh = await authedFetch("/api/saved-routes")
      const refreshed = (await refresh.json().catch(() => ({}))) as { routes?: SavedRouteRow[] }
      if (Array.isArray(refreshed.routes)) {
        setSavedRoutesFull(refreshed.routes)
      }
    } catch (value) {
      setError(value instanceof Error ? value.message : "Could not save route")
    } finally {
      setSavingRoute(false)
    }
  }

  const handleOpenFilters = () => {
    setShowPreferences(true)
    window.requestAnimationFrame(() => {
      preferencesPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }

  const handleRequestRide = (match: Match) => {
    setSelectedMatch(match)
    setIsModalOpen(true)
  }

  return (
    <div className="app-page-shell">
      <div className="app-page-inner">
      <section className="app-page-hero">
        <div className="app-page-hero-copy">
        <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs uppercase tracking-[0.2em]">
          Scheduled Matching
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight">Find a ride with route-aware matching.</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Search scheduled trips, compare route quality on the embedded map, and request the best option without extra header clutter.
        </p>
        </div>
      </section>

      <Card className="app-page-panel">
        <CardContent className="space-y-4 p-5">
          {savedRoutesFull.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <Label className="text-sm font-medium">Saved route</Label>
                <Select
                  value={selectedSavedRouteId}
                  onValueChange={(v) => {
                    setSelectedSavedRouteId(v)
                    if (v !== "__none__") applySavedRoute(v)
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[min(100%,320px)]">
                    <SelectValue placeholder="Load labels and coordinates" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {savedRoutesFull.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Pickup</label>
              <div className="relative">
                <input
                  ref={startInputRef}
                  className="app-input w-full border px-3 py-3 pr-28 text-sm"
                  placeholder="e.g., York University Keele Campus"
                  value={startText}
                  onChange={(event) => {
                    setStartText(event.target.value)
                    setStart(null)
                    setRiderRoute(null)
                  }}
                  onFocus={() => setStartFocused(true)}
                  onBlur={() => window.setTimeout(() => setStartFocused(false), 150)}
                  onKeyDown={(event) => {
                    if (!startSuggestions.length) return
                    if (event.key === "ArrowDown") {
                      event.preventDefault()
                      setStartActive((value) => Math.min(value + 1, startSuggestions.length - 1))
                    } else if (event.key === "ArrowUp") {
                      event.preventDefault()
                      setStartActive((value) => Math.max(value - 1, 0))
                    } else if (event.key === "Enter") {
                      event.preventDefault()
                      const suggestion = startSuggestions[startActive]
                      if (suggestion) handleSelectSuggestion("start", suggestion)
                    } else if (event.key === "Escape") {
                      setStartSuggestions([])
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleUseCurrentLocation}
                  disabled={locatingStart}
                  className="absolute right-1 top-1/2 h-8 -translate-y-1/2 rounded-full px-3 text-xs"
                >
                  <Crosshair className="mr-1 h-3 w-3" />
                  {locatingStart ? "Locating..." : "Use current"}
                </Button>
                {mounted &&
                  startFocused &&
                  (startLoading || startSuggestions.length > 0 || !!startError) &&
                  startDropdownRect &&
                  createPortal(
                    <div
                      className="rounded-xl border bg-white shadow-2xl"
                      style={{
                        position: "fixed",
                        top: startDropdownRect.bottom + 4,
                        left: startDropdownRect.left,
                        width: startDropdownRect.width,
                        zIndex: 2147483647,
                      }}
                    >
                      {startLoading && <div className="px-3 py-2 text-xs text-zinc-500">Searching...</div>}
                      {!startLoading && startError && <div className="px-3 py-2 text-xs text-red-600">{startError}</div>}
                      {!startLoading && !startError && startSuggestions.length === 0 && (
                        <div className="px-3 py-2 text-xs text-zinc-500">No results</div>
                      )}
                      {!startLoading &&
                        startSuggestions.map((suggestion, index) => (
                          <button
                            key={`${suggestion.place_id ?? suggestion.formatted}-${index}`}
                            type="button"
                            className={cn(
                              "block w-full px-3 py-2 text-left text-sm hover:bg-zinc-100",
                              index === startActive && "bg-zinc-100"
                            )}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setStartActive(index)}
                            onClick={() => handleSelectSuggestion("start", suggestion)}
                          >
                            <div className="font-medium text-zinc-900">{suggestion.name ?? suggestion.address_line1 ?? suggestion.formatted}</div>
                            <div className="text-xs text-zinc-500">{suggestion.address_line2 ?? suggestion.formatted}</div>
                          </button>
                        ))}
                    </div>,
                    document.body
                  )}
              </div>
              {startLocationError && <p className="text-xs text-red-600">{startLocationError}</p>}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Destination</label>
              <div className="relative">
                <input
                  ref={endInputRef}
                  className="app-input w-full border px-3 py-3 text-sm"
                  placeholder="e.g., Vaughan Metropolitan Centre"
                  value={endText}
                  onChange={(event) => {
                    setEndText(event.target.value)
                    setEnd(null)
                    setRiderRoute(null)
                  }}
                  onFocus={() => setEndFocused(true)}
                  onBlur={() => window.setTimeout(() => setEndFocused(false), 150)}
                  onKeyDown={(event) => {
                    if (!endSuggestions.length) return
                    if (event.key === "ArrowDown") {
                      event.preventDefault()
                      setEndActive((value) => Math.min(value + 1, endSuggestions.length - 1))
                    } else if (event.key === "ArrowUp") {
                      event.preventDefault()
                      setEndActive((value) => Math.max(value - 1, 0))
                    } else if (event.key === "Enter") {
                      event.preventDefault()
                      const suggestion = endSuggestions[endActive]
                      if (suggestion) handleSelectSuggestion("end", suggestion)
                    } else if (event.key === "Escape") {
                      setEndSuggestions([])
                    }
                  }}
                />
                {mounted &&
                  endFocused &&
                  (endLoading || endSuggestions.length > 0 || !!endError) &&
                  endDropdownRect &&
                  createPortal(
                    <div
                      className="rounded-xl border bg-white shadow-2xl"
                      style={{
                        position: "fixed",
                        top: endDropdownRect.bottom + 4,
                        left: endDropdownRect.left,
                        width: endDropdownRect.width,
                        zIndex: 2147483647,
                      }}
                    >
                      {endLoading && <div className="px-3 py-2 text-xs text-zinc-500">Searching...</div>}
                      {!endLoading && endError && <div className="px-3 py-2 text-xs text-red-600">{endError}</div>}
                      {!endLoading && !endError && endSuggestions.length === 0 && (
                        <div className="px-3 py-2 text-xs text-zinc-500">No results</div>
                      )}
                      {!endLoading &&
                        endSuggestions.map((suggestion, index) => (
                          <button
                            key={`${suggestion.place_id ?? suggestion.formatted}-${index}`}
                            type="button"
                            className={cn(
                              "block w-full px-3 py-2 text-left text-sm hover:bg-zinc-100",
                              index === endActive && "bg-zinc-100"
                            )}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setEndActive(index)}
                            onClick={() => handleSelectSuggestion("end", suggestion)}
                          >
                            <div className="font-medium text-zinc-900">{suggestion.name ?? suggestion.address_line1 ?? suggestion.formatted}</div>
                            <div className="text-xs text-zinc-500">{suggestion.address_line2 ?? suggestion.formatted}</div>
                          </button>
                        ))}
                    </div>,
                    document.body
                  )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="text-sm text-muted-foreground">Max pickup/dropoff gap</div>
              <div className="w-56">
                <input
                  type="range"
                  min={2}
                  max={25}
                  step={1}
                  value={maxKm}
                  onChange={(event) => setMaxKm(Number(event.target.value))}
                  className="w-full"
                />
                <div className="text-xs text-muted-foreground">{maxKm} km</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setShowPreferences((value) => !value)}>
                <Filter className="mr-2 h-4 w-4" />
                {showPreferences ? "Hide advanced overrides" : "Advanced overrides"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowMap((value) => !value)}>
                <MapPin className="mr-2 h-4 w-4" />
                {showMap ? "Hide map" : "Show map"}
              </Button>
              <Button type="button" variant="outline" onClick={handleSaveCurrentRoute} disabled={savingRoute || !start || !end}>
                {savingRoute ? "Saving..." : "Save route"}
              </Button>
              <Button onClick={handleSearch} disabled={loading || !startText || !endText}>
                {loading ? "Searching..." : "Search scheduled rides"}
              </Button>
            </div>
          </div>

          {error && <div className="text-sm text-red-600">{error}</div>}
          {densityHint && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-100">
              {densityHint}
            </div>
          )}
        </CardContent>
      </Card>

      {showPreferences && (
        <div ref={preferencesPanelRef}>
          <div className="mb-3 text-sm text-muted-foreground">
            Your profile defaults are already applied. Use these only when you want a one-off override.
          </div>
          <RidePreferencesPanel mode="rider" preferences={riderPreferences} onChange={setRiderPreferences} />
        </div>
      )}

      {showMap && (pickupLocation || destinationLocation || mapRoutes.length > 0) && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Route comparison</h2>
              <p className="text-sm text-muted-foreground">
                The highlighted route is the strongest current match based on score and preference fit.
              </p>
            </div>
            {hasSearched && (
              <Badge variant="secondary">
                Threshold {preferenceMinPercent}%
              </Badge>
            )}
          </div>
          <MapView
            pickup={pickupLocation}
            destination={destinationLocation}
            routes={mapRoutes}
            selectedRouteId={selectedRouteId}
            onRouteSelect={(routeId) => {
              setSelectedTripId(routeId)
              document.getElementById(`ride-${routeId}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
            }}
            className="h-[24rem] rounded-2xl"
          />
        </section>
      )}

      <section className="space-y-4">
        {hasSearched && (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">
                {filteredMatches.length} ride{filteredMatches.length === 1 ? "" : "s"} found
              </p>
              <p className="text-xs text-muted-foreground">
                Results are ranked by route overlap, detour distance, and preference alignment.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleOpenFilters}>
              <Filter className="mr-2 h-4 w-4" />
              Filters
            </Button>
          </div>
        )}

        {hasSearched && filteredMatches.length === 0 && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Search className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium">No rides found</h3>
              <p className="max-w-sm text-center text-sm text-muted-foreground">
                Try widening the gap threshold or reducing strict preferences to surface more scheduled trips.
              </p>
            </CardContent>
          </Card>
        )}

        {visibleMatches.map((match, index) => {
          const driverName = match.trip.driver_name ?? "Driver"
          const selected = selectedRouteId === match.trip.id
          const prefPercent = match.trip.preference_match_percent ?? 100
          const dStart =
            typeof match.dStartM === "number"
              ? match.dStartM
              : start && typeof match.trip.start_lat === "number" && typeof match.trip.start_lng === "number"
              ? haversineMeters(start.lat, start.lng, match.trip.start_lat, match.trip.start_lng)
              : null
          const dEnd =
            typeof match.dEndM === "number"
              ? match.dEndM
              : end && typeof match.trip.end_lat === "number" && typeof match.trip.end_lng === "number"
              ? haversineMeters(end.lat, end.lng, match.trip.end_lat, match.trip.end_lng)
              : null
          const mismatches = Array.isArray(match.trip.preference_mismatches) ? match.trip.preference_mismatches : []
          const mismatchPrimary = mismatches[0] ? formatMismatchKey(mismatches[0]) : null

          return (
            <Card
              key={match.trip.id}
              id={`ride-${match.trip.id}`}
              className={cn(
                "overflow-hidden border-border transition-all hover:border-primary/30",
                selected && "border-primary shadow-[0_0_0_1px_var(--color-primary)]"
              )}
            >
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-lg font-semibold text-primary">
                      {driverName.charAt(0)}
                    </div>
                    <div>
                      <div className="text-base font-semibold text-foreground">{driverName}</div>
                      <div className="text-xs text-muted-foreground">
                        {index === 0 ? "Best route right now" : "Alternate route"}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline" className={cn("rounded-full px-3 py-1", getMatchScoreColor(match.score))}>
                      {match.score} match
                    </Badge>
                    <PreferenceBreakdownDialog
                      matchPercent={prefPercent}
                      viewerPreferences={riderPreferences}
                      counterpartPreferences={match.trip.driver_preferences}
                      title={`${driverName} Preference Match Breakdown`}
                      description="This shows where your saved ride preferences align, partially align, or conflict with this driver's settings."
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pb-3">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-2xl border bg-muted/20 p-4">
                    <div className="flex items-start gap-3">
                      <MapPin className="mt-0.5 h-4 w-4 text-primary" />
                      <div>
                        <div className="text-sm font-medium">{match.trip.start_label ?? "Start"}</div>
                        <div className="text-xs text-muted-foreground">Pickup area</div>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border bg-muted/20 p-4">
                    <div className="flex items-start gap-3">
                      <Navigation className="mt-0.5 h-4 w-4 text-muted-foreground" />
                      <div>
                        <div className="text-sm font-medium">{match.trip.end_label ?? "Destination"}</div>
                        <div className="text-xs text-muted-foreground">Drop-off area</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 text-sm text-muted-foreground md:grid-cols-4">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    {match.trip.departure_time ? new Date(match.trip.departure_time).toLocaleString() : "Time TBD"}
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    {(match.trip.seats_left ?? match.trip.seats ?? 1)} seat{(match.trip.seats_left ?? match.trip.seats ?? 1) === 1 ? "" : "s"} left
                  </div>
                  <div>Pickup gap: {dStart ? (dStart / 1000).toFixed(1) : "-"} km</div>
                  <div>Dropoff gap: {dEnd ? (dEnd / 1000).toFixed(1) : "-"} km</div>
                </div>

                {match.summary && (
                  <div className="rounded-2xl border bg-muted/20 px-4 py-3 text-sm text-foreground">
                    {match.summary}
                  </div>
                )}

                {Array.isArray(match.hard_requirements_met) && match.hard_requirements_met.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {match.hard_requirements_met.map((item) => (
                      <Badge key={`${match.trip.id}-${item}`} variant="secondary">
                        {item}
                      </Badge>
                    ))}
                  </div>
                )}

                {mismatchPrimary && (
                  <div className="text-xs text-amber-700">
                    Primary mismatch: {mismatchPrimary}
                  </div>
                )}

                {match.relaxedSoftPrefsUsed && match.relaxedSoftPrefsUsed.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    Some non-essential comfort preferences were relaxed to keep more route-viable matches available.
                  </div>
                )}

                {match.trip.notes && (
                  <p className="text-sm italic text-muted-foreground">&ldquo;{match.trip.notes}&rdquo;</p>
                )}
              </CardContent>
              <CardFooter className="flex items-center justify-between gap-3 pt-0">
                <Button variant="outline" onClick={() => setSelectedTripId(match.trip.id)}>
                  Highlight route
                </Button>
                <Button
                  onClick={() => handleRequestRide(match)}
                  disabled={(match.trip.seats_left ?? match.trip.seats ?? 1) <= 0}
                >
                  {(match.trip.seats_left ?? match.trip.seats ?? 1) <= 0 ? "Full" : "Request ride"}
                </Button>
              </CardFooter>
            </Card>
          )
        })}

        {filteredMatches.length > visibleCount && (
          <Button variant="outline" onClick={() => setVisibleCount((value) => value + 3)}>
            Show more rides
          </Button>
        )}
      </section>

      <RideRequestModal
        match={selectedMatch}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmitted={handleSearch}
        riderPreferencesSnapshot={riderPreferences}
        riderStart={start}
        riderEnd={end}
      />
      </div>
    </div>
  )
}
