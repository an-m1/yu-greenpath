"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertTriangle, Car, Construction, Locate, MapPin, Navigation } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export interface Location {
  lat: number
  lng: number
  label?: string
}

export interface Route {
  id: string
  points: Location[]
  color?: string
  isOptimal?: boolean
  duration?: string
  distance?: string
  trafficLevel?: "low" | "moderate" | "heavy"
}

export interface DriverLocation {
  id: string
  name: string
  lat: number
  lng: number
  heading?: number
  eta?: string
}

export interface TrafficIncident {
  id: string
  type: "traffic" | "construction" | "accident" | "closure"
  lat: number
  lng: number
  description: string
  severity: "low" | "moderate" | "severe"
}

interface MapViewProps {
  pickup?: Location | null
  destination?: Location | null
  routes?: Route[]
  selectedRouteId?: string
  onRouteSelect?: (routeId: string) => void
  driverLocation?: DriverLocation | null
  showTraffic?: boolean
  showConstruction?: boolean
  incidents?: TrafficIncident[]
  className?: string
  isLive?: boolean
  mode?: "rider" | "driver"
}

function haversineMeters(a: Location, b: Location) {
  const radius = 6371000
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * radius * Math.asin(Math.sqrt(x))
}

const LeafletMapCanvas = dynamic(
  () => import("@/components/map-canvas").then((mod) => mod.MapCanvas),
  {
    ssr: false,
    loading: () => <div className="h-full min-h-[18rem] w-full animate-pulse bg-muted/40" />,
  }
)

const mockIncidents: TrafficIncident[] = [
  {
    id: "traffic-1",
    type: "traffic",
    lat: 43.7624,
    lng: -79.438,
    description: "Heavy congestion near Finch Ave W",
    severity: "moderate",
  },
  {
    id: "construction-1",
    type: "construction",
    lat: 43.7716,
    lng: -79.488,
    description: "Lane reduction near Keele St",
    severity: "low",
  },
  {
    id: "traffic-2",
    type: "traffic",
    lat: 43.7855,
    lng: -79.4741,
    description: "Slowdown approaching campus",
    severity: "severe",
  },
]

function SelectedRouteDetails({ route }: { route: Route }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {route.isOptimal && <Badge className="rounded-full bg-green-600 text-white">Optimal</Badge>}
      {route.duration && <Badge variant="secondary" className="rounded-full px-3 py-1">{route.duration}</Badge>}
      {route.distance && <Badge variant="secondary" className="rounded-full px-3 py-1">{route.distance}</Badge>}
      {route.trafficLevel && (
        <Badge
          variant="outline"
          className={cn(
            "rounded-full px-3 py-1",
            route.trafficLevel === "low" && "border-blue-200 text-blue-700",
            route.trafficLevel === "moderate" && "border-amber-200 text-amber-700",
            route.trafficLevel === "heavy" && "border-red-200 text-red-700"
          )}
        >
          {route.trafficLevel}
        </Badge>
      )}
    </div>
  )
}

