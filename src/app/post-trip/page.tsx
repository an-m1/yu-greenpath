"use client"

import { createPortal } from "react-dom"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { LineString } from "geojson"
import { createSupabaseBrowserClient } from "@/lib/supabaseClient"
import { authedFetch } from "@/lib/authedFetch"
import { safeGetBrowserSession } from "@/lib/browser-session"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RidePreferencesPanel, defaultPreferences } from "@/components/ride-preferences"
import { Switch } from "@/components/ui/switch"
import { mergeRidePreferences } from "@/lib/preferences-schema"
import { MapView, type Location, type Route } from "@/components/map-view"
import { AlertCircle, Calendar, CheckCircle, Clock, DollarSign, FileText, MapPin, Navigation, Route as RouteIcon, Users } from "lucide-react"
import { cn } from "@/lib/utils"

type LatLng = { lat: number; lng: number }

type SavedRouteRow = {
  id: string
  label: string
  start_label?: string | null
  end_label?: string | null
  start_lat?: number | null
  start_lng?: number | null
  end_lat?: number | null
  end_lng?: number | null
  default_max_gap_m?: number | null
}

const WEEKDAY_TOGGLES: { dow: number; label: string }[] = [
  { dow: 1, label: "Mon" },
  { dow: 2, label: "Tue" },
  { dow: 3, label: "Wed" },
  { dow: 4, label: "Thu" },
  { dow: 5, label: "Fri" },
  { dow: 6, label: "Sat" },
  { dow: 0, label: "Sun" },
]
type NominatimResult = { display_name: string; lat: string; lon: string }
type GeoapifyResult = {
  formatted: string
  lat: number
  lon: number
  place_id?: string
  name?: string
  address_line1?: string
  address_line2?: string
}

function lineStringToPoints(line?: LineString): Location[] {
  return line?.coordinates?.map(([lng, lat]) => ({ lat, lng })) ?? []
}

