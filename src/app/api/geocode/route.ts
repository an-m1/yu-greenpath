import { NextResponse } from "next/server"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const q = searchParams.get("q")?.trim()

  if (!q) {
    return NextResponse.json({ error: "Missing q" }, { status: 400 })
  }

  // Nominatim usage policy expects a valid User-Agent / Referer identifying your app.
  const url = new URL("https://nominatim.openstreetmap.org/search")
  url.searchParams.set("format", "json")
  url.searchParams.set("q", q)
  url.searchParams.set("addressdetails", "1")
  url.searchParams.set("limit", "5")

  const r = await fetch(url.toString(), {
    headers: {
      "User-Agent": "URideYork/1.0 (contact: your-email@yorku.ca)",
      "Accept-Language": "en",
    },
    // Basic caching to reduce load; tweak as needed
    next: { revalidate: 60 },
  })

  if (!r.ok) {
    return NextResponse.json({ error: "Geocode failed" }, { status: 502 })
  }

  const data = await r.json()
  return NextResponse.json(data)
}
