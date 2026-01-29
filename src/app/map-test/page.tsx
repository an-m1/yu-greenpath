"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import type { LineString } from "geojson"

const OSMMap = dynamic(
  () => import("@/components/osm-map").then((mod) => mod.OSMMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[420px] w-full rounded-2xl bg-muted animate-pulse" />
    ),
  }
)

type NominatimResult = {
  display_name: string
  lat: string
  lon: string
}

export default function MapTestPage() {
  const [queryA, setQueryA] = useState("York University, Toronto")
  const [queryB, setQueryB] = useState("Union Station, Toronto")
  const [start, setStart] = useState<{ lat: number; lng: number } | undefined>()
  const [end, setEnd] = useState<{ lat: number; lng: number } | undefined>()
  const [route, setRoute] = useState<LineString | undefined>()

  const geocodeEndpoint =
    process.env.NEXT_PUBLIC_GEOCODE_ENDPOINT || "/api/geocode"
  const routeEndpoint =
    process.env.NEXT_PUBLIC_ROUTE_ENDPOINT || "/api/route"

  async function geocode(q: string) {
    const r = await fetch(
      `${geocodeEndpoint}?q=${encodeURIComponent(q)}`
    )
    const data: NominatimResult[] = await r.json()
    if (!Array.isArray(data) || data.length === 0) return null
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) }
  }

  async function buildRoute() {
    const a = await geocode(queryA)
    const b = await geocode(queryB)
    if (!a || !b) return

    setStart(a)
    setEnd(b)

    const r = await fetch(
      `${routeEndpoint}?start=${a.lat},${a.lng}&end=${b.lat},${b.lng}`
    )
    const data = await r.json()
    const line: LineString | undefined = data?.routes?.[0]?.geometry
    setRoute(line)
  }

  return (
    <div className="container mx-auto p-6 space-y-4">
      <h1 className="text-2xl font-semibold">OSM + Nominatim + OSRM Test</h1>

      <div className="flex flex-col md:flex-row gap-3">
        <input className="border rounded p-2 flex-1" value={queryA} onChange={(e) => setQueryA(e.target.value)} />
        <input className="border rounded p-2 flex-1" value={queryB} onChange={(e) => setQueryB(e.target.value)} />
        <button className="border rounded px-4 py-2" onClick={buildRoute}>
          Build Route
        </button>
      </div>

      <OSMMap
        center={start ?? { lat: 43.7735, lng: -79.5019 }}
        start={start}
        end={end}
        routeGeoJson={route}
      />
    </div>
  )
}
