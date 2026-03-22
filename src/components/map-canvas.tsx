"use client"

import "leaflet/dist/leaflet.css"
import "@/lib/leaflet-icons"

import { useEffect } from "react"
import { divIcon, latLngBounds } from "leaflet"
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet"
import type { DriverLocation, Location, Route, TrafficIncident } from "@/components/map-view"

const defaultCenter: [number, number] = [43.7735, -79.5019]

function markerSvg(kind: "pickup" | "destination" | "driver" | "traffic" | "construction", color: string, heading = 0) {
  if (kind === "pickup") {
    return `
      <svg width="42" height="42" viewBox="0 0 42 42" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M21 38C21 38 33 26.2 33 17.5C33 10.6 27.6 5 21 5C14.4 5 9 10.6 9 17.5C9 26.2 21 38 21 38Z" fill="${color}" stroke="white" stroke-width="2"/>
        <circle cx="21" cy="17" r="4.2" fill="white"/>
      </svg>
    `
  }

  if (kind === "destination") {
    return `
      <svg width="42" height="42" viewBox="0 0 42 42" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="21" cy="21" r="14" fill="${color}" stroke="white" stroke-width="2"/>
        <path d="M17 12V29" stroke="white" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M18 13C21.5 13 23 11 27 11V20C23 20 21.5 22 18 22V13Z" fill="white"/>
      </svg>
    `
  }

  if (kind === "driver") {
    return `
      <svg width="42" height="42" viewBox="0 0 42 42" fill="none" xmlns="http://www.w3.org/2000/svg" style="transform:rotate(${heading}deg)">
        <circle cx="21" cy="21" r="16" fill="${color}" stroke="white" stroke-width="2"/>
        <path d="M14 23V19.5C14 18.4 14.7 17.4 15.8 17.1L18.5 16.3C20.1 15.8 21.9 15.8 23.5 16.3L26.2 17.1C27.3 17.4 28 18.4 28 19.5V23" stroke="white" stroke-width="2" stroke-linecap="round"/>
        <circle cx="17" cy="24" r="2" fill="white"/>
        <circle cx="25" cy="24" r="2" fill="white"/>
      </svg>
    `
  }

  if (kind === "construction") {
    return `
      <svg width="38" height="38" viewBox="0 0 38 38" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="19" cy="19" r="14" fill="${color}" stroke="white" stroke-width="2"/>
        <path d="M11 23L19 13L27 23H11Z" fill="white"/>
        <path d="M19 15V20" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="19" cy="22.5" r="1.2" fill="${color}"/>
      </svg>
    `
  }

  return `
    <svg width="38" height="38" viewBox="0 0 38 38" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="19" cy="19" r="14" fill="${color}" stroke="white" stroke-width="2"/>
      <path d="M19 10L28 26H10L19 10Z" fill="white"/>
      <path d="M19 15V20" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
      <circle cx="19" cy="23.2" r="1.2" fill="${color}"/>
    </svg>
  `
}

