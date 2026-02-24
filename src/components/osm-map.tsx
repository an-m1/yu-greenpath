"use client"

import "leaflet/dist/leaflet.css"
import "@/lib/leaflet-icons"

import { MapContainer, TileLayer, Marker, Polyline } from "react-leaflet"
import type { LineString } from "geojson"

type LatLng = { lat: number; lng: number }

export function OSMMap({
  center,
  start,
  end,
  routeGeoJson,
}: {
  center: LatLng
  start?: LatLng
  end?: LatLng
  routeGeoJson?: LineString
}) {
  const tileUrl =
    process.env.NEXT_PUBLIC_OSM_TILE_URL ||
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"

  // GeoJSON LineString coordinates are [lng, lat]
  const polyline =
    routeGeoJson?.coordinates?.map(([lng, lat]) => ({ lat, lng })) ?? []

  return (
    <MapContainer
      center={center}
      zoom={12}
      scrollWheelZoom
      className="relative z-0"
      style={{ height: 420, width: "100%", borderRadius: 16 }}
    >
      <TileLayer
        attribution='&copy; OpenStreetMap contributors'
        url={tileUrl}
      />

      {start && <Marker position={start} />}
      {end && <Marker position={end} />}

      {polyline.length > 0 && <Polyline positions={polyline} />}
    </MapContainer>
  )
}
