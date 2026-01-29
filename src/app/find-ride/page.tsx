"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import { MapPin, Navigation, Calendar, Clock, Users, Search, Filter } from "lucide-react"

import { authedFetch } from "@/lib/authedFetch"
import { RideRequestModal } from "@/components/ride-request-modal"
import type { LineString } from "geojson"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type LatLng = { lat: number; lng: number }
type NominatimResult = { display_name: string; lat: string; lon: string }

const OSMMap = dynamic(
  () => import("@/components/osm-map").then((mod) => mod.OSMMap),
  {
    ssr: false,
    loading: () => <div className="h-[420px] w-full rounded-2xl bg-muted animate-pulse" />,
  }
)

type MatchTrip = {
  id: string
  created_at: string
  from_text?: string
  to_text?: string
  departure_time: string | null
  seats: number
  notes: string | null

  // map-friendly/legacy fields if your API returns them
  start_label?: string
  end_label?: string
  distance_m?: number
}

type MatchResult = {
  score: number
  reasons: string[]
  trip: MatchTrip
  // legacy numeric gaps if you still return them
  dStartM?: number
  dEndM?: number
}

function getMatchScoreColor(score: string) {
  switch (score) {
    case "High":
      return "bg-green-100 text-green-800 border-green-200"
    case "Medium":
      return "bg-yellow-100 text-yellow-800 border-yellow-200"
    case "Low":
      return "bg-orange-100 text-orange-800 border-orange-200"
    default:
      return "bg-muted text-muted-foreground"
  }
}

function getMatchScoreLabel(score: number) {
  if (score >= 0.75) return "High"
  if (score >= 0.5) return "Medium"
  return "Low"
}

function formatDepartureTime(departureTime: string | null) {
  if (!departureTime) return "Time TBD"
  const date = new Date(departureTime)
  if (Number.isNaN(date.getTime())) return "Time TBD"
  return date.toLocaleString()
}

