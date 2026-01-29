"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { authedFetch } from "@/lib/authedFetch"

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
  }
  score: number
  overlap?: number
  dStartM?: number
  dEndM?: number
}

type NominatimResult = { display_name: string; lat: string; lon: string }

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
  const [startText, setStartText] = useState("")
  const [endText, setEndText] = useState("")
  const [start, setStart] = useState<LatLng | null>(null)
  const [end, setEnd] = useState<LatLng | null>(null)

  const [riderRoute, setRiderRoute] = useState<LineString | null>(null)
  const [matches, setMatches] = useState<Match[]>([])
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null)

  const [maxKm, setMaxKm] = useState(10)
  const [visibleCount, setVisibleCount] = useState(3)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  async function handleSearch() {
    setLoading(true)
    setError(null)
    setMatches([])
    setSelectedTripId(null)
    setVisibleCount(3)

    try {
      const s = await geocode(startText, geocodeEndpoint)
      const e = await geocode(endText, geocodeEndpoint)

      const s0 = s?.[0]
      const e0 = e?.[0]
      if (!s0 || !e0) throw new Error("Could not find one of the addresses")

      const sLL = { lat: Number(s0.lat), lng: Number(s0.lon) }
      const eLL = { lat: Number(e0.lat), lng: Number(e0.lon) }
      setStart(sLL)
      setEnd(eLL)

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
          limit: 30,
        }),
      })

      const json = await res.json()
      if (!res.ok || !json?.ok) throw new Error(json?.error || "Match search failed")

      const withRating: Match[] = (json.matches ?? []).map((m: Match) => ({
        ...m,
        trip: {
          ...m.trip,
          driver_name: m.trip.driver_name ?? "York Driver",
          driver_rating: m.trip.driver_rating ?? 4.3,
          seats: m.trip.seats ?? 3,
        },
      }))

      withRating.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score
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
              <input
                className="w-full rounded-md border px-3 py-2 text-sm"
                placeholder="e.g., York University Keele Campus"
                value={startText}
                onChange={(e) => setStartText(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Destination</label>
              <input
                className="w-full rounded-md border px-3 py-2 text-sm"
                placeholder="e.g., Vaughan Metropolitan Centre"
                value={endText}
                onChange={(e) => setEndText(e.target.value)}
              />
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
        <Card>
          <CardContent className="p-4 space-y-4">
            <div className="h-[380px] w-full overflow-hidden rounded-xl border">
              <MapUI
                riderStart={start!}
                riderEnd={end!}
                riderRoute={riderRoute!}
                selectedDriverRoute={selectedDriverRoute}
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
                    No matches within {maxKm} km. Try increasing the slider.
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
                        <div>Overlap: {Math.round((m.overlap ?? 0) * 100)}%</div>
                      </div>
                    </button>
                  )
                })}
              </div>

              {filteredMatches.length > visibleCount && (
                <Button variant="outline" onClick={() => setVisibleCount((c) => c + 3)}>
                  Show more
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
