import { NextResponse } from "next/server"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)

  const start = searchParams.get("start") // "lat,lng"
  const end = searchParams.get("end")     // "lat,lng"

  if (!start || !end) {
    return NextResponse.json({ error: "Missing start/end" }, { status: 400 })
  }

  // OSRM expects lng,lat
  const [sLat, sLng] = start.split(",").map(Number)
  const [eLat, eLng] = end.split(",").map(Number)

  if (![sLat, sLng, eLat, eLng].every((n) => Number.isFinite(n))) {
    return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 })
  }

  const coords = `${sLng},${sLat};${eLng},${eLat}`

  // Public demo server: good for dev, NOT for production scale.
  const osrmUrl =
    `https://router.project-osrm.org/route/v1/driving/${coords}` +
    `?overview=full&geometries=geojson&steps=false`

  const r = await fetch(osrmUrl, { next: { revalidate: 60 } })

  if (!r.ok) {
    return NextResponse.json({ error: "Route failed" }, { status: 502 })
  }

  const data = await r.json()
  return NextResponse.json(data)
}
