import { NextResponse } from "next/server"

type CacheEntry = { data: unknown; expiresAt: number }

const CACHE_TTL_MS = 60_000
const RATE_WINDOW_MS = 60_000
const RATE_LIMIT = 60

const cache = new Map<string, CacheEntry>()
const rate = new Map<string, { count: number; resetAt: number }>()

function cleanupMaps() {
  const now = Date.now()
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key)
  }
  for (const [key, entry] of rate) {
    if (entry.resetAt <= now) rate.delete(key)
  }
}

export async function GET(req: Request) {
  cleanupMaps()

  const url = new URL(req.url)
  const text = (url.searchParams.get("text") ?? "").trim()
  if (text.length < 2) return NextResponse.json({ results: [] })

  const apiKey = process.env.GEOAPIFY_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "Missing GEOAPIFY_KEY" }, { status: 500 })
  }

  const limitParam = Number(url.searchParams.get("limit"))
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 5), 10) : 8

  const biasLat = Number(url.searchParams.get("biasLat"))
  const biasLng = Number(url.searchParams.get("biasLng"))

  const defaultCountry = process.env.GEOAPIFY_DEFAULT_COUNTRY?.trim()
  const countryParam = url.searchParams.get("country")?.trim()
  const country = countryParam || defaultCountry

  const geoUrl = new URL("https://api.geoapify.com/v1/geocode/autocomplete")
  geoUrl.searchParams.set("text", text)
  geoUrl.searchParams.set("format", "json")
  geoUrl.searchParams.set("lang", "en")
  geoUrl.searchParams.set("limit", String(limit))
  geoUrl.searchParams.set("apiKey", apiKey)

  if (country) {
    geoUrl.searchParams.set("filter", `countrycode:${country.toLowerCase()}`)
  }

  if (Number.isFinite(biasLat) && Number.isFinite(biasLng)) {
    geoUrl.searchParams.set("bias", `proximity:${biasLng},${biasLat}`)
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  const now = Date.now()
  const rateEntry = rate.get(ip)
  if (rateEntry && rateEntry.resetAt > now) {
    if (rateEntry.count >= RATE_LIMIT) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 })
    }
    rateEntry.count += 1
  } else {
    rate.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS })
  }

  const cacheKey = geoUrl.toString()
  const cached = cache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return NextResponse.json(cached.data, {
      headers: {
        "cache-control": "public, max-age=60",
      },
    })
  }

  const resp = await fetch(geoUrl.toString(), { cache: "no-store" })
  if (!resp.ok) {
    return NextResponse.json({ error: "Geoapify request failed" }, { status: 502 })
  }

  const data = await resp.json()
  cache.set(cacheKey, { data, expiresAt: now + CACHE_TTL_MS })
  return NextResponse.json(data, {
    headers: {
      "cache-control": "public, max-age=60",
    },
  })
}
