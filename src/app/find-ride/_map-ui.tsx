"use client"

import { MapContainer, TileLayer, Polyline, Marker, Popup } from "react-leaflet"
import L from "leaflet"
import type { PathOptions } from "leaflet"

type LatLng = { lat: number; lng: number }
type LineString = { type: "LineString"; coordinates: [number, number][] } // [lng, lat]

function toLatLngs(line: LineString) {
  return line.coordinates.map(([lng, lat]) => [lat, lng] as [number, number])
}

const DRIVER_ROUTE_PALETTE: PathOptions[] = [
  { color: "#46C230", weight: 6, opacity: 0.95, dashArray: "10 8" },
  { color: "#048F10", weight: 6, opacity: 0.95, dashArray: "10 8" },
  { color: "#14b8a6", weight: 6, opacity: 0.95, dashArray: "10 8" },
  { color: "#6366f1", weight: 6, opacity: 0.95, dashArray: "10 8" },
]

const RIDER_ROUTE_STYLE: PathOptions = {
  color: "#2563eb",
  weight: 5,
  opacity: 0.8,
}

function hashKey(value: string) {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  }
  return hash
}

function getDriverRouteStyle(driverKey?: string | null): PathOptions {
  if (!driverKey) return DRIVER_ROUTE_PALETTE[0]
  return DRIVER_ROUTE_PALETTE[hashKey(driverKey) % DRIVER_ROUTE_PALETTE.length]
}

function waypointIcon(kind: "rider" | "driver", point: "start" | "end") {
  const config =
    kind === "rider"
      ? {
          bg: point === "start" ? "#2563eb" : "#ffffff",
          border: "#2563eb",
          text: point === "start" ? "#ffffff" : "#2563eb",
          radius: "999px",
          label: point === "start" ? "S" : "E",
        }
      : {
          bg: point === "start" ? "#CCEFC6" : "#EDFFEF",
          border: "#048F10",
          text: "#07630E",
          radius: "6px",
          label: point === "start" ? "S" : "E",
        }

  return L.divIcon({
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<span style="
      display:flex;
      align-items:center;
      justify-content:center;
      width:22px;
      height:22px;
      border-radius:${config.radius};
      border:2px solid ${config.border};
      background:${config.bg};
      color:${config.text};
      font-size:10px;
      font-weight:700;
      line-height:1;
      box-shadow:0 0 0 2px rgba(255,255,255,0.9);
    ">${config.label}</span>`,
  })
}

export default function MapUI(props: {
  riderStart: LatLng
  riderEnd: LatLng
  riderRoute: LineString
  selectedDriverRoute: LineString | null
  selectedDriverKey?: string | null
  selectedDriverStart?: LatLng | null
  selectedDriverEnd?: LatLng | null
}) {
  const center: [number, number] = [props.riderStart.lat, props.riderStart.lng]

  const riderLatLngs = toLatLngs(props.riderRoute)
  const driverLatLngs = props.selectedDriverRoute ? toLatLngs(props.selectedDriverRoute) : null
  const driverRouteStyle = getDriverRouteStyle(props.selectedDriverKey)
  const showLegend = riderLatLngs.length > 0 || !!driverLatLngs

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={center}
        zoom={12}
        style={{ height: "100%", width: "100%" }}
        className="relative z-0"
        scrollWheelZoom={true}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <Marker icon={waypointIcon("rider", "start")} position={[props.riderStart.lat, props.riderStart.lng]}>
          <Popup>Your start</Popup>
        </Marker>
        <Marker icon={waypointIcon("rider", "end")} position={[props.riderEnd.lat, props.riderEnd.lng]}>
          <Popup>Your destination</Popup>
        </Marker>

        {/* Rider route */}
        <Polyline positions={riderLatLngs} pathOptions={RIDER_ROUTE_STYLE} />

        {/* Selected driver route */}
        {driverLatLngs && <Polyline positions={driverLatLngs} pathOptions={driverRouteStyle} />}

        {props.selectedDriverStart && (
          <Marker
            icon={waypointIcon("driver", "start")}
            position={[props.selectedDriverStart.lat, props.selectedDriverStart.lng]}
          >
            <Popup>Driver start</Popup>
          </Marker>
        )}
        {props.selectedDriverEnd && (
          <Marker
            icon={waypointIcon("driver", "end")}
            position={[props.selectedDriverEnd.lat, props.selectedDriverEnd.lng]}
          >
            <Popup>Driver destination</Popup>
          </Marker>
        )}
      </MapContainer>

      {showLegend && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-[500] rounded-md border border-zinc-200 bg-white/95 px-2.5 py-2 text-[11px] text-zinc-700 shadow-sm backdrop-blur-[1px]">
          <div className="mb-1 flex items-center gap-2">
            <span className="h-0 w-8 border-t-2 border-blue-600" />
            <span className="inline-flex h-2.5 w-2.5 rounded-full border-2 border-blue-600 bg-white" />
            Rider route + waypoints
          </div>
          <div className="flex items-center gap-2">
            <span
              className="h-0 w-8 border-t-2 border-green-500"
              style={{ borderTopStyle: "dashed", borderTopWidth: 3 }}
            />
            <span className="inline-flex h-2.5 w-2.5 rounded-[2px] border-2 border-green-600 bg-green-100" />
            Selected driver route + waypoints
          </div>
        </div>
      )}
    </div>
  )
}
