"use client"

import { MapContainer, TileLayer, Polyline, Marker, Popup } from "react-leaflet"
import L from "leaflet"

type LatLng = { lat: number; lng: number }
type LineString = { type: "LineString"; coordinates: [number, number][] } // [lng, lat]

function toLatLngs(line: LineString) {
  return line.coordinates.map(([lng, lat]) => [lat, lng] as [number, number])
}

// Simple marker icon fix for Next.js bundling
const DefaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconAnchor: [12, 41],
})
L.Marker.prototype.options.icon = DefaultIcon

export default function MapUI(props: {
  riderStart: LatLng
  riderEnd: LatLng
  riderRoute: LineString
  selectedDriverRoute: LineString | null
  selectedDriverStart?: LatLng | null
  selectedDriverEnd?: LatLng | null
}) {
  const center: [number, number] = [props.riderStart.lat, props.riderStart.lng]

  const riderLatLngs = toLatLngs(props.riderRoute)
  const driverLatLngs = props.selectedDriverRoute ? toLatLngs(props.selectedDriverRoute) : null

  return (
    <MapContainer center={center} zoom={12} style={{ height: "100%", width: "100%" }} scrollWheelZoom={true}>
      <TileLayer
        attribution='&copy; OpenStreetMap contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <Marker position={[props.riderStart.lat, props.riderStart.lng]}>
        <Popup>Your start</Popup>
      </Marker>
      <Marker position={[props.riderEnd.lat, props.riderEnd.lng]}>
        <Popup>Your destination</Popup>
      </Marker>

      {/* Rider route (base) */}
      <Polyline positions={riderLatLngs} pathOptions={{ weight: 5, opacity: 0.85 }} />

      {/* Selected driver route (highlight) */}
      {driverLatLngs && <Polyline positions={driverLatLngs} pathOptions={{ weight: 7, opacity: 0.95 }} />}

      {props.selectedDriverStart && (
        <Marker position={[props.selectedDriverStart.lat, props.selectedDriverStart.lng]}>
          <Popup>Driver start</Popup>
        </Marker>
      )}
      {props.selectedDriverEnd && (
        <Marker position={[props.selectedDriverEnd.lat, props.selectedDriverEnd.lng]}>
          <Popup>Driver destination</Popup>
        </Marker>
      )}
    </MapContainer>
  )
}
