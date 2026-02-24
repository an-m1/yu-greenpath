"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import dynamic from "next/dynamic"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { authedFetch } from "@/lib/authedFetch"
import { defaultPreferences, RidePreferences, RidePreferencesPanel } from "@/components/ride-preferences"
import { RideRequestModal } from "@/components/ride-request-modal"
import { Clock, Crosshair, Filter, MapPin, Navigation, Search, Users } from "lucide-react"

const MapUI = dynamic(() => import("./_map-ui"), { ssr: false })

type LatLng = { lat: number; lng: number }
type LineString = { type: "LineString"; coordinates: [number, number][] } // [lng, lat]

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
    driver_preferences?: RidePreferences
    preference_match_count?: number
    preference_total?: number
    preference_match_percent?: number
    preference_mismatches?: string[]
  }
  score: number
  overlap?: number
  dStartM?: number
  dEndM?: number
}

type NominatimResult = { display_name: string; lat: string; lon: string }
type GeoapifyResult = {
  formatted: string
  lat: number
  lon: number
  place_id?: string
  name?: string
  result_type?: string
  address_line1?: string
  address_line2?: string
  city?: string
  state?: string
  country?: string
}

function isLineString(value: unknown): value is LineString {
  if (!value || typeof value !== "object") return false
  const v = value as { type?: unknown; coordinates?: unknown }
  if (v.type !== "LineString" || !Array.isArray(v.coordinates)) return false
  return v.coordinates.every(
    (c) =>
      Array.isArray(c) &&
      c.length === 2 &&
      typeof c[0] === "number" &&
      Number.isFinite(c[0]) &&
      typeof c[1] === "number" &&
      Number.isFinite(c[1])
  )
}

function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const lat1 = toRad(aLat)
  const lat2 = toRad(bLat)
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