export default function PostTripPage() {
  const [mounted, setMounted] = useState(false)
  const [startArea, setStartArea] = useState("")
  const [destination, setDestination] = useState("")
  const [date, setDate] = useState("")
  const [timeFrom, setTimeFrom] = useState("")
  const [timeTo, setTimeTo] = useState("")
  const [seats, setSeats] = useState("")
  const [costPerRider, setCostPerRider] = useState("")
  const [maxGapKm, setMaxGapKm] = useState("10")
  const [notes, setNotes] = useState("")
  const [driverPreferences, setDriverPreferences] = useState(defaultPreferences)
  const [startSuggestions, setStartSuggestions] = useState<GeoapifyResult[]>([])
  const [endSuggestions, setEndSuggestions] = useState<GeoapifyResult[]>([])
  const [startActive, setStartActive] = useState(0)
  const [endActive, setEndActive] = useState(0)
  const [startFocused, setStartFocused] = useState(false)
  const [endFocused, setEndFocused] = useState(false)
  const [startLoading, setStartLoading] = useState(false)
  const [endLoading, setEndLoading] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [endError, setEndError] = useState<string | null>(null)
  const startInputRef = useRef<HTMLInputElement | null>(null)
  const endInputRef = useRef<HTMLInputElement | null>(null)
  const startRequestRef = useRef(0)
  const endRequestRef = useRef(0)
  const [startDropdownRect, setStartDropdownRect] = useState<DOMRect | null>(null)
  const [endDropdownRect, setEndDropdownRect] = useState<DOMRect | null>(null)
  const [start, setStart] = useState<LatLng | null>(null)
  const [end, setEnd] = useState<LatLng | null>(null)
  const [startLabel, setStartLabel] = useState("")
  const [endLabel, setEndLabel] = useState("")
  const [route, setRoute] = useState<LineString | undefined>()
  const [distanceM, setDistanceM] = useState<number | null>(null)
  const [durationS, setDurationS] = useState<number | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [role, setRole] = useState<"rider" | "driver" | "both" | null>(null)
  const [driverVerificationStatus, setDriverVerificationStatus] = useState<"none" | "pending" | "verified" | "rejected">("none")
  const [verificationSkipped, setVerificationSkipped] = useState(false)
  const [authChecked, setAuthChecked] = useState(false)
  const [showMap, setShowMap] = useState(true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [autoAccept, setAutoAccept] = useState(false)
  const [savedRoutesFull, setSavedRoutesFull] = useState<SavedRouteRow[]>([])
  const [selectedSavedRouteId, setSelectedSavedRouteId] = useState<string>("__none__")
  const [savingRoute, setSavingRoute] = useState(false)
  const [saveRecurringSeries, setSaveRecurringSeries] = useState(false)
  const [recurringTemplateLabel, setRecurringTemplateLabel] = useState("")
  const [recurringDays, setRecurringDays] = useState<number[]>([])
  const [showAdvancedPreferences, setShowAdvancedPreferences] = useState(false)
  const defaultBias = useMemo(() => ({ lat: 43.7735, lng: -79.5019 }), [])
  const [lastStartBias, setLastStartBias] = useState<LatLng | null>(null)
  const [lastEndBias, setLastEndBias] = useState<LatLng | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    try {
      const storedStart = window.localStorage.getItem("lastStartBias")
      const storedEnd = window.localStorage.getItem("lastEndBias")
      if (storedStart) setLastStartBias(JSON.parse(storedStart))
      if (storedEnd) setLastEndBias(JSON.parse(storedEnd))
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    const loadRole = async () => {
      const supabase = createSupabaseBrowserClient()
      const session = await safeGetBrowserSession(supabase, { silent: true })
      const value = session?.user?.user_metadata?.role
      setRole(value === "rider" || value === "driver" || value === "both" ? value : null)
      setAuthChecked(true)
    }
    loadRole()
  }, [])

  useEffect(() => {
    if (!mounted) return
    let cancelled = false
    void (async () => {
      try {
        const res = await authedFetch("/api/profile")
        if (!res.ok || cancelled) return
        const data = (await res.json()) as {
          profile?: {
            driver_preferences?: unknown
            auto_accept_default?: boolean
            driver_verification_status?: "none" | "pending" | "verified" | "rejected"
            onboarding_driver_verification_skipped?: boolean
          }
        }
        if (cancelled) return
        if (data?.profile?.driver_preferences !== undefined) {
          setDriverPreferences(mergeRidePreferences(data.profile.driver_preferences))
        }
        if (typeof data?.profile?.auto_accept_default === "boolean") {
          setAutoAccept(data.profile.auto_accept_default)
        }
        if (data?.profile?.driver_verification_status) {
          setDriverVerificationStatus(data.profile.driver_verification_status)
        }
        setVerificationSkipped(Boolean(data?.profile?.onboarding_driver_verification_skipped))
      } catch {
        // ignore
      }
    })()
    return () => {
      cancelled = true
    }
  }, [mounted])

  useEffect(() => {
    if (!mounted) return
    let cancelled = false
    void (async () => {
      try {
        const res = await authedFetch("/api/saved-routes")
        if (!res.ok || cancelled) return
        const data = (await res.json()) as { routes?: SavedRouteRow[] }
        if (Array.isArray(data?.routes) && !cancelled) {
          setSavedRoutesFull(data.routes)
        }
      } catch {
        // ignore
      }
    })()
    return () => {
      cancelled = true
    }
  }, [mounted])

  function applySavedRoute(id: string) {
    const r = savedRoutesFull.find((x) => x.id === id)
    if (!r) return
    const s1 = r.start_label?.trim() ?? ""
    const s2 = r.end_label?.trim() ?? ""
    if (s1) setStartArea(s1)
    if (s2) setDestination(s2)
    if (typeof r.start_lat === "number" && typeof r.start_lng === "number") {
      setStart({ lat: r.start_lat, lng: r.start_lng })
    } else {
      setStart(null)
    }
    if (typeof r.end_lat === "number" && typeof r.end_lng === "number") {
      setEnd({ lat: r.end_lat, lng: r.end_lng })
    } else {
      setEnd(null)
    }
    setStartLabel("")
    setEndLabel("")
    setRoute(undefined)
    setDistanceM(null)
    setDurationS(null)
    if (typeof r.default_max_gap_m === "number" && r.default_max_gap_m > 0) {
      setMaxGapKm(String(Math.max(1, Math.min(50, Math.round(r.default_max_gap_m / 1000)))))
    }
  }

  function toggleRecurringDay(dow: number) {
    setRecurringDays((prev) =>
      prev.includes(dow) ? prev.filter((x) => x !== dow) : [...prev, dow].sort((a, b) => a - b)
    )
  }

  async function handleSaveCurrentRoute() {
    if (!startArea.trim() || !destination.trim() || !start || !end) {
      setMsg("Preview the route first so the saved route includes coordinates.")
      return
    }
    try {
      setSavingRoute(true)
      setMsg(null)
      const response = await authedFetch("/api/saved-routes", {
        method: "POST",
        body: JSON.stringify({
          label: `${startArea} → ${destination}`.slice(0, 120),
          start_label: startLabel || startArea,
          end_label: endLabel || destination,
          start_lat: start.lat,
          start_lng: start.lng,
          end_lat: end.lat,
          end_lng: end.lng,
          default_max_gap_m: Number(maxGapKm) > 0 ? Math.round(Number(maxGapKm) * 1000) : null,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data?.ok) throw new Error(data?.error || "Could not save route")
      const refresh = await authedFetch("/api/saved-routes")
      const refreshed = (await refresh.json().catch(() => ({}))) as { routes?: SavedRouteRow[] }
      if (Array.isArray(refreshed.routes)) {
        setSavedRoutesFull(refreshed.routes)
      }
      setMsg("Route saved to your profile.")
    } catch (value) {
      setMsg(value instanceof Error ? value.message : "Could not save route")
    } finally {
      setSavingRoute(false)
    }
  }

  useEffect(() => {
    if (!startFocused) return
    const query = startArea.trim()
    if (query.length < 2) {
      setStartSuggestions([])
      setStartActive(0)
      return
    }

    const bias = start ?? lastStartBias ?? defaultBias
    const requestId = ++startRequestRef.current
    const timer = window.setTimeout(async () => {
      setStartLoading(true)
      setStartError(null)
      try {
        const response = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(query)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`
        )
        if (requestId !== startRequestRef.current) return
        if (!response.ok) {
          setStartError("Suggestions unavailable")
          return
        }
        const data = await response.json()
        setStartSuggestions(Array.isArray(data?.results) ? data.results : [])
        setStartActive(0)
      } catch {
        if (requestId !== startRequestRef.current) return
        setStartError("Suggestions unavailable")
      } finally {
        if (requestId === startRequestRef.current) setStartLoading(false)
      }
    }, 250)

    return () => window.clearTimeout(timer)
  }, [defaultBias, lastStartBias, start, startArea, startFocused])

  useEffect(() => {
    if (!endFocused) return
    const query = destination.trim()
    if (query.length < 2) {
      setEndSuggestions([])
      setEndActive(0)
      return
    }

    const bias = end ?? lastEndBias ?? defaultBias
    const requestId = ++endRequestRef.current
    const timer = window.setTimeout(async () => {
      setEndLoading(true)
      setEndError(null)
      try {
        const response = await fetch(
          `/api/autocomplete?text=${encodeURIComponent(query)}&biasLat=${bias.lat}&biasLng=${bias.lng}&limit=8`
        )
        if (requestId !== endRequestRef.current) return
        if (!response.ok) {
          setEndError("Suggestions unavailable")
          return
        }
        const data = await response.json()
        setEndSuggestions(Array.isArray(data?.results) ? data.results : [])
        setEndActive(0)
      } catch {
        if (requestId !== endRequestRef.current) return
        setEndError("Suggestions unavailable")
      } finally {
        if (requestId === endRequestRef.current) setEndLoading(false)
      }
    }, 250)

    return () => window.clearTimeout(timer)
  }, [defaultBias, destination, end, endFocused, lastEndBias])

  useLayoutEffect(() => {
    if (!startFocused) return
    const update = () => setStartDropdownRect(startInputRef.current?.getBoundingClientRect() ?? null)
    update()
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [startError, startFocused, startLoading, startSuggestions.length])

  useLayoutEffect(() => {
    if (!endFocused) return
    const update = () => setEndDropdownRect(endInputRef.current?.getBoundingClientRect() ?? null)
    update()
    window.addEventListener("scroll", update, true)
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
    }
  }, [endError, endFocused, endLoading, endSuggestions.length])

  const clearRoutePreview = () => {
    setRoute(undefined)
    setDistanceM(null)
    setDurationS(null)
  }

  const handleSelectSuggestion = (kind: "start" | "end", suggestion: GeoapifyResult) => {
    const coords = { lat: suggestion.lat, lng: suggestion.lon }
    clearRoutePreview()
    if (kind === "start") {
      setStartArea(suggestion.formatted)
      setStart(coords)
      setStartLabel(suggestion.formatted)
      setStartSuggestions([])
      setStartActive(0)
      setLastStartBias(coords)
      window.localStorage.setItem("lastStartBias", JSON.stringify(coords))
    } else {
      setDestination(suggestion.formatted)
      setEnd(coords)
      setEndLabel(suggestion.formatted)
      setEndSuggestions([])
      setEndActive(0)
      setLastEndBias(coords)
      window.localStorage.setItem("lastEndBias", JSON.stringify(coords))
    }
  }

  const validate = () => {
    const nextErrors: Record<string, string> = {}
    if (!startArea.trim()) nextErrors.startArea = "Start area is required"
    if (!destination.trim()) nextErrors.destination = "Destination is required"
    if (!date) nextErrors.date = "Date is required"
    if (!timeFrom) nextErrors.timeFrom = "Start time is required"
    if (!timeTo) nextErrors.timeTo = "End time is required"
    if (!seats) nextErrors.seats = "Number of seats is required"
    if (!maxGapKm) nextErrors.maxGapKm = "Max gap is required"
    if (timeFrom && timeTo && timeFrom > timeTo) nextErrors.timeTo = "End time must be after start time"
    if (costPerRider && Number(costPerRider) < 0) nextErrors.costPerRider = "Cost can’t be negative"
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const resetForm = () => {
    setStartArea("")
    setDestination("")
    setDate("")
    setTimeFrom("")
    setTimeTo("")
    setSeats("")
    setCostPerRider("")
    setMaxGapKm("10")
    setNotes("")
    setStart(null)
    setEnd(null)
    setStartLabel("")
    setEndLabel("")
    clearRoutePreview()
    setErrors({})
    setMsg(null)
    setIsSuccess(false)
  }

  async function geocode(query: string) {
    const endpoint = process.env.NEXT_PUBLIC_GEOCODE_ENDPOINT || "/api/geocode"
    const response = await fetch(`${endpoint}?q=${encodeURIComponent(query)}`)
    if (!response.ok) throw new Error("Geocode failed")
    const data = (await response.json()) as NominatimResult[]
    if (!Array.isArray(data) || data.length === 0) return null
    return {
      lat: Number(data[0].lat),
      lng: Number(data[0].lon),
      label: data[0].display_name,
    }
  }

  async function fetchRouteMetrics(a: LatLng, b: LatLng) {
    const routeEndpoint = process.env.NEXT_PUBLIC_ROUTE_ENDPOINT || "/api/route"
    const response = await fetch(`${routeEndpoint}?start=${a.lat},${a.lng}&end=${b.lat},${b.lng}`)
    if (!response.ok) throw new Error("Route lookup failed")
    const data = await response.json()
    return {
      line: data?.routes?.[0]?.geometry as LineString | undefined,
      distance: typeof data?.routes?.[0]?.distance === "number" ? data.routes[0].distance : null,
      duration: typeof data?.routes?.[0]?.duration === "number" ? data.routes[0].duration : null,
    }
  }

  async function previewRoute() {
    setMsg(null)
    if (!startArea.trim() || !destination.trim()) {
      setMsg("Enter a start area and destination first.")
      return
    }

    setIsPreviewing(true)
    try {
      const startPoint = start ?? (await geocode(startArea))
      const endPoint = end ?? (await geocode(destination))
      if (!startPoint || !endPoint) {
        setMsg("Couldn’t find one of the addresses. Try being more specific.")
        return
      }

      const a = { lat: startPoint.lat, lng: startPoint.lng }
      const b = { lat: endPoint.lat, lng: endPoint.lng }
      setStart(a)
      setEnd(b)
      setStartLabel("label" in startPoint && typeof startPoint.label === "string" ? startPoint.label : startArea)
      setEndLabel("label" in endPoint && typeof endPoint.label === "string" ? endPoint.label : destination)

      const metrics = await fetchRouteMetrics(a, b)
      setRoute(metrics.line)
      setDistanceM(metrics.distance)
      setDurationS(metrics.duration)

      if (!metrics.line) setMsg("Route service didn’t return a route.")
    } catch (value) {
      setMsg(value instanceof Error ? value.message : "Route preview failed")
    } finally {
      setIsPreviewing(false)
    }
  }

  const mapPickup = useMemo<Location | null>(
    () => (start ? { ...start, label: startLabel || startArea || "Start" } : null),
    [start, startArea, startLabel]
  )

  const mapDestination = useMemo<Location | null>(
    () => (end ? { ...end, label: endLabel || destination || "Destination" } : null),
    [destination, end, endLabel]
  )

  const previewRoutes = useMemo<Route[]>(
    () =>
      route
        ? [
            {
              id: "preview",
              points: lineStringToPoints(route),
              isOptimal: true,
              duration: durationS ? `${Math.round(durationS / 60)} min` : undefined,
              distance: distanceM ? `${(distanceM / 1000).toFixed(1)} km` : undefined,
              trafficLevel: distanceM && distanceM > 18000 ? "moderate" : "low",
            },
          ]
        : [],
    [distanceM, durationS, route]
  )

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setMsg(null)

    if (!validate()) return
    if (!start || !end || !startLabel || !endLabel) {
      setMsg("Please preview the route first so we can save coordinates.")
      return
    }

    setIsSubmitting(true)
    try {
      let routeDistanceM = distanceM
      let routeDurationS = durationS
      let routeLine = route

      if (!(typeof routeDistanceM === "number" && routeDistanceM > 0) || !(typeof routeDurationS === "number" && routeDurationS > 0)) {
        const metrics = await fetchRouteMetrics(start, end)
        routeDistanceM = metrics.distance
        routeDurationS = metrics.duration
        routeLine = metrics.line
        setRoute(metrics.line)
        setDistanceM(metrics.distance)
        setDurationS(metrics.duration)
      }

      if (!(typeof routeDistanceM === "number" && routeDistanceM > 0) || !(typeof routeDurationS === "number" && routeDurationS > 0)) {
        setMsg("Couldn’t calculate route distance/ETA. Please preview the route and try again.")
        return
      }

      const response = await authedFetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: startArea,
          to: destination,
          date,
          timeFrom,
          timeTo,
          seats: Number(seats),
          costPerRider: costPerRider === "" ? null : Number(costPerRider),
          max_gap_m: Number(maxGapKm) > 0 ? Math.round(Number(maxGapKm) * 1000) : null,
          notes,
          driver_preferences: driverPreferences,
          start_label: startLabel,
          end_label: endLabel,
          start_lat: start.lat,
          start_lng: start.lng,
          end_lat: end.lat,
          end_lng: end.lng,
          distance_m: routeDistanceM,
          duration_s: routeDurationS,
          route_geojson: routeLine ?? null,
          auto_accept: autoAccept,
        }),
      })

      const data = await response.json().catch(() => ({}))
      if (response.ok && (data.ok === undefined || data.ok === true)) {
        if (saveRecurringSeries && recurringDays.length > 0) {
          try {
            const label =
              recurringTemplateLabel.trim() ||
              `${startLabel || startArea} → ${endLabel || destination}`.slice(0, 200)
            const tmplRes = await authedFetch("/api/trip-templates", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                label,
                days_of_week: recurringDays,
                time_from: timeFrom,
                time_to: timeTo,
                start_label: startLabel,
                end_label: endLabel,
                start_lat: start.lat,
                start_lng: start.lng,
                end_lat: end.lat,
                end_lng: end.lng,
                default_max_gap_m: Number(maxGapKm) > 0 ? Math.round(Number(maxGapKm) * 1000) : null,
                seats: Number(seats),
                notes,
                driver_preferences: driverPreferences,
                distance_m: routeDistanceM,
                duration_s: routeDurationS,
                auto_accept_default: autoAccept,
              }),
            })
            const tmplData = (await tmplRes.json().catch(() => ({}))) as { template?: { id?: string }; ok?: boolean }
            const tid = tmplData?.template?.id
            if (tmplRes.ok && tid) {
              await authedFetch("/api/trip-templates/expand", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ template_id: tid, days_forward: 30 }),
              })
            }
          } catch {
            // recurring is best-effort; still show success for the posted trip
          }
        }
        setIsSuccess(true)
      } else {
        setMsg(data.error || "Could not create trip.")
      }
    } catch (value) {
      setMsg(value instanceof Error ? value.message : "Error")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isSuccess) {
    return (
      <div className="app-page-shell">
        <div className="mx-auto max-w-xl">
          <Card className="shadow-sm">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <CheckCircle className="h-8 w-8 text-green-600" />
              </div>
              <h2 className="mb-2 text-2xl font-bold">Trip Posted</h2>
              <p className="mb-6 max-w-sm text-center text-muted-foreground">
                Your route, seats, and trip preferences are live. Riders will see the route preview you posted.
              </p>
              <div className="flex gap-4">
                <Button variant="outline" onClick={resetForm}>
                  Post Another Trip
                </Button>
                <Button asChild>
                  <a href="/my-trips">View My Trips</a>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (authChecked && role === "rider") {
    return (
      <div className="app-page-shell">
        <div className="mx-auto max-w-xl">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Drivers Only</CardTitle>
              <CardDescription>
                Your account is set to Rider. Switch to Driver or Both to post a trip.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">You can change your role in the Profile tab.</p>
              <Button asChild>
                <a href="/profile">Go to Profile</a>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  const driverVerificationRequired = process.env.NEXT_PUBLIC_REQUIRE_DRIVER_VERIFICATION_FOR_POST === "true"
  const postingBlocked = driverVerificationRequired && driverVerificationStatus !== "verified"

  return (
    <div className="app-page-shell">
      <div className="app-page-inner-narrow">
        <section className="app-page-hero text-center">
          <div className="app-page-hero-copy">
          <CardTitle className="text-3xl">Post a trip with a route riders can trust.</CardTitle>
          <p className="mx-auto max-w-2xl text-sm text-muted-foreground">
            Keep the form centered, preview the route, and publish only the information riders actually need.
          </p>
          {(driverVerificationStatus === "pending" || driverVerificationStatus === "rejected" || verificationSkipped || postingBlocked) && (
            <div className="mx-auto max-w-2xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-950">
              {driverVerificationStatus === "verified"
                ? null
                : postingBlocked
                  ? "Driver verification is required before posting trips. Complete verification from your Profile or onboarding."
                  : driverVerificationStatus === "pending"
                    ? "Your verification is pending review. You can update details in Profile."
                    : verificationSkipped
                      ? "You skipped driver verification. You can finish it later from Profile."
                      : "Driver verification has not been completed yet."}
            </div>
          )}
          </div>
        </section>

        <div className="flex justify-center">
          <Card className="app-page-panel w-full">
            <CardHeader>
              <CardTitle>Trip Details</CardTitle>
              <CardDescription>Fill in the trip, preview the route, then publish it.</CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="startArea">Start Area *</Label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="startArea"
                        ref={startInputRef}
                        value={startArea}
                        placeholder="e.g., Vaughan Metropolitan Centre"
                        onChange={(event) => {
                          setStartArea(event.target.value)
                          setStart(null)
                          setStartLabel("")
                          clearRoutePreview()
                        }}
                        onFocus={() => setStartFocused(true)}
                        onBlur={() => window.setTimeout(() => setStartFocused(false), 150)}
                        onKeyDown={(event) => {
                          if (!startSuggestions.length) return
                          if (event.key === "ArrowDown") {
                            event.preventDefault()
                            setStartActive((value) => Math.min(value + 1, startSuggestions.length - 1))
                          } else if (event.key === "ArrowUp") {
                            event.preventDefault()
                            setStartActive((value) => Math.max(value - 1, 0))
                          } else if (event.key === "Enter") {
                            event.preventDefault()
                            const suggestion = startSuggestions[startActive]
                            if (suggestion) handleSelectSuggestion("start", suggestion)
                          } else if (event.key === "Escape") {
                            setStartSuggestions([])
                          }
                        }}
                        className={cn("app-input pl-10", errors.startArea && "border-destructive")}
                      />
                    </div>
                    {errors.startArea && <p className="text-sm text-destructive">{errors.startArea}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="destination">Destination *</Label>
                    <div className="relative">
                      <Navigation className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="destination"
                        ref={endInputRef}
                        value={destination}
                        placeholder="e.g., York University (Keele Campus)"
                        onChange={(event) => {
                          setDestination(event.target.value)
                          setEnd(null)
                          setEndLabel("")
                          clearRoutePreview()
                        }}
                        onFocus={() => setEndFocused(true)}
                        onBlur={() => window.setTimeout(() => setEndFocused(false), 150)}
                        onKeyDown={(event) => {
                          if (!endSuggestions.length) return
                          if (event.key === "ArrowDown") {
                            event.preventDefault()
                            setEndActive((value) => Math.min(value + 1, endSuggestions.length - 1))
                          } else if (event.key === "ArrowUp") {
                            event.preventDefault()
                            setEndActive((value) => Math.max(value - 1, 0))
                          } else if (event.key === "Enter") {
                            event.preventDefault()
                            const suggestion = endSuggestions[endActive]
                            if (suggestion) handleSelectSuggestion("end", suggestion)
                          } else if (event.key === "Escape") {
                            setEndSuggestions([])
                          }
                        }}
                        className={cn("app-input pl-10", errors.destination && "border-destructive")}
                      />
                    </div>
                    {errors.destination && <p className="text-sm text-destructive">{errors.destination}</p>}
                  </div>
                </div>

                {mounted &&
                  startFocused &&
                  (startLoading || startSuggestions.length > 0 || !!startError) &&
                  startDropdownRect &&
                  createPortal(
                    <div
                      className="rounded-xl border bg-white shadow-2xl"
                      style={{
                        position: "fixed",
                        top: startDropdownRect.bottom + 4,
                        left: startDropdownRect.left,
                        width: startDropdownRect.width,
                        zIndex: 2147483647,
                      }}
                    >
                      {startLoading && <div className="px-3 py-2 text-xs text-zinc-500">Searching...</div>}
                      {!startLoading && startError && <div className="px-3 py-2 text-xs text-red-600">{startError}</div>}
                      {!startLoading &&
                        startSuggestions.map((suggestion, index) => (
                          <button
                            key={`${suggestion.place_id ?? suggestion.formatted}-${index}`}
                            type="button"
                            className={cn("block w-full px-3 py-2 text-left text-sm hover:bg-zinc-100", index === startActive && "bg-zinc-100")}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setStartActive(index)}
                            onClick={() => handleSelectSuggestion("start", suggestion)}
                          >
                            <div className="font-medium text-zinc-900">{suggestion.name ?? suggestion.address_line1 ?? suggestion.formatted}</div>
                            <div className="text-xs text-zinc-500">{suggestion.address_line2 ?? suggestion.formatted}</div>
                          </button>
                        ))}
                    </div>,
                    document.body
                  )}

                {mounted &&
                  endFocused &&
                  (endLoading || endSuggestions.length > 0 || !!endError) &&
                  endDropdownRect &&
                  createPortal(
                    <div
                      className="rounded-xl border bg-white shadow-2xl"
                      style={{
                        position: "fixed",
                        top: endDropdownRect.bottom + 4,
                        left: endDropdownRect.left,
                        width: endDropdownRect.width,
                        zIndex: 2147483647,
                      }}
                    >
                      {endLoading && <div className="px-3 py-2 text-xs text-zinc-500">Searching...</div>}
                      {!endLoading && endError && <div className="px-3 py-2 text-xs text-red-600">{endError}</div>}
                      {!endLoading &&
                        endSuggestions.map((suggestion, index) => (
                          <button
                            key={`${suggestion.place_id ?? suggestion.formatted}-${index}`}
                            type="button"
                            className={cn("block w-full px-3 py-2 text-left text-sm hover:bg-zinc-100", index === endActive && "bg-zinc-100")}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setEndActive(index)}
                            onClick={() => handleSelectSuggestion("end", suggestion)}
                          >
                            <div className="font-medium text-zinc-900">{suggestion.name ?? suggestion.address_line1 ?? suggestion.formatted}</div>
                            <div className="text-xs text-zinc-500">{suggestion.address_line2 ?? suggestion.formatted}</div>
                          </button>
                        ))}
                    </div>,
                    document.body
                  )}

                <div className="space-y-2">
                  <Label htmlFor="date">Date *</Label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={cn("app-input pl-10", errors.date && "border-destructive")} />
                  </div>
                  {errors.date && <p className="text-sm text-destructive">{errors.date}</p>}
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="timeFrom">Departure From *</Label>
                    <div className="relative">
                      <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="timeFrom" type="time" value={timeFrom} onChange={(event) => setTimeFrom(event.target.value)} className={cn("app-input pl-10", errors.timeFrom && "border-destructive")} />
                    </div>
                    {errors.timeFrom && <p className="text-sm text-destructive">{errors.timeFrom}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timeTo">Departure To *</Label>
                    <div className="relative">
                      <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="timeTo" type="time" value={timeTo} onChange={(event) => setTimeTo(event.target.value)} className={cn("app-input pl-10", errors.timeTo && "border-destructive")} />
                    </div>
                    {errors.timeTo && <p className="text-sm text-destructive">{errors.timeTo}</p>}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="seats">Available Seats *</Label>
                  <Select value={seats} onValueChange={setSeats}>
                    <SelectTrigger className={errors.seats ? "border-destructive" : ""}>
                      <Users className="mr-2 h-4 w-4 text-muted-foreground" />
                      <SelectValue placeholder="Select seats" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 seat</SelectItem>
                      <SelectItem value="2">2 seats</SelectItem>
                      <SelectItem value="3">3 seats</SelectItem>
                      <SelectItem value="4">4 seats</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.seats && <p className="text-sm text-destructive">{errors.seats}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="cost">Cost per Rider</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="cost" type="number" min="0" step="0.5" placeholder="0.00" value={costPerRider} onChange={(event) => setCostPerRider(event.target.value)} className={cn("app-input pl-10", errors.costPerRider && "border-destructive")} />
                  </div>
                  {errors.costPerRider && <p className="text-sm text-destructive">{errors.costPerRider}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="maxGapKm">Max Gap (km) *</Label>
                  <Input id="maxGapKm" type="number" min="1" max="50" value={maxGapKm} onChange={(event) => setMaxGapKm(event.target.value)} className={cn("app-input", errors.maxGapKm && "border-destructive")} />
                  {errors.maxGapKm && <p className="text-sm text-destructive">{errors.maxGapKm}</p>}
                </div>

                {savedRoutesFull.length > 0 && (
                  <div className="space-y-1">
                    <Label>Saved route</Label>
                    <Select
                      value={selectedSavedRouteId}
                      onValueChange={(v) => {
                        setSelectedSavedRouteId(v)
                        if (v !== "__none__") applySavedRoute(v)
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Load a saved route" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">None</SelectItem>
                        {savedRoutesFull.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="flex flex-col gap-3 rounded-xl border bg-muted/15 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="text-sm font-medium">Auto-accept matching requests</div>
                    <p className="text-xs text-muted-foreground">
                      When on, incoming rider requests that satisfy seats and preferences can be accepted automatically.
                    </p>
                  </div>
                  <Switch checked={autoAccept} onCheckedChange={setAutoAccept} aria-label="Auto-accept requests" />
                </div>

                <div className="space-y-3 rounded-xl border bg-muted/15 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-medium">Recurring series</div>
                      <p className="text-xs text-muted-foreground">
                        After this trip is posted, create a template and generate matching trips for the next 30 days on
                        selected weekdays.
                      </p>
                    </div>
                    <Switch
                      checked={saveRecurringSeries}
                      onCheckedChange={setSaveRecurringSeries}
                      aria-label="Create recurring series"
                    />
                  </div>
                  {saveRecurringSeries && (
                    <div className="space-y-3 pt-1">
                      <div className="space-y-1">
                        <Label htmlFor="recurringLabel">Template name (optional)</Label>
                        <Input
                          id="recurringLabel"
                          value={recurringTemplateLabel}
                          onChange={(e) => setRecurringTemplateLabel(e.target.value)}
                          placeholder="e.g. Morning commute"
                        />
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-muted-foreground">Weekdays</div>
                        <div className="flex flex-wrap gap-2">
                          {WEEKDAY_TOGGLES.map(({ dow, label }) => (
                            <Button
                              key={dow}
                              type="button"
                              size="sm"
                              variant={recurringDays.includes(dow) ? "default" : "outline"}
                              className="h-8 min-w-[2.75rem] px-2"
                              onClick={() => toggleRecurringDay(dow)}
                            >
                              {label}
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3 rounded-xl border bg-muted/15 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-medium">Advanced preference overrides</div>
                      <p className="text-xs text-muted-foreground">
                        Your driver defaults from Profile are already applied. Open this only for one-off trip changes.
                      </p>
                    </div>
                    <Button type="button" variant="outline" onClick={() => setShowAdvancedPreferences((value) => !value)}>
                      {showAdvancedPreferences ? "Hide overrides" : "Edit overrides"}
                    </Button>
                  </div>
                  {showAdvancedPreferences && (
                    <RidePreferencesPanel mode="driver" preferences={driverPreferences} onChange={setDriverPreferences} />
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="notes">Additional Notes</Label>
                  <div className="relative">
                    <FileText className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Textarea
                      id="notes"
                      value={notes}
                      placeholder="e.g., quiet ride, highway route, pickup at subway entrance..."
                      onChange={(event) => setNotes(event.target.value)}
                      className="min-h-[100px] pl-10"
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border bg-muted/20 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <RouteIcon className="h-4 w-4" />
                      Preview route before publishing
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" onClick={handleSaveCurrentRoute} disabled={savingRoute || !start || !end}>
                        {savingRoute ? "Saving..." : "Save route"}
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setShowMap((value) => !value)}>
                        {showMap ? "Hide map" : "Show map"}
                      </Button>
                      <Button type="button" variant="outline" onClick={previewRoute} disabled={isPreviewing || isSubmitting}>
                        {isPreviewing ? "Previewing..." : "Preview Route"}
                      </Button>
                    </div>
                  </div>

                  {showMap && (
                    <MapView
                      pickup={mapPickup}
                      destination={mapDestination}
                      routes={previewRoutes}
                      selectedRouteId="preview"
                      className="h-[22rem] rounded-2xl"
                    />
                  )}

                  {(distanceM || durationS) && (
                    <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                      {distanceM && <span>{(distanceM / 1000).toFixed(1)} km</span>}
                      {durationS && <span>{Math.round(durationS / 60)} min ETA</span>}
                    </div>
                  )}
                </div>

                {msg && (
                  <p className="text-sm text-destructive" role="alert">
                    {msg}
                  </p>
                )}

                <Button type="submit" className="w-full" size="lg" disabled={isSubmitting || isPreviewing || postingBlocked}>
                  {isSubmitting ? "Posting Trip..." : "Post Trip"}
                </Button>
              </form>
            </CardContent>

            <CardFooter>
              <div className="flex w-full items-start gap-3 rounded-lg bg-muted p-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  Riders will see this route preview when comparing options. Keep the posted trip aligned with your real pickup and drop-off plan.
                </p>
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  )
}