export default function FindRidePage() {
  // UI fields
  const [pickup, setPickup] = useState("York University, Toronto")
  const [destination, setDestination] = useState("Union Station, Toronto")
  const [date, setDate] = useState("")
  const [timeWindow, setTimeWindow] = useState("")

  // Map state
  const [start, setStart] = useState<LatLng | null>(null)
  const [end, setEnd] = useState<LatLng | null>(null)
  const [route, setRoute] = useState<LineString | undefined>()
  const [riderDistanceM, setRiderDistanceM] = useState<number | null>(null)
  const [riderDurationS, setRiderDurationS] = useState<number | null>(null)

  // Results state
  const [searchResults, setSearchResults] = useState<MatchResult[]>([])
  const [hasSearched, setHasSearched] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Modal state
  const [selectedMatch, setSelectedMatch] = useState<MatchResult | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const geocodeEndpoint = process.env.NEXT_PUBLIC_GEOCODE_ENDPOINT || "/api/geocode"
  const routeEndpoint = process.env.NEXT_PUBLIC_ROUTE_ENDPOINT || "/api/route"

  async function geocode(q: string) {
    const r = await fetch(`${geocodeEndpoint}?q=${encodeURIComponent(q)}`)
    const data: NominatimResult[] = await r.json()
    if (!Array.isArray(data) || data.length === 0) return null
    return {
      lat: Number(data[0].lat),
      lng: Number(data[0].lon),
      label: data[0].display_name,
    }
  }

  async function previewRoute(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
    const rr = await fetch(
      `${routeEndpoint}?start=${a.lat},${a.lng}&end=${b.lat},${b.lng}`
    )
    const rdata = await rr.json()

    const line: LineString | undefined = rdata?.routes?.[0]?.geometry
    setRoute(line)

    const dist = rdata?.routes?.[0]?.distance
    const dur = rdata?.routes?.[0]?.duration
    setRiderDistanceM(typeof dist === "number" ? dist : null)
    setRiderDurationS(typeof dur === "number" ? dur : null)

    return { dist, dur, line }
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setHasSearched(true)
    setIsLoading(true)
    setErrorMessage(null)
    setSearchResults([])

    try {
      // 1) geocode + map route preview
      const a = await geocode(pickup)
      const b = await geocode(destination)
      if (!a || !b) {
        setErrorMessage("Couldn’t find one of the addresses. Try being more specific.")
        return
      }

      setStart({ lat: a.lat, lng: a.lng })
      setEnd({ lat: b.lat, lng: b.lng })

      const { dist, line } = await previewRoute(a, b)

      // 2) optional time filter payload (kept from your UI)
      const departureTime = date ? new Date(date).toISOString() : undefined

      // 3) find matches
      // Option A: keep your POST /api/match (authedFetch)
      const res = await authedFetch("/api/match", {
        method: "POST",
        body: JSON.stringify({
          from: pickup,
          to: destination,
          departureTime,
          timeWindow: timeWindow || undefined,
          limit: 10,
          // if your backend can use these, include them:
          start_lat: a.lat,
          start_lng: a.lng,
          end_lat: b.lat,
          end_lng: b.lng,
          distance_m: typeof dist === "number" ? Math.round(dist) : undefined,
          rider_route_geojson: line ?? null,
        }),
      })

      const data = await res.json()
      if (!res.ok || !data?.ok) {
        setErrorMessage(data?.error || "Failed to fetch matches.")
        return
      }

      setSearchResults(data.matches || [])

      // Option B (if you want to use your GET /api/matches w/ supabase token)
      // const { data: sess } = await supabase.auth.getSession()
      // const token = sess.session?.access_token
      // if (!token) { setErrorMessage("You must be signed in to find rides."); return }
      // const m = await fetch(
      //   `/api/matches?start_lat=${a.lat}&start_lng=${a.lng}&end_lat=${b.lat}&end_lng=${b.lng}${
      //     typeof dist === "number" ? `&distance_m=${Math.round(dist)}` : ""
      //   }`,
      //   { headers: { Authorization: `Bearer ${token}` } }
      // )
      // const out = await m.json()
      // if (!m.ok) { setErrorMessage(out?.error ?? "Match search failed"); return }
      // setSearchResults(out.matches ?? [])
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch matches."
      setErrorMessage(message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleRequestRide = (match: MatchResult) => {
    setSelectedMatch(match)
    setIsModalOpen(true)
  }

  const center = start ?? { lat: 43.7735, lng: -79.5019 }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Find a Ride</h1>
          <p className="text-muted-foreground">
            Search for available rides that match your route and schedule
          </p>
        </div>

        {/* Search Form */}
        <Card className="mb-6 border-border shadow-sm">
          <CardContent className="pt-6">
            <form onSubmit={handleSearch} className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="pickup">Pickup Location</Label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="pickup"
                      placeholder="Enter your pickup area"
                      value={pickup}
                      onChange={(e) => setPickup(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="destination">Destination</Label>
                  <div className="relative">
                    <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="destination"
                      placeholder="Enter destination"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="date">Date</Label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="timeWindow">Time Window</Label>
                  <Select value={timeWindow} onValueChange={setTimeWindow}>
                    <SelectTrigger>
                      <Clock className="h-4 w-4 text-muted-foreground mr-2" />
                      <SelectValue placeholder="Select time window" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="early-morning">Early Morning (6:00 - 8:00 AM)</SelectItem>
                      <SelectItem value="morning">Morning (8:00 - 10:00 AM)</SelectItem>
                      <SelectItem value="late-morning">Late Morning (10:00 AM - 12:00 PM)</SelectItem>
                      <SelectItem value="afternoon">Afternoon (12:00 - 4:00 PM)</SelectItem>
                      <SelectItem value="evening">Evening (4:00 - 7:00 PM)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button type="submit" className="w-full md:w-auto" size="lg" disabled={isLoading}>
                <Search className="h-4 w-4 mr-2" />
                {isLoading ? "Searching..." : "Search Rides"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Map */}
        <Card className="mb-6 border-border shadow-sm">
          <CardContent className="pt-6 space-y-3">
            <OSMMap center={center} start={start ?? undefined} end={end ?? undefined} routeGeoJson={route} />
            {(riderDistanceM || riderDurationS) && (
              <div className="text-sm text-zinc-600">
                {riderDistanceM && <div>Your trip: {(riderDistanceM / 1000).toFixed(1)} km</div>}
                {riderDurationS && <div>ETA: {(riderDurationS / 60).toFixed(0)} min</div>}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Results */}
        <div className="space-y-4">
          {hasSearched && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {searchResults.length} ride{searchResults.length !== 1 ? "s" : ""} found
              </p>
              <Button variant="outline" size="sm">
                <Filter className="h-4 w-4 mr-2" />
                Filters
              </Button>
            </div>
          )}

          {hasSearched && errorMessage && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-8">
                <h3 className="text-lg font-medium text-foreground mb-2">Search failed</h3>
                <p className="text-muted-foreground text-center text-sm max-w-sm">{errorMessage}</p>
              </CardContent>
            </Card>
          )}

          {hasSearched && !errorMessage && searchResults.length === 0 && (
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

          {searchResults.map((match) => {
            const scoreLabel = getMatchScoreLabel(match.score)
            const fromLabel = match.trip.from_text ?? match.trip.start_label ?? "Pickup"
            const toLabel = match.trip.to_text ?? match.trip.end_label ?? "Destination"

            return (
              <Card key={match.trip.id} className="border-border hover:border-primary/30 transition-colors">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="text-primary font-semibold">T</span>
                      </div>
                      <div>
                        <p className="font-medium text-foreground">Trip</p>
                        <p className="text-sm text-muted-foreground">
                          Match score: {(match.score * 100).toFixed(0)}%
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className={getMatchScoreColor(scoreLabel)}>
                      {scoreLabel} Match
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="pb-3">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-foreground">{fromLabel}</p>
                        <p className="text-xs text-muted-foreground">Pickup area</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Navigation className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-foreground">{toLabel}</p>
                        <p className="text-xs text-muted-foreground">Destination</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 pt-2">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Clock className="h-4 w-4" />
                        {formatDepartureTime(match.trip.departure_time)}
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Users className="h-4 w-4" />
                        {match.trip.seats} seat{match.trip.seats !== 1 ? "s" : ""} available
                      </div>
                    </div>

                    {match.reasons?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {match.reasons.map((reason) => (
                          <Badge key={reason} variant="secondary" className="text-xs">
                            {reason}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {typeof match.dStartM === "number" || typeof match.dEndM === "number" ? (
                      <div className="text-xs text-muted-foreground">
                        {typeof match.dStartM === "number" ? `Start gap: ${match.dStartM}m` : ""}
                        {typeof match.dStartM === "number" && typeof match.dEndM === "number" ? " | " : ""}
                        {typeof match.dEndM === "number" ? `End gap: ${match.dEndM}m` : ""}
                      </div>
                    ) : null}

                    {match.trip.distance_m ? (
                      <div className="text-xs text-muted-foreground">
                        Driver trip: {(match.trip.distance_m / 1000).toFixed(1)} km
                      </div>
                    ) : null}

                    {match.trip.notes && (
                      <p className="text-sm text-muted-foreground italic">&ldquo;{match.trip.notes}&rdquo;</p>
                    )}
                  </div>
                </CardContent>

                <CardFooter className="pt-0">
                  <div className="flex items-center justify-between w-full">
                    <p className="text-sm text-muted-foreground">
                      Trip posted {new Date(match.trip.created_at).toLocaleDateString()}
                    </p>
                    <Button onClick={() => handleRequestRide(match)}>Request Ride</Button>
                  </div>
                </CardFooter>
              </Card>
            )
          })}
        </div>
      </div>

      <RideRequestModal match={selectedMatch} isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  )
}