export function MapView({
  pickup,
  destination,
  routes = [],
  selectedRouteId,
  onRouteSelect,
  driverLocation,
  showTraffic: initialShowTraffic = true,
  showConstruction: initialShowConstruction = true,
  incidents = mockIncidents,
  className,
  isLive = false,
}: MapViewProps) {
  const [showTraffic, setShowTraffic] = useState(initialShowTraffic)
  const [showConstruction, setShowConstruction] = useState(initialShowConstruction)
  const [isLocating, setIsLocating] = useState(false)
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    if (typeof navigator === "undefined") return
    const syncStatus = () => setIsOffline(navigator.onLine === false)
    syncStatus()
    window.addEventListener("online", syncStatus)
    window.addEventListener("offline", syncStatus)
    return () => {
      window.removeEventListener("online", syncStatus)
      window.removeEventListener("offline", syncStatus)
    }
  }, [])

  const selectedRoute =
    routes.find((route) => route.id === selectedRouteId) ??
    routes.find((route) => route.isOptimal) ??
    routes[0] ??
    null

  const visibleIncidents = useMemo(() => {
    const routePoints = selectedRoute?.points ?? []
    return incidents.filter((incident) => {
      if (incident.type === "traffic" && !showTraffic) return false
      if (incident.type === "construction" && !showConstruction) return false
      if (routePoints.length === 0) return true

      const incidentPoint = { lat: incident.lat, lng: incident.lng }
      const nearestDistance = routePoints.reduce((minDistance, point) => {
        return Math.min(minDistance, haversineMeters(point, incidentPoint))
      }, Number.POSITIVE_INFINITY)

      return nearestDistance <= 1200
    })
  }, [incidents, selectedRoute, showConstruction, showTraffic])

  const handleLocate = useCallback(() => {
    setIsLocating(true)
    window.setTimeout(() => setIsLocating(false), 900)
  }, [])

  return (
    <div className={cn("relative overflow-hidden rounded-3xl border border-border bg-muted/20", className)}>
      {isOffline ? (
        <div className="flex h-full min-h-[18rem] w-full items-center justify-center bg-muted/30">
          <div className="max-w-sm text-center">
            <div className="text-sm font-medium text-foreground">Map unavailable offline</div>
            <div className="mt-1 text-sm text-muted-foreground">
              Reconnect to load live tiles, traffic, and route overlays.
            </div>
          </div>
        </div>
      ) : (
        <LeafletMapCanvas
          pickup={pickup}
          destination={destination}
          driverLocation={driverLocation}
          routes={routes}
          selectedRouteId={selectedRoute?.id}
          onRouteSelect={onRouteSelect}
          visibleIncidents={visibleIncidents}
        />
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] bg-gradient-to-b from-background/95 via-background/60 to-transparent p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {isLive && (
              <Badge className="border-red-600 bg-red-500 text-white">
                <span className="mr-1 inline-flex h-2 w-2 rounded-full bg-white" />
                Live
              </Badge>
            )}
            {selectedRoute && <SelectedRouteDetails route={selectedRoute} />}
          </div>
          <div className="pointer-events-auto flex flex-wrap gap-2">
            <Button
              variant={showTraffic ? "default" : "outline"}
              size="sm"
              onClick={() => setShowTraffic((value) => !value)}
              className="h-8 rounded-full px-3"
            >
              <AlertTriangle className="mr-1 h-3.5 w-3.5" />
              Traffic
            </Button>
            <Button
              variant={showConstruction ? "default" : "outline"}
              size="sm"
              onClick={() => setShowConstruction((value) => !value)}
              className="h-8 rounded-full px-3"
            >
              <Construction className="mr-1 h-3.5 w-3.5" />
              Construction
            </Button>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[500] flex items-end justify-between gap-3">
        <div className="pointer-events-auto flex flex-wrap gap-2">
          {pickup && <Badge variant="secondary" className="rounded-full px-3 py-1"><MapPin className="mr-1 h-3 w-3" />{pickup.label ?? "Pickup"}</Badge>}
          {destination && <Badge variant="secondary" className="rounded-full px-3 py-1"><Navigation className="mr-1 h-3 w-3" />{destination.label ?? "Destination"}</Badge>}
          {driverLocation && <Badge variant="secondary" className="rounded-full px-3 py-1"><Car className="mr-1 h-3 w-3" />{driverLocation.name}</Badge>}
        </div>
        <Button
          variant="outline"
          size="icon"
          onClick={handleLocate}
          className="pointer-events-auto h-10 w-10 rounded-full bg-background/95"
        >
          <Locate className={cn("h-4 w-4", isLocating && "animate-pulse text-primary")} />
        </Button>
      </div>
    </div>
  )
}

export function MiniMapView(props: MapViewProps) {
  return <MapView {...props} className={cn("h-48", props.className)} />
}