function createMarkerIcon(kind: "pickup" | "destination" | "driver" | "traffic" | "construction", severity?: TrafficIncident["severity"], heading?: number) {
  const config = {
    pickup: { bg: "#b45309", pulse: false },
    destination: { bg: "#16a34a", pulse: false },
    driver: { bg: "#111827", pulse: true },
    traffic: { bg: severity === "severe" ? "#dc2626" : severity === "moderate" ? "#f59e0b" : "#2563eb", pulse: false },
    construction: { bg: "#92400e", pulse: false },
  }[kind]

  return divIcon({
    className: "custom-map-marker",
    html: `
      <div class="relative flex items-center justify-center">
        ${config.pulse ? '<span class="absolute h-10 w-10 rounded-full bg-primary/20 animate-ping"></span>' : ""}
        ${markerSvg(kind, config.bg, heading)}
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -18],
  })
}

function getRouteColor(route: Route) {
  if (route.trafficLevel === "heavy") return "#dc2626"
  if (route.trafficLevel === "moderate") return "#f59e0b"
  if (route.trafficLevel === "low") return "#2563eb"
  return route.color ?? "#2563eb"
}

function FitBounds({
  pickup,
  destination,
  driverLocation,
  routes,
}: {
  pickup?: Location | null
  destination?: Location | null
  driverLocation?: DriverLocation | null
  routes: Route[]
}) {
  const map = useMap()

  useEffect(() => {
    const points = [
      ...(pickup ? [[pickup.lat, pickup.lng] as [number, number]] : []),
      ...(destination ? [[destination.lat, destination.lng] as [number, number]] : []),
      ...(driverLocation ? [[driverLocation.lat, driverLocation.lng] as [number, number]] : []),
      ...routes.flatMap((route) => route.points.map((point) => [point.lat, point.lng] as [number, number])),
    ]

    if (points.length === 0) {
      map.setView(defaultCenter, 12)
      return
    }
    if (points.length === 1) {
      map.setView(points[0], 13)
      return
    }
    map.fitBounds(latLngBounds(points), { padding: [32, 32] })
  }, [map, pickup, destination, driverLocation, routes])

  return null
}

export function MapCanvas({
  pickup,
  destination,
  driverLocation,
  routes,
  selectedRouteId,
  onRouteSelect,
  visibleIncidents,
}: {
  pickup?: Location | null
  destination?: Location | null
  driverLocation?: DriverLocation | null
  routes: Route[]
  selectedRouteId?: string
  onRouteSelect?: (routeId: string) => void
  visibleIncidents: TrafficIncident[]
}) {
  const selectedRoute =
    routes.find((route) => route.id === selectedRouteId) ??
    routes.find((route) => route.isOptimal) ??
    routes[0] ??
    null

  return (
    <MapContainer
      center={defaultCenter}
      zoom={12}
      scrollWheelZoom
      className="z-0 h-full min-h-[18rem] w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url={process.env.NEXT_PUBLIC_OSM_TILE_URL || "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"}
      />
      <FitBounds pickup={pickup} destination={destination} driverLocation={driverLocation} routes={routes} />

      {routes.map((route) => (
        <Polyline
          key={route.id}
          positions={route.points.map((point) => [point.lat, point.lng] as [number, number])}
          pathOptions={{
            color: getRouteColor(route),
            weight: route.id === selectedRoute?.id ? 7 : route.isOptimal ? 6 : 5,
            opacity: route.id === selectedRoute?.id ? 0.95 : 0.65,
            dashArray: route.isOptimal ? undefined : "10 8",
          }}
          eventHandlers={{ click: () => onRouteSelect?.(route.id) }}
        />
      ))}

      {pickup && (
        <Marker position={[pickup.lat, pickup.lng]} icon={createMarkerIcon("pickup")}>
          <Popup>{pickup.label ?? "Pickup"}</Popup>
        </Marker>
      )}

      {destination && (
        <Marker position={[destination.lat, destination.lng]} icon={createMarkerIcon("destination")}>
          <Popup>{destination.label ?? "Destination"}</Popup>
        </Marker>
      )}

      {driverLocation && (
        <Marker position={[driverLocation.lat, driverLocation.lng]} icon={createMarkerIcon("driver", undefined, driverLocation.heading)}>
          <Popup>
            <div className="space-y-1">
              <div className="font-medium">{driverLocation.name}</div>
              {driverLocation.eta && <div className="text-xs text-muted-foreground">ETA {driverLocation.eta}</div>}
            </div>
          </Popup>
        </Marker>
      )}

      {visibleIncidents.map((incident) => {
        const type = incident.type === "construction" ? "construction" : "traffic"
        return (
          <Marker key={incident.id} position={[incident.lat, incident.lng]} icon={createMarkerIcon(type, incident.severity)}>
            <Popup>
              <div className="space-y-1">
                <div className="font-medium">{incident.description}</div>
                <div className="text-xs capitalize text-muted-foreground">{incident.type}</div>
              </div>
            </Popup>
          </Marker>
        )
      })}
    </MapContainer>
  )
}