function getMatchScoreColor(score: number) {
  if (score >= 75) return "border-green-300 text-green-700 bg-green-50"
  if (score >= 50) return "border-amber-300 text-amber-700 bg-amber-50"
  return "border-zinc-300 text-zinc-600 bg-zinc-50"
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
  const url = `${endpoint}?q=${encodeURIComponent(query)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error("Geocode failed")
  const data: NominatimResult[] = await res.json()
  return data
}

async function route(start: LatLng, end: LatLng, endpoint: string) {
  const url = `${endpoint}?start=${start.lat},${start.lng}&end=${end.lat},${end.lng}`
  const res = await fetch(url)
  if (!res.ok) throw new Error("Route failed")
  return res.json()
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

  const [maxKm, setMaxKm] = useState(10)
  const [visibleCount, setVisibleCount] = useState(3)
  const [hasSearched, setHasSearched] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null)
  const [showPreferences, setShowPreferences] = useState(false)
  const [preferenceMinPercent, setPreferenceMinPercent] = useState(0)
  const [riderPreferences, setRiderPreferences] = useState(defaultPreferences)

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
  const [startDropdownRect, setStartDropdownRect] = useState<DOMRect | null>(null)
  const [endDropdownRect, setEndDropdownRect] = useState<DOMRect | null>(null)
  const preferencesPanelRef = useRef<HTMLDivElement | null>(null)

  const defaultBias = useMemo(() => ({ lat: 43.7735, lng: -79.5019 }), [])
  const [lastStartBias, setLastStartBias] = useState<LatLng | null>(null)
  const [lastEndBias, setLastEndBias] = useState<LatLng | null>(null)

  const geocodeEndpoint = process.env.NEXT_PUBLIC_GEOCODE_ENDPOINT || "/api/geocode"
  const routeEndpoint = process.env.NEXT_PUBLIC_ROUTE_ENDPOINT || "/api/route"

  const selectedDriverRoute = useMemo(() => {
    if (!selectedTripId) return null
    const selected = matches.find((m) => m.trip.id === selectedTripId)
    const g = selected?.trip?.route_geojson
    return isLineString(g) ? g : null
  }, [matches, selectedTripId])

  const selectedDriverStart = useMemo(() => {
    if (!selectedTripId) return null
    const t = matches.find((m) => m.trip.id === selectedTripId)?.trip
    if (!t || typeof t.start_lat !== "number" || typeof t.start_lng !== "number") return null
    return { lat: t.start_lat, lng: t.start_lng }
  }, [matches, selectedTripId])

  const selectedDriverEnd = useMemo(() => {
    if (!selectedTripId) return null
    const t = matches.find((m) => m.trip.id === selectedTripId)?.trip
    if (!t || typeof t.end_lat !== "number" || typeof t.end_lng !== "number") return null
    return { lat: t.end_lat, lng: t.end_lng }
  }, [matches, selectedTripId])

  const filteredMatches = useMemo(() => {
    const maxM = maxKm * 1000
    return matches.filter((m) => {
      if (typeof m.dStartM === "number" && typeof m.dEndM === "number") {
        const dStart = m.dStartM
        const dEnd = m.dEndM
        return dStart <= maxM && dEnd <= maxM
      }

      const hasTripCoords =
        typeof m.trip.start_lat === "number" &&
        typeof m.trip.start_lng === "number" &&
        typeof m.trip.end_lat === "number" &&
        typeof m.trip.end_lng === "number" &&
        !!start &&
        !!end

      if (!hasTripCoords) return true

      const dStart = haversineMeters(
        start!.lat,
        start!.lng,
        m.trip.start_lat!,
        m.trip.start_lng!
      )
      const dEnd = haversineMeters(
        end!.lat,
        end!.lng,
        m.trip.end_lat!,
        m.trip.end_lng!
      )

      return dStart <= maxM && dEnd <= maxM
    })
  }, [matches, maxKm, start, end])

  const visibleMatches = useMemo(
    () => filteredMatches.slice(0, visibleCount),
    [filteredMatches, visibleCount]
  )

  useEffect(() => {
    setVisibleCount(3)
    setSelectedTripId(null)
  }, [maxKm])

  useEffect(() => {
    if (!hasSearched) return
    if (loading) return
    if (!startText.trim() || !endText.trim()) return

    const timer = setTimeout(() => {
      handleSearch()
    }, 300)

    return () => clearTimeout(timer)
  }, [maxKm])

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const s = window.localStorage.getItem("lastStartBias")
      const e = window.localStorage.getItem("lastEndBias")
      if (s) setLastStartBias(JSON.parse(s))
      if (e) setLastEndBias(JSON.parse(e))
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (!startFocused) return
    const q = startText.trim()
    if (q.length < 2) {
      setStartSuggestions([])
      setStartActive(0)
      return
    }

    const controller = new AbortController()
    const bias = start ?? lastStartBias ?? defaultBias
    const timer = setTimeout(async () => {
      setStartLoading(true)
      setStartError(null)
      try {
        const res = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(q)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`,
          { signal: controller.signal }
        )
        if (!res.ok) {
          setStartError("Suggestions unavailable")
          return
        }
        const data = await res.json()
        const results = Array.isArray(data?.results) ? (data.results as GeoapifyResult[]) : []
        setStartSuggestions(results)
        setStartActive(0)
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return
        setStartError("Suggestions unavailable")
      } finally {
        setStartLoading(false)
      }
    }, 250)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [startText, startFocused, start, defaultBias])

  useEffect(() => {
    if (!endFocused) return
    const q = endText.trim()
    if (q.length < 2) {
      setEndSuggestions([])
      setEndActive(0)
      return
    }

    const controller = new AbortController()
    const bias = end ?? lastEndBias ?? defaultBias
    const timer = setTimeout(async () => {
      setEndLoading(true)
      setEndError(null)
      try {
        const res = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(q)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`,
          { signal: controller.signal }
        )
        if (!res.ok) {
          setEndError("Suggestions unavailable")
          return
        }
        const data = await res.json()
        const results = Array.isArray(data?.results) ? (data.results as GeoapifyResult[]) : []
        setEndSuggestions(results)
        setEndActive(0)
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return
        setEndError("Suggestions unavailable")
      } finally {
        setEndLoading(false)
      }
    }, 250)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [endText, endFocused, end, defaultBias])

  useLayoutEffect(() => {
    if (!startFocused) return
    const update = () => {
      const rect = startInputRef.current?.getBoundingClientRect() ?? null
      setStartDropdownRect(rect)
    }
    update()
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [startFocused, startSuggestions.length, startLoading, startError])

  useLayoutEffect(() => {
    if (!endFocused) return
    const update = () => {
      const rect = endInputRef.current?.getBoundingClientRect() ?? null
      setEndDropdownRect(rect)
    }
    update()
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [endFocused, endSuggestions.length, endLoading, endError])

  const handleSelectSuggestion = (kind: "start" | "end", s: GeoapifyResult) => {
    const coords = { lat: s.lat, lng: s.lon }
    if (kind === "start") {
      setStartText(s.formatted)
      setStart(coords)
      setStartSuggestions([])
      setStartActive(0)
      setLastStartBias(coords)
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lastStartBias", JSON.stringify(coords))
      }
    } else {
      setEndText(s.formatted)
      setEnd(coords)
      setEndSuggestions([])
      setEndActive(0)
      setLastEndBias(coords)
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lastEndBias", JSON.stringify(coords))
      }
    }
  }

  async function handleUseCurrentLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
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
      setStartSuggestions([])
      setStartActive(0)
      setLastStartBias(coords)
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lastStartBias", JSON.stringify(coords))
      }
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
      let sLL = start
      let eLL = end

      if (!sLL) {
        const s = await geocode(startText, geocodeEndpoint)
        const s0 = s?.[0]
        if (!s0) throw new Error("Could not find the start address")
        sLL = { lat: Number(s0.lat), lng: Number(s0.lon) }
        setStart(sLL)
      }

      if (!eLL) {
        const e = await geocode(endText, geocodeEndpoint)
        const e0 = e?.[0]
        if (!e0) throw new Error("Could not find the destination address")
        eLL = { lat: Number(e0.lat), lng: Number(e0.lon) }
        setEnd(eLL)
      }

      const r = await route(sLL, eLL, routeEndpoint)
      const r0 = r?.routes?.[0]
      if (!r0?.geometry) throw new Error("Routing returned no geometry")
      setRiderRoute(r0.geometry as LineString)

      const res = await authedFetch("/api/match", {
        method: "POST",
        body: JSON.stringify({
          from: startText,
          to: endText,
          start_lat: sLL.lat,
          start_lng: sLL.lng,
          end_lat: eLL.lat,
          end_lng: eLL.lng,
          rider_route_geojson: r0.geometry,
          rider_preferences: riderPreferences,
          limit: 30,
        }),
      })

      const json = await res.json()
      if (!res.ok || !json?.ok) throw new Error(json?.error || "Match search failed")
      setPreferenceMinPercent(
        typeof json?.applied_preference_min_percent === "number"
          ? Math.max(0, Math.min(100, Math.round(json.applied_preference_min_percent)))
          : 0
      )

      const withRating: Match[] = (json.matches ?? []).map((m: Match) => ({
        ...m,
        trip: {
          ...m.trip,
          driver_name: m.trip.driver_name ?? "York Driver",
          driver_rating: m.trip.driver_rating ?? 4.3,
          seats: m.trip.seats ?? 3,
          seats_left:
            typeof m.trip.seats_left === "number"
              ? Math.max(0, m.trip.seats_left)
              : m.trip.seats ?? 3,
          preference_match_count: m.trip.preference_match_count ?? 0,
          preference_total: m.trip.preference_total ?? 0,
          preference_match_percent:
            typeof m.trip.preference_match_percent === "number"
              ? m.trip.preference_match_percent
              : 100,
          preference_mismatches: Array.isArray(m.trip.preference_mismatches)
            ? m.trip.preference_mismatches
            : [],
        },
      }))

      withRating.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score
        const bPref = b.trip.preference_match_percent ?? 0
        const aPref = a.trip.preference_match_percent ?? 0
        if (bPref !== aPref) return bPref - aPref
        return (b.trip.driver_rating ?? 0) - (a.trip.driver_rating ?? 0)
      })

      setMatches(withRating)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  const showResults = Boolean(start && end && riderRoute && (filteredMatches.length > 0 || !loading))

  const handleRequestRide = (match: Match) => {
    setSelectedMatch(match)
    setIsModalOpen(true)
  }

  const handleOpenFilters = () => {
    setShowPreferences(true)
    window.requestAnimationFrame(() => {
      preferencesPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Find a Ride</h1>
        <p className="text-sm text-zinc-600">
          Enter your start and destination to see matching drivers.
        </p>
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Start</label>
              <div className="relative">
                <input
                  ref={startInputRef}
                  className="w-full rounded-md border px-3 py-2 pr-28 text-sm"
                  placeholder="e.g., York University Keele Campus"
                  value={startText}
                  onChange={(e) => {
                    setStartText(e.target.value)
                    setStart(null)
                  }}
                  onFocus={() => setStartFocused(true)}
                  onBlur={() => setTimeout(() => setStartFocused(false), 150)}
                  onKeyDown={(e) => {
                    if (!startSuggestions.length) return
                    if (e.key === "ArrowDown") {
                      e.preventDefault()
                      setStartActive((i) => Math.min(i + 1, startSuggestions.length - 1))
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault()
                      setStartActive((i) => Math.max(i - 1, 0))
                    } else if (e.key === "Home") {
                      e.preventDefault()
                      setStartActive(0)
                    } else if (e.key === "End") {
                      e.preventDefault()
                      setStartActive(startSuggestions.length - 1)
                    } else if (e.key === "Enter") {
                      e.preventDefault()
                      const s = startSuggestions[startActive]
                      if (s) handleSelectSuggestion("start", s)
                    } else if (e.key === "Escape") {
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
                  className="absolute right-1 top-1/2 h-7 -translate-y-1/2 px-2 text-xs"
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
              </div>
              {startLocationError && <p className="text-xs text-red-600">{startLocationError}</p>}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Destination</label>
              <div className="relative">
                <input
                  ref={endInputRef}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                  placeholder="e.g., Vaughan Metropolitan Centre"
                  value={endText}
                  onChange={(e) => {
                    setEndText(e.target.value)
                    setEnd(null)
                  }}
                  onFocus={() => setEndFocused(true)}
                  onBlur={() => setTimeout(() => setEndFocused(false), 150)}
                  onKeyDown={(e) => {
                    if (!endSuggestions.length) return
                    if (e.key === "ArrowDown") {
                      e.preventDefault()
                      setEndActive((i) => Math.min(i + 1, endSuggestions.length - 1))
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault()
                      setEndActive((i) => Math.max(i - 1, 0))
                    } else if (e.key === "Home") {
                      e.preventDefault()
                      setEndActive(0)
                    } else if (e.key === "End") {
                      e.preventDefault()
                      setEndActive(endSuggestions.length - 1)
                    } else if (e.key === "Enter") {
                      e.preventDefault()
                      const s = endSuggestions[endActive]
                      if (s) handleSelectSuggestion("end", s)
                    } else if (e.key === "Escape") {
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
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button onClick={handleSearch} disabled={loading || !startText || !endText}>
              {loading ? "Searching..." : "Search"}
            </Button>

            <div className="flex items-center gap-3">
              <div className="text-sm text-zinc-700 whitespace-nowrap">Max pickup/dropoff gap</div>
              <div className="w-56">
                <input
                  type="range"
                  min={2}
                  max={25}
                  step={1}
                  value={maxKm}
                  onChange={(e) => setMaxKm(Number(e.target.value))}
                  className="w-full"
                />
                <div className="text-xs text-zinc-600">{maxKm} km</div>
              </div>
            </div>
          </div>

          {error && <div className="text-sm text-red-600">{error}</div>}
        </CardContent>
      </Card>

      {showResults && (
        <>
          <Card>
          <CardContent className="p-4 space-y-4">
            <div className="relative z-0 h-[380px] w-full overflow-hidden rounded-xl border">
              <MapUI
                riderStart={start!}
                riderEnd={end!}
                riderRoute={riderRoute!}
                selectedDriverRoute={selectedDriverRoute}
                selectedDriverKey={selectedTripId}
                selectedDriverStart={selectedDriverStart}
                selectedDriverEnd={selectedDriverEnd}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Top matches</h2>
                <div className="text-xs text-zinc-600">
                  Showing {Math.min(visibleMatches.length, filteredMatches.length)} of {filteredMatches.length}
                </div>
              </div>

              <div className="space-y-2">
                {visibleMatches.length === 0 && (
                  <div className="text-sm text-zinc-600">
                    No matches found with your required settings. Try widening your time window or removing required constraints.
                  </div>
                )}

                {visibleMatches.map((m) => {
                  const selected = selectedTripId === m.trip.id
                  const rating = m.trip.driver_rating ?? 0
                  const dStart =
                    typeof m.dStartM === "number"
                      ? m.dStartM
                      : start && typeof m.trip.start_lat === "number" && typeof m.trip.start_lng === "number"
                      ? haversineMeters(start.lat, start.lng, m.trip.start_lat, m.trip.start_lng)
                      : null
                  const dEnd =
                    typeof m.dEndM === "number"
                      ? m.dEndM
                      : end && typeof m.trip.end_lat === "number" && typeof m.trip.end_lng === "number"
                      ? haversineMeters(end.lat, end.lng, m.trip.end_lat, m.trip.end_lng)
                      : null
                  const prefPercent = m.trip.preference_match_percent ?? 100

                  return (
                    <button
                      key={m.trip.id}
                      onClick={() => setSelectedTripId(m.trip.id)}
                      className={`w-full text-left rounded-lg border p-3 transition ${
                        selected ? "border-black/40 bg-black/[0.03]" : "hover:bg-black/[0.02]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-medium">{m.trip.driver_name}</div>
                          <div className="text-xs text-zinc-600">
                            {m.trip.start_label ?? "Start"} → {m.trip.end_label ?? "Destination"}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold">{rating.toFixed(1)}★</div>
                          <div className="text-xs text-zinc-600">Score {m.score}</div>
                        </div>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-zinc-700">
                        <div>Pickup gap: {dStart ? (dStart / 1000).toFixed(1) : "-"} km</div>
                        <div>Dropoff gap: {dEnd ? (dEnd / 1000).toFixed(1) : "-"} km</div>
                        <div>Prefs: {prefPercent}%</div>
                      </div>
                    </button>
                  )
                })}
              </div>

              {filteredMatches.length > visibleCount && (
                <>
                  <Button variant="outline" onClick={() => setVisibleCount((c) => c + 3)}>
                    Show more
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setShowPreferences(!showPreferences)}
                    className="w-full sm:w-auto bg-transparent"
                  >
                    <Filter className="h-4 w-4 mr-2" />
                    {showPreferences ? "Hide Preferences" : "Ride Preferences"}
                  </Button>
                </>
              )}
            </div>
          </CardContent>
          </Card>

        {/* Preferences Panel */}
        {showPreferences && (
          <div ref={preferencesPanelRef} className="mb-8 animate-in slide-in-from-top-2 fade-in duration-300">
            <RidePreferencesPanel
              mode="rider"
              preferences={riderPreferences}
              onChange={setRiderPreferences}
            />
          </div>
        )}

        {/* Results */}
        <div className="space-y-4">
          {hasSearched && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  {filteredMatches.length} ride{filteredMatches.length !== 1 ? "s" : ""} found
                </p>
                <Button variant="outline" size="sm" onClick={handleOpenFilters}>
                  <Filter className="h-4 w-4 mr-2" />
                  {showPreferences ? "Filters Open" : "Filters"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Preference minimum threshold: {preferenceMinPercent}%
              </p>
            </>
          )}

          {hasSearched && filteredMatches.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12">
                <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Search className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium text-foreground mb-2">No rides found</h3>
                <p className="text-muted-foreground text-center text-sm max-w-sm">
                  Try adjusting your search criteria or check back later for new rides
                </p>
              </CardContent>
            </Card>
          )}

          {filteredMatches.map((match) => {
            const driverName = match.trip.driver_name ?? "Driver"
            const detourKm =
              typeof match.dStartM === "number" && typeof match.dEndM === "number"
                ? ((match.dStartM + match.dEndM) / 1000).toFixed(1)
                : "—"
            const prefPercent = match.trip.preference_match_percent ?? 100
            const mismatches = Array.isArray(match.trip.preference_mismatches)
              ? match.trip.preference_mismatches
              : []
            const mismatchPrimary = mismatches[0] ? formatMismatchKey(mismatches[0]) : null

            return (
              <Card key={match.trip.id} className="border-border hover:border-primary/30 transition-colors">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="text-primary font-semibold">{driverName.charAt(0)}</span>
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{driverName}</p>
                        <p className="text-sm text-muted-foreground">Driver</p>
                      </div>
                    </div>
                    <Badge variant="outline" className={getMatchScoreColor(match.score)}>
                      {match.score} Match
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="pb-3">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {match.trip.start_label ?? "Start"}
                        </p>
                        <p className="text-xs text-muted-foreground">Pickup area</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <Navigation className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {match.trip.end_label ?? "Destination"}
                        </p>
                        <p className="text-xs text-muted-foreground">Destination</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-4 pt-2">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Clock className="h-4 w-4" />
                        {match.trip.departure_time
                          ? new Date(match.trip.departure_time).toLocaleString()
                          : "Time TBD"}
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Users className="h-4 w-4" />
                        {(match.trip.seats_left ?? match.trip.seats ?? 1)} seat
                        {(match.trip.seats_left ?? match.trip.seats ?? 1) !== 1 ? "s" : ""} left
                      </div>
                      <div className="text-sm text-muted-foreground">~{detourKm} km detour</div>
                      <div className="text-sm text-muted-foreground">Prefs: {prefPercent}%</div>
                      {mismatchPrimary && (
                        <div
                          className="text-xs text-amber-700"
                          title={
                            mismatches.length > 1
                              ? `Other mismatches: ${mismatches.slice(1).map(formatMismatchKey).join(", ")}`
                              : undefined
                          }
                        >
                          Mismatch: {mismatchPrimary}
                        </div>
                      )}
                    </div>
                    {match.trip.notes && (
                      <p className="text-sm text-muted-foreground italic">&ldquo;{match.trip.notes}&rdquo;</p>
                    )}
                  </div>
                </CardContent>
                <CardFooter className="pt-0">
                  <div className="flex items-center justify-between w-full">
                    <p className="text-sm font-medium text-foreground">
                      Cost: <span className="text-muted-foreground font-normal">TBD</span>
                    </p>
                    <Button
                      onClick={() => handleRequestRide(match)}
                      disabled={(match.trip.seats_left ?? match.trip.seats ?? 1) <= 0}
                    >
                      {(match.trip.seats_left ?? match.trip.seats ?? 1) <= 0 ? "Full" : "Request Ride"}
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            )
          })}
        </div>
        </>
      )}

      {/* Ride Request Modal */}
      <RideRequestModal
        match={selectedMatch}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmitted={handleSearch}
      />
   </div>
  )
}
