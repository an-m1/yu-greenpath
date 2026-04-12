"use client"

import { useEffect, useMemo, useState } from "react"
import { PreferenceBreakdownDialog } from "@/components/preference-breakdown-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MapView, type DriverLocation, type Location, type Route } from "@/components/map-view"
import { mergeRidePreferences } from "@/lib/preferences-schema"
import { cn } from "@/lib/utils"
import { Clock, LocateFixed, Navigation, Route as RouteIcon, Search, Users, Zap } from "lucide-react"

type Mode = "rider" | "driver"
type LineString = { type: "LineString"; coordinates: [number, number][] }
type NominatimResult = { display_name: string; lat: string; lon: string }

type LiveUser = {
  id: string
  name: string
  role: Mode
  avatarUrl?: string
  distanceKm: number
  eta: string
  seats: number
  rating: number
  pickupLabel: string
  destinationLabel: string
  overlapPercent: number
  preferences: unknown
}

const fallbackPickup: Location = { lat: 43.7615, lng: -79.431, label: "Current location" }
const fallbackDestination: Location = { lat: 43.7735, lng: -79.5019, label: "York University" }

const liveRiderPreferences = mergeRidePreferences({
  quietRide: "prefer",
  conversation: "neutral",
  music: "avoid",
  noiseLevelPreference: 30,
  temperaturePreference: 52,
  conversationLevel: 40,
  scentFree: true,
  smokingOk: false,
  petsOk: false,
  wheelchairAccessible: false,
  mobilityAidSpace: false,
  languages: ["English"],
  luggageSpace: "small",
  vehicleSize: "sedan",
  sameProgram: "prefer",
  program: "Computer Science",
})

const liveDriverPreferences = mergeRidePreferences({
  quietRide: "neutral",
  conversation: "prefer",
  music: "neutral",
  noiseLevelPreference: 55,
  temperaturePreference: 48,
  conversationLevel: 65,
  scentFree: false,
  smokingOk: false,
  petsOk: true,
  wheelchairAccessible: false,
  mobilityAidSpace: false,
  languages: ["English", "Hindi"],
  luggageSpace: "medium",
  vehicleSize: "suv",
  sameProgram: "neutral",
  program: "Business",
})

const liveRiders: LiveUser[] = [
  {
    id: "r1",
    name: "Leila",
    role: "rider",
    distanceKm: 1.2,
    eta: "4 min",
    seats: 1,
    rating: 4.9,
    pickupLabel: "Pioneer Village Station",
    destinationLabel: "York Lanes",
    overlapPercent: 89,
    preferences: mergeRidePreferences({
      quietRide: "prefer",
      conversation: "neutral",
      music: "avoid",
      noiseLevelPreference: 34,
      temperaturePreference: 50,
      conversationLevel: 42,
      scentFree: true,
      smokingOk: false,
      petsOk: false,
      wheelchairAccessible: false,
      mobilityAidSpace: false,
      languages: ["English", "French"],
      luggageSpace: "small",
      vehicleSize: "sedan",
      sameProgram: "prefer",
      program: "Computer Science",
      gender: "female",
    }),
  },
  {
    id: "r2",
    name: "Arjun",
    role: "rider",
    distanceKm: 2.4,
    eta: "7 min",
    seats: 2,
    rating: 4.7,
    pickupLabel: "The Pond Rd",
    destinationLabel: "Seneca @ York",
    overlapPercent: 76,
    preferences: mergeRidePreferences({
      quietRide: "avoid",
      conversation: "prefer",
      music: "prefer",
      noiseLevelPreference: 65,
      temperaturePreference: 42,
      conversationLevel: 72,
      scentFree: false,
      smokingOk: false,
      petsOk: true,
      wheelchairAccessible: true,
      mobilityAidSpace: true,
      languages: ["English", "Punjabi"],
      luggageSpace: "medium",
      vehicleSize: "van",
      sameProgram: "neutral",
      program: "Engineering",
      gender: "male",
    }),
  },
]

const liveDrivers: LiveUser[] = [
  {
    id: "d1",
    name: "Mia",
    role: "driver",
    distanceKm: 1.6,
    eta: "5 min",
    seats: 2,
    rating: 4.8,
    pickupLabel: "Quad Bus Loop",
    destinationLabel: "VMC Station",
    overlapPercent: 92,
    preferences: mergeRidePreferences({
      quietRide: "prefer",
      conversation: "neutral",
      music: "avoid",
      noiseLevelPreference: 28,
      temperaturePreference: 50,
      conversationLevel: 38,
      scentFree: true,
      smokingOk: false,
      petsOk: false,
      wheelchairAccessible: false,
      mobilityAidSpace: false,
      languages: ["English"],
      luggageSpace: "medium",
      vehicleSize: "sedan",
      sameProgram: "prefer",
      program: "Computer Science",
      gender: "female",
    }),
  },
  {
    id: "d2",
    name: "Omar",
    role: "driver",
    distanceKm: 3.1,
    eta: "9 min",
    seats: 3,
    rating: 4.6,
    pickupLabel: "Bethune Residence",
    destinationLabel: "Finch West Station",
    overlapPercent: 81,
    preferences: mergeRidePreferences({
      quietRide: "neutral",
      conversation: "prefer",
      music: "prefer",
      noiseLevelPreference: 58,
      temperaturePreference: 44,
      conversationLevel: 68,
      scentFree: false,
      smokingOk: false,
      petsOk: true,
      wheelchairAccessible: false,
      mobilityAidSpace: false,
      languages: ["English", "Arabic"],
      luggageSpace: "large",
      vehicleSize: "suv",
      sameProgram: "neutral",
      program: "Business",
      gender: "male",
    }),
  },
]

function lineStringToPoints(line?: LineString): Location[] {
  return line?.coordinates?.map(([lng, lat]) => ({ lat, lng })) ?? []
}

async function geocode(query: string) {
  const response = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`)
  if (!response.ok) throw new Error("Could not resolve that location.")
  const data = (await response.json()) as NominatimResult[]
  const first = data[0]
  if (!first) throw new Error("Could not resolve that location.")
  return { lat: Number(first.lat), lng: Number(first.lon), label: first.display_name }
}

async function fetchRoute(start: Location, end: Location) {
  const response = await fetch(`/api/route?start=${start.lat},${start.lng}&end=${end.lat},${end.lng}`)
  if (!response.ok) throw new Error("Could not load a route.")
  const data = await response.json()
  const route = data?.routes?.[0]
  if (!route?.geometry) throw new Error("Could not load a route.")
  return {
    geometry: route.geometry as LineString,
    distance: typeof route.distance === "number" ? route.distance : null,
    duration: typeof route.duration === "number" ? route.duration : null,
  }
}

export default function LiveRidePage() {
  const [mode, setMode] = useState<Mode>("rider")
  const [pickup, setPickup] = useState("Current location")
  const [destination, setDestination] = useState("York University")
  const [showMap, setShowMap] = useState(true)
  const [isSearching, setIsSearching] = useState(false)
  const [matches, setMatches] = useState<LiveUser[]>([])
  const [pendingDriver, setPendingDriver] = useState<LiveUser | null>(null)
  const [requestSentTo, setRequestSentTo] = useState<LiveUser | null>(null)
  const [activeDriver, setActiveDriver] = useState<DriverLocation | null>(null)
  const [pickupLocation, setPickupLocation] = useState<Location | null>(fallbackPickup)
  const [destinationLocation, setDestinationLocation] = useState<Location | null>(fallbackDestination)
  const [routePath, setRoutePath] = useState<Route[]>([])
  const [searchError, setSearchError] = useState<string | null>(null)

  useEffect(() => {
    if (!requestSentTo || mode !== "rider") {
      setActiveDriver(null)
      return
    }

    setActiveDriver({
      id: requestSentTo.id,
      name: requestSentTo.name,
      lat: 43.7588,
      lng: -79.454,
      heading: 320,
      eta: requestSentTo.eta,
    })

    const interval = window.setInterval(() => {
      setActiveDriver((current) => {
        if (!current) return null
        return {
          ...current,
          lat: current.lat + 0.0013,
          lng: current.lng - 0.0031,
          heading: ((current.heading ?? 320) + 12) % 360,
        }
      })
    }, 2000)

    return () => window.clearInterval(interval)
  }, [mode, requestSentTo])

  const title = mode === "rider" ? "Find a driver now" : "Find riders now"
  const subtitle =
    mode === "rider"
      ? "Compare live drivers, preference overlap, and the fastest route before requesting pickup."
      : "See nearby riders in real time and decide whether the trip fits your route."

  const handleStartSearch = async () => {
    setIsSearching(true)
    setMatches([])
    setRequestSentTo(null)
    setSearchError(null)

    try {
      const resolvedPickup =
        pickup.trim().toLowerCase() === "current location"
          ? { ...fallbackPickup, label: pickup }
          : await geocode(pickup)
      const resolvedDestination =
        destination.trim().toLowerCase() === "york university"
          ? { ...fallbackDestination, label: destination }
          : await geocode(destination)

      setPickupLocation(resolvedPickup)
      setDestinationLocation(resolvedDestination)

      const route = await fetchRoute(resolvedPickup, resolvedDestination)
      const routePoints = lineStringToPoints(route.geometry)
      setRoutePath([
        {
          id: "main",
          points: routePoints,
          isOptimal: true,
          duration: route.duration ? `${Math.round(route.duration / 60)} min` : "Fastest route",
          distance: route.distance ? `${(route.distance / 1000).toFixed(1)} km` : undefined,
          trafficLevel:
            route.duration && route.distance && route.duration / 60 > route.distance / 1000 * 2.3
              ? "moderate"
              : "low",
        },
      ])

      setMatches(mode === "rider" ? liveDrivers : liveRiders)
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Could not load live results.")
      setPickupLocation(fallbackPickup)
      setDestinationLocation(fallbackDestination)
      setRoutePath([
        {
          id: "main",
          points: [fallbackPickup, fallbackDestination],
          isOptimal: true,
          duration: "Fastest route",
          trafficLevel: "low",
        },
      ])
    } finally {
      setIsSearching(false)
    }
  }

  const confirmDriver = () => {
    if (!pendingDriver) return
    setRequestSentTo(pendingDriver)
    setPendingDriver(null)
  }

  const cancelRequest = () => {
    setPendingDriver(null)
    setRequestSentTo(null)
    setActiveDriver(null)
  }

  const mapRoute = useMemo(() => routePath, [routePath])
  const currentUserPreferences = mode === "rider" ? liveRiderPreferences : liveDriverPreferences

  return (
    <div className="app-page-shell">
      <div className="app-page-inner">
      <section className="app-page-hero">
        <div className="app-page-hero-copy">
          <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs uppercase tracking-[0.2em]">
            Live Requests
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{subtitle}</p>
        </div>
      </section>

      <Card className="app-page-panel">
        <CardContent className="space-y-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full border bg-muted/40 p-1">
              {(["rider", "driver"] as Mode[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setMode(value)
                    setMatches([])
                    cancelRequest()
                  }}
                  className={cn(
                    "rounded-full px-4 py-2 text-sm font-medium transition",
                    mode === value ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
                  )}
                >
                  {value === "rider" ? "I need a ride" : "I can drive"}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={handleStartSearch} disabled={isSearching}>
                <Zap className="mr-2 h-4 w-4" />
                {mode === "rider" ? (isSearching ? "Searching..." : "Search drivers") : (isSearching ? "Searching..." : "Search riders")}
              </Button>
              {requestSentTo && (
                <Button variant="outline" onClick={cancelRequest}>
                  Clear request
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setShowMap((value) => !value)}>
                {showMap ? "Hide map" : "Show map"}
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pickup">Pickup / current location</Label>
              <div className="relative">
                <LocateFixed className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="pickup" value={pickup} onChange={(event) => setPickup(event.target.value)} className="app-input pl-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="destination">Destination</Label>
              <div className="relative">
                <Navigation className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="destination" value={destination} onChange={(event) => setDestination(event.target.value)} className="app-input pl-10" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary" className="rounded-full px-3 py-1">{matches.length} nearby</Badge>
            {requestSentTo && <Badge variant="secondary" className="rounded-full px-3 py-1">Tracking {requestSentTo.name}</Badge>}
            <Badge variant="secondary" className="rounded-full px-3 py-1">
              <RouteIcon className="mr-1 h-3 w-3" />
              Fastest route
            </Badge>
          </div>

          {searchError && <p className="text-sm text-destructive">{searchError}</p>}

          {showMap && (
            <MapView
              pickup={pickupLocation}
              destination={destinationLocation}
              driverLocation={activeDriver}
              routes={mapRoute}
              selectedRouteId="main"
              isLive={Boolean(requestSentTo)}
              mode={mode}
              className="h-[20rem] rounded-2xl"
            />
          )}
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">{mode === "rider" ? "Nearby drivers" : "Nearby riders"}</h2>
            <p className="text-sm text-muted-foreground">Preference overlap is surfaced alongside trip metadata.</p>
          </div>
        </div>

        {!isSearching && matches.length === 0 && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                <Search className="h-6 w-6 text-primary" />
              </div>
              <p className="font-medium">Search to load live matches</p>
              <p className="mt-1 text-sm text-muted-foreground">The live route will be plotted and drivers will appear below.</p>
            </CardContent>
          </Card>
        )}

        {matches.map((user) => {
          const isTracking = requestSentTo?.id === user.id
          return (
            <Card key={user.id} className="border-border shadow-sm">
              <CardContent className="p-5">
                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border bg-primary/10 text-sm font-semibold text-primary">
                          {user.avatarUrl ? (
                            <img
                              src={user.avatarUrl}
                              alt={user.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            user.name
                              .split(" ")
                              .filter(Boolean)
                              .map((part) => part[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()
                          )}
                        </div>
                        <div>
                          <CardTitle className="text-xl">{user.name}</CardTitle>
                          <p className="text-xs text-muted-foreground">{user.rating.toFixed(1)} rating</p>
                        </div>
                      </div>
                      {isTracking && <Badge className="rounded-full px-3 py-1">Tracking</Badge>}
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl bg-muted/30 p-3">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">Pickup</div>
                        <div className="mt-1 font-medium text-foreground">{user.pickupLabel}</div>
                      </div>
                      <div className="rounded-xl bg-muted/30 p-3">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">Destination</div>
                        <div className="mt-1 font-medium text-foreground">{user.destinationLabel}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="justify-center rounded-full px-3 py-1 text-center">
                        <Clock className="mr-1 h-3 w-3" />
                        {user.eta}
                      </Badge>
                      <Badge variant="secondary" className="justify-center rounded-full px-3 py-1 text-center">
                        <Users className="mr-1 h-3 w-3" />
                        {user.seats} seat{user.seats === 1 ? "" : "s"}
                      </Badge>
                      <Badge variant="secondary" className="justify-center rounded-full px-3 py-1 text-center">
                        {user.distanceKm.toFixed(1)} km away
                      </Badge>
                      <PreferenceBreakdownDialog
                        matchPercent={user.overlapPercent}
                        viewerPreferences={currentUserPreferences}
                        counterpartPreferences={user.preferences}
                        title={`${user.name} Preference Match Breakdown`}
                        description="This shows where your current live-search preferences align, partially align, or conflict."
                        triggerClassName="justify-center text-center border-input bg-background text-foreground"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
                    {isTracking ? (
                      <>
                        <Button variant="outline" disabled>
                          Tracking
                        </Button>
                        <Button variant="outline" onClick={cancelRequest}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button onClick={() => setPendingDriver(user)}>
                        Request pickup
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </section>

      <Dialog open={Boolean(pendingDriver)} onOpenChange={(open) => !open && setPendingDriver(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Are you sure this is the driver that you want?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {pendingDriver ? `${pendingDriver.name} is ${pendingDriver.distanceKm.toFixed(1)} km away with ${pendingDriver.overlapPercent}% preference overlap.` : ""}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDriver(null)}>
              Go back
            </Button>
            <Button onClick={confirmDriver}>
              Confirm driver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  )
}
