"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import type { AuthChangeEvent, Session } from "@supabase/supabase-js"
import {
  MapPin,
  Navigation,
  Clock,
  Users,
  Calendar,
  MoreVertical,
  CheckCircle,
  XCircle,
  AlertCircle,
  Bell,
  Route,
  Sparkles,
} from "lucide-react"
import { authedFetch } from "@/lib/authedFetch"
import { safeGetBrowserSession } from "@/lib/browser-session"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"
import { useTripRequestsRealtime } from "@/hooks/use-trip-requests-realtime"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { RatingModal } from "@/components/rating-modal"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

type TripStatus =
  | "OPEN"
  | "FULL"
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "Open"
  | "Requested"
  | "Confirmed"
  | "Completed"
  | "Cancelled"

type Role = "driver" | "rider"
type RequestAction = "ACCEPT" | "REJECT" | "CANCEL"

interface RiderRequest {
  requestId: string
  riderUserId?: string
  name: string
  status: string
  requestedSeats: number
  needsLuggage: boolean
  requestedAt?: string
  message?: string | null
  rank?: number
  rankScore?: number
  rankReasons?: string[]
  rankSummary?: string
}

interface Trip {
  id: string
  tripId?: string
  pickupArea: string
  destination: string
  departureTime: string
  date: string
  status: TripStatus
  statusLabel: string
  costPerRider: number

  seatsAvailable?: number
  seatsRequested?: number
  seatsTotal?: number
  riders?: RiderRequest[]
  recurringTemplateId?: string
  recurrenceInstanceDate?: string
  autoAccept?: boolean

  driverName?: string
  requestId?: string
  needsLuggage?: boolean
  requestMessage?: string | null
}

type ApiTripsResponse = {
  ok?: boolean
  error?: string
  pending_notifications?: number
  notifications?: unknown[]
  trips?: unknown[]
}

type ApiDeleteTripResponse = {
  ok?: boolean
  error?: string
}

interface NotificationItem {
  id: string
  scope: "driver" | "rider"
  tripId?: string
  requestId?: string
  kind: string
  title: string
  body: string
  createdAt?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function getString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

function getNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function normalizeStatus(value: unknown): TripStatus {
  const raw = getString(value)
  if (!raw) return "OPEN"
  const s = raw.toUpperCase()
  if (s === "OPEN") return "OPEN"
  if (s === "FULL") return "FULL"
  if (s === "PENDING") return "PENDING"
  if (s === "ACCEPTED") return "ACCEPTED"
  if (s === "REJECTED") return "REJECTED"
  if (s === "CANCELLED") return "CANCELLED"
  if (s === "EXPIRED") return "EXPIRED"
  if (raw === "Open") return "Open"
  if (raw === "Requested") return "Requested"
  if (raw === "Confirmed") return "Confirmed"
  if (raw === "Completed") return "Completed"
  if (raw === "Cancelled") return "Cancelled"
  return "OPEN"
}

function statusLabel(status: TripStatus) {
  if (status === "OPEN" || status === "Open") return "Open"
  if (status === "FULL") return "Full"
  if (status === "PENDING" || status === "Requested") return "Pending"
  if (status === "ACCEPTED" || status === "Confirmed") return "Accepted"
  if (status === "REJECTED") return "Rejected"
  if (status === "CANCELLED" || status === "Cancelled") return "Cancelled"
  if (status === "EXPIRED") return "Expired"
  if (status === "Completed") return "Completed"
  return "Open"
}

function getStatusBadge(status: TripStatus) {
  switch (status) {
    case "OPEN":
    case "Open":
      return (
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
          Open
        </Badge>
      )
    case "FULL":
      return (
        <Badge variant="outline" className="bg-zinc-100 text-zinc-700 border-zinc-300">
          Full
        </Badge>
      )
    case "PENDING":
    case "Requested":
      return (
        <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
          Pending
        </Badge>
      )
    case "ACCEPTED":
    case "Confirmed":
      return (
        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
          Accepted
        </Badge>
      )
    case "REJECTED":
      return (
        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
          Rejected
        </Badge>
      )
    case "CANCELLED":
    case "Cancelled":
      return (
        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
          Cancelled
        </Badge>
      )
    case "EXPIRED":
      return (
        <Badge variant="outline" className="bg-muted text-muted-foreground">
          Expired
        </Badge>
      )
    case "Completed":
      return (
        <Badge variant="outline" className="bg-muted text-muted-foreground">
          Completed
        </Badge>
      )
    default:
      return <Badge variant="outline">{status}</Badge>
  }
}

function mapApiTripToUiTrip(t: unknown): Trip {
  const trip = isRecord(t) ? t : {}
  const date = getString(trip.date) ?? (getString(trip.created_at) ? String(trip.created_at).slice(0, 10) : "")

  const riders = Array.isArray(trip.riders)
    ? trip.riders
        .map((rider) => {
          if (!isRecord(rider)) return null
          const requestId = getString(rider.request_id)
          if (!requestId) return null
          const parsed: RiderRequest = {
            requestId,
            riderUserId: getString(rider.rider_user_id),
            name: getString(rider.name) ?? "Rider",
            status: getString(rider.status) ?? "PENDING",
            requestedSeats: getNumber(rider.requested_seats) ?? 1,
            needsLuggage: Boolean(rider.needs_luggage),
            requestedAt: getString(rider.requested_at),
            message: getString(rider.message) ?? null,
            rank: getNumber(rider.rank),
            rankScore: getNumber(rider.rank_score),
            rankReasons: Array.isArray(rider.rank_reasons)
              ? rider.rank_reasons.filter((x): x is string => typeof x === "string")
              : undefined,
            rankSummary: getString(rider.rank_summary),
          }
          return parsed
        })
        .filter((rider): rider is RiderRequest => rider !== null)
    : undefined

  const status = normalizeStatus(trip.status)
  const costValue = trip.costPerRider ?? trip.cost_per_rider ?? trip.price

  return {
    id: String(trip.id ?? ""),
    tripId: getString(trip.trip_id),
    pickupArea: getString(trip.pickupArea) ?? getString(trip.from_text) ?? getString(trip.from) ?? "—",
    destination: getString(trip.destination) ?? getString(trip.to_text) ?? getString(trip.to) ?? "—",
    departureTime:
      getString(trip.departureTime) ??
      getString(trip.time_window) ??
      getString(trip.departure_time) ??
      "—",
    date,
    status,
    statusLabel: getString(trip.status_label) ?? statusLabel(status),
    costPerRider: getNumber(costValue) ?? 0,
    seatsAvailable: getNumber(trip.seatsAvailable ?? trip.seats_available),
    seatsRequested: getNumber(trip.seatsRequested ?? trip.seats_requested ?? trip.requested_seats),
    seatsTotal: getNumber(trip.seats_total),
    riders,
    recurringTemplateId: getString(trip.recurring_template_id),
    recurrenceInstanceDate: getString(trip.recurrence_instance_date),
    autoAccept: typeof trip.auto_accept === "boolean" ? trip.auto_accept : undefined,
    driverName: getString(trip.driverName) ?? getString(trip.driver_name),
    requestId: getString(trip.request_id),
    needsLuggage: typeof trip.needs_luggage === "boolean" ? trip.needs_luggage : undefined,
    requestMessage: getString(trip.message) ?? null,
  }
}

function mapApiNotification(n: unknown): NotificationItem | null {
  const item = isRecord(n) ? n : {}
  const id = getString(item.id)
  const scope = getString(item.scope)
  const kind = getString(item.kind)
  const title = getString(item.title)
  const body = getString(item.body)
  if (!id || (scope !== "driver" && scope !== "rider") || !kind || !title || !body) return null
  return {
    id,
    scope,
    kind,
    title,
    body,
    tripId: getString(item.trip_id),
    requestId: getString(item.request_id),
    createdAt: getString(item.created_at),
  }
}

function formatWeekdays(days?: number[]) {
  if (!Array.isArray(days) || days.length === 0) return "No weekdays set"
  const labelMap = new Map<number, string>([
    [1, "Mon"],
    [2, "Tue"],
    [3, "Wed"],
    [4, "Thu"],
    [5, "Fri"],
    [6, "Sat"],
    [0, "Sun"],
  ])
  return days.map((day) => labelMap.get(day) ?? String(day)).join(", ")
}

function TripCard({
  trip,
  role,
  onRate,
  onCancel,
  onReview,
  onEditRequest,
  reviewingRequestId,
}: {
  trip: Trip
  role: Role
  onRate?: (trip: Trip) => void
  onCancel?: (trip: Trip, role: Role) => Promise<void>
  onReview?: (requestId: string, action: RequestAction) => Promise<void>
  onEditRequest?: (trip: Trip) => void
  reviewingRequestId?: string | null
}) {
  const handleCancel = async () => {
    if (!onCancel) return
    await onCancel(trip, role)
  }

  const handleMarkComplete = () => {
    console.log("Mark complete:", trip.id)
  }

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">{trip.date}</span>
          </div>

          <div className="flex items-center gap-2">
            {role === "driver" && trip.autoAccept && (
              <Badge variant="secondary">Auto-accept on</Badge>
            )}
            {role === "driver" && trip.recurringTemplateId && (
              <Badge variant="outline">Recurring trip</Badge>
            )}
            {getStatusBadge(trip.status)}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end">
                {(trip.status === "ACCEPTED" || trip.status === "Confirmed") && role === "driver" && (
                  <DropdownMenuItem onClick={handleMarkComplete}>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Mark as Complete
                  </DropdownMenuItem>
                )}

                {(trip.status === "OPEN" || trip.status === "PENDING" || trip.status === "ACCEPTED") && (
                  <DropdownMenuItem onClick={handleCancel} className="text-destructive">
                    <XCircle className="h-4 w-4 mr-2" />
                    {role === "rider" ? "Cancel Request" : "Cancel Trip"}
                  </DropdownMenuItem>
                )}
                {role === "rider" &&
                  onEditRequest &&
                  (trip.status === "PENDING" || trip.status === "ACCEPTED") && (
                    <DropdownMenuItem onClick={() => onEditRequest(trip)}>
                      Edit Request
                    </DropdownMenuItem>
                  )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pb-3">
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-foreground">{trip.pickupArea}</p>
              <p className="text-xs text-muted-foreground">Pickup</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Navigation className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-foreground">{trip.destination}</p>
              <p className="text-xs text-muted-foreground">Destination</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              {trip.departureTime}
            </div>

            {trip.seatsAvailable !== undefined && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Users className="h-4 w-4" />
                {trip.seatsAvailable} seat{trip.seatsAvailable !== 1 ? "s" : ""} left
              </div>
            )}

            {role === "rider" && trip.driverName && (
              <div className="text-sm text-muted-foreground">
                Driver: <span className="font-medium text-foreground">{trip.driverName}</span>
              </div>
            )}

            {role === "driver" && trip.recurrenceInstanceDate && (
              <div className="text-sm text-muted-foreground">
                Series date: <span className="font-medium text-foreground">{trip.recurrenceInstanceDate}</span>
              </div>
            )}
          </div>

          {role === "rider" && trip.seatsRequested !== undefined && (
            <div className="rounded-lg bg-muted p-2 text-xs text-muted-foreground">
              Requested {trip.seatsRequested} seat{trip.seatsRequested !== 1 ? "s" : ""}
              {trip.needsLuggage ? " with luggage/storage" : ""}.
            </div>
          )}
          {role === "rider" && trip.requestMessage && (
            <div className="rounded-lg border p-2 text-xs text-muted-foreground">{trip.requestMessage}</div>
          )}

          {role === "driver" && trip.riders && trip.riders.length > 0 && (
            <div className="pt-3 border-t border-border">
              <p className="text-sm font-medium text-foreground mb-2">Rider requests</p>
              <div className="space-y-2">
                {trip.riders.map((rider) => {
                  const isPending = rider.status === "PENDING"
                  const isReviewing = reviewingRequestId === rider.requestId
                  return (
                    <div
                      key={rider.requestId}
                      className="flex items-center justify-between p-2 rounded-lg bg-muted"
                    >
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                          <span className="text-sm font-medium text-primary">{rider.name.charAt(0)}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground">{rider.name}</p>
                          <p className="text-xs text-muted-foreground">
                            #{rider.rank ?? "–"} • {rider.status} • {rider.requestedSeats} seat{rider.requestedSeats !== 1 ? "s" : ""}
                            {rider.needsLuggage ? " • luggage" : ""}
                            {typeof rider.rankScore === "number" ? ` • score ${rider.rankScore}` : ""}
                          </p>
                          {rider.rankSummary && (
                            <p className="mt-1 text-xs text-muted-foreground">{rider.rankSummary}</p>
                          )}
                          {rider.rankReasons && rider.rankReasons.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {rider.rankReasons.slice(0, 4).map((reason, i) => (
                                <Badge key={`${rider.requestId}-r-${i}`} variant="secondary" className="text-[10px] font-normal">
                                  {reason}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {isPending && onReview && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isReviewing}
                            onClick={() => onReview(rider.requestId, "REJECT")}
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            disabled={isReviewing}
                            onClick={() => onReview(rider.requestId, "ACCEPT")}
                          >
                            Accept
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </CardContent>

      {trip.status === "Completed" && onRate && (
        <CardFooter className="pt-0">
          <Button variant="outline" className="w-full bg-transparent" onClick={() => onRate(trip)}>
            Rate {role === "driver" ? "Rider" : "Driver"}
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}

function EmptyState({ role }: { role: Role }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center py-12">
        <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-4">
          <AlertCircle className="h-6 w-6 text-muted-foreground" />
        </div>

        <h3 className="text-lg font-medium text-foreground mb-2">
          {role === "driver" ? "No trips posted" : "No ride requests"}
        </h3>

        <p className="text-muted-foreground text-center text-sm max-w-sm mb-4">
          {role === "driver"
            ? "You haven't posted any trips yet. Share your commute with fellow York members."
            : "You haven't requested any rides yet. Find a ride that matches your route."}
        </p>

        <Button asChild>
          <Link href={role === "driver" ? "/post-trip" : "/find-ride"}>
            {role === "driver" ? "Post a Trip" : "Find a Ride"}
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

export default function MyTripsPage() {
  const [showRatingModal, setShowRatingModal] = useState(false)
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null)
  const [selectedRole, setSelectedRole] = useState<Role>("driver")

  const [driverTrips, setDriverTrips] = useState<Trip[]>([])
  const [riderTrips, setRiderTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [processingTripId, setProcessingTripId] = useState<string | null>(null)
  const [reviewingRequestId, setReviewingRequestId] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null)
  const [editSeats, setEditSeats] = useState(1)
  const [editNeedsLuggage, setEditNeedsLuggage] = useState(false)
  const [editMessage, setEditMessage] = useState("")
  const [isEditingRequest, setIsEditingRequest] = useState(false)
  const [tripTemplates, setTripTemplates] = useState<
    Array<{ id: string; label?: string; days_of_week?: number[]; active?: boolean }>
  >([])
  const [templatesLoading, setTemplatesLoading] = useState(false)
  const [expandingTemplateId, setExpandingTemplateId] = useState<string | null>(null)

  const loadTripTemplates = useCallback(async () => {
    setTemplatesLoading(true)
    try {
      const res = await authedFetch("/api/trip-templates")
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        templates?: Array<{ id: string; label?: string; days_of_week?: number[]; active?: boolean }>
      }
      if (res.ok && data?.ok && Array.isArray(data.templates)) {
        setTripTemplates(data.templates)
      }
    } catch {
      // ignore
    } finally {
      setTemplatesLoading(false)
    }
  }, [])

  const loadTrips = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent)
    try {
      if (!silent) {
        setLoading(true)
      }
      setErr(null)

      const res = await authedFetch("/api/trips")
      const data: ApiTripsResponse = await res.json()
      if (!data?.ok) throw new Error(data?.error || "Failed to load trips")

      const d: Trip[] = []
      const r: Trip[] = []
      const mappedNotifications: NotificationItem[] = (data.notifications ?? [])
        .map(mapApiNotification)
        .filter((n): n is NotificationItem => n !== null)

      for (const raw of data.trips ?? []) {
        const uiTrip = mapApiTripToUiTrip(raw)
        const rawTrip = isRecord(raw) ? raw : {}
        const roleValue = getString(rawTrip.role)
        const role: Role = roleValue === "rider" ? "rider" : "driver"
        if (role === "driver") d.push(uiTrip)
        else r.push(uiTrip)
      }

      setDriverTrips(d)
      setRiderTrips(r)
      setNotifications(mappedNotifications)
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Error")
    } finally {
      if (!silent) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadTrips()
  }, [loadTrips])

  useEffect(() => {
    void loadTripTemplates()
  }, [loadTripTemplates])

  const handleExpandTemplate = async (templateId: string) => {
    try {
      setErr(null)
      setExpandingTemplateId(templateId)
      const res = await authedFetch("/api/trip-templates/expand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: templateId, days_forward: 30 }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; count?: number }
      if (!res.ok || !data?.ok) throw new Error(data?.error || "Expand failed")
      await loadTrips()
      await loadTripTemplates()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Expand failed")
    } finally {
      setExpandingTemplateId(null)
    }
  }

  const [realtimeUserId, setRealtimeUserId] = useState<string | null>(null)
  const silentRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const supabase = createSupabaseBrowserClient()
    void safeGetBrowserSession(supabase, { silent: true }).then((session) => {
      setRealtimeUserId(session?.user?.id ?? null)
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      setRealtimeUserId(session?.user?.id ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  const scheduleSilentTripsRefresh = useCallback(() => {
    if (silentRefreshTimer.current) clearTimeout(silentRefreshTimer.current)
    silentRefreshTimer.current = setTimeout(() => {
      void loadTrips({ silent: true })
    }, 400)
  }, [loadTrips])

  const { status: tripRequestRealtimeStatus } = useTripRequestsRealtime(
    realtimeUserId,
    () => {
      scheduleSilentTripsRefresh()
    }
  )

  const pendingRequests = useMemo(() => {
    const items: Array<{ trip: Trip; rider: RiderRequest }> = []
    for (const trip of driverTrips) {
      for (const rider of trip.riders ?? []) {
        if (rider.status === "PENDING") items.push({ trip, rider })
      }
    }
    return items
  }, [driverTrips])

  const driverTripSummary = useMemo(() => {
    const open = driverTrips.filter((trip) => trip.status === "OPEN" || trip.status === "FULL").length
    const recurring = driverTrips.filter((trip) => Boolean(trip.recurringTemplateId)).length
    const autoAccept = driverTrips.filter((trip) => trip.autoAccept).length
    return { open, recurring, autoAccept }
  }, [driverTrips])

  const riderTripSummary = useMemo(() => {
    const pending = riderTrips.filter((trip) => trip.status === "PENDING").length
    const accepted = riderTrips.filter((trip) => trip.status === "ACCEPTED").length
    return { pending, accepted }
  }, [riderTrips])

  const actionableNotifications = useMemo(() => {
    const items = [...notifications]
    const pendingByRequestId = new Map<string, { trip: Trip; rider: RiderRequest }>()
    for (const item of pendingRequests) {
      pendingByRequestId.set(item.rider.requestId, item)
    }
    return items.map((n) => ({
      notification: n,
      pending: n.requestId ? pendingByRequestId.get(n.requestId) : undefined,
    }))
  }, [notifications, pendingRequests])

  const handleRate = (trip: Trip, role: Role) => {
    setSelectedTrip(trip)
    setSelectedRole(role)
    setShowRatingModal(true)
  }

  const handleReviewRequest = async (requestId: string, action: RequestAction) => {
    try {
      setErr(null)
      setReviewingRequestId(requestId)
      const res = await authedFetch("/api/ride-requests", {
        method: "PATCH",
        body: JSON.stringify({ id: requestId, action }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) throw new Error(data?.error || `Failed to ${action.toLowerCase()} request`)
      await loadTrips()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update request")
    } finally {
      setReviewingRequestId(null)
    }
  }

  const handleCancel = async (trip: Trip, role: Role) => {
    try {
      setErr(null)
      setProcessingTripId(trip.id)

      if (role === "rider") {
        if (!trip.requestId) throw new Error("Missing ride request id")
        const res = await authedFetch("/api/ride-requests", {
          method: "PATCH",
          body: JSON.stringify({ id: trip.requestId, action: "CANCEL" }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data?.ok) throw new Error(data?.error || "Failed to cancel request")
        await loadTrips()
        return
      }

      const res = await authedFetch(`/api/trips?id=${encodeURIComponent(trip.id)}`, {
        method: "DELETE",
      })
      const data: ApiDeleteTripResponse = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) throw new Error(data?.error || "Failed to cancel trip")
      await loadTrips()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to cancel")
    } finally {
      setProcessingTripId(null)
    }
  }

  const handleOpenEditRequest = (trip: Trip) => {
    setEditingTrip(trip)
    setEditSeats(Math.max(1, trip.seatsRequested ?? 1))
    setEditNeedsLuggage(Boolean(trip.needsLuggage))
    setEditMessage(trip.requestMessage ?? "")
  }

  const handleSaveEditRequest = async () => {
    if (!editingTrip?.requestId) return
    try {
      setErr(null)
      setIsEditingRequest(true)
      const requestedSeats = Math.max(1, Math.floor(editSeats))
      const res = await authedFetch("/api/ride-requests", {
        method: "PATCH",
        body: JSON.stringify({
          id: editingTrip.requestId,
          action: "UPDATE",
          passenger_count: requestedSeats,
          requested_seats: requestedSeats,
          needs_storage: editNeedsLuggage,
          needs_luggage: editNeedsLuggage,
          message: editMessage.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) throw new Error(data?.error || "Failed to update request")
      setEditingTrip(null)
      await loadTrips()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update request")
    } finally {
      setIsEditingRequest(false)
    }
  }

  const tabsDisabled = useMemo(() => loading, [loading])

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-3xl mx-auto">
        <div className="mb-8 flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h1 className="text-3xl font-bold text-foreground">My Trips</h1>
              {tripRequestRealtimeStatus === "subscribed" && (
                <Badge
                  variant="outline"
                  className="text-xs font-normal bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
                >
                  Live updates
                </Badge>
              )}
              {tripRequestRealtimeStatus === "connecting" && (
                <span className="text-xs text-muted-foreground">Connecting…</span>
              )}
            </div>
            <p className="text-muted-foreground">
              Manage your posted trips and ride requests
              {tripRequestRealtimeStatus === "subscribed"
                ? " — requests refresh automatically when something changes."
                : ""}
            </p>
            {err && <p className="mt-3 text-sm text-destructive">{err}</p>}
          </div>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="relative">
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-semibold text-destructive-foreground">
                    {notifications.length}
                  </span>
                )}
                <span className="sr-only">Notifications</span>
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Notifications</SheetTitle>
              </SheetHeader>

              <div className="mt-4 space-y-3">
                {actionableNotifications.length === 0 && (
                  <p className="text-sm text-muted-foreground">No notifications yet.</p>
                )}

                {actionableNotifications.map(({ notification, pending }) => (
                  <Card key={notification.id}>
                    <CardContent className="p-3 space-y-2">
                      <p className="text-sm font-medium text-foreground">{notification.title}</p>
                      <p className="text-xs text-muted-foreground">{notification.body}</p>
                      {pending && (
                        <p className="text-xs text-muted-foreground">
                          {pending.trip.pickupArea} → {pending.trip.destination}
                        </p>
                      )}
                      {notification.createdAt && (
                        <p className="text-xs text-muted-foreground">
                          {new Date(notification.createdAt).toLocaleString()}
                        </p>
                      )}
                      {pending && pending.rider.status === "PENDING" && (
                        <div className="flex gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={reviewingRequestId === pending.rider.requestId}
                            onClick={() => handleReviewRequest(pending.rider.requestId, "REJECT")}
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            disabled={reviewingRequestId === pending.rider.requestId}
                            onClick={() => handleReviewRequest(pending.rider.requestId, "ACCEPT")}
                          >
                            Accept
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <Tabs defaultValue="driver" className="space-y-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="driver" disabled={tabsDisabled}>
              As Driver
            </TabsTrigger>
            <TabsTrigger value="rider" disabled={tabsDisabled}>
              As Rider
            </TabsTrigger>
          </TabsList>

          <TabsContent value="driver" className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <Route className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Active trips</p>
                    <p className="text-2xl font-semibold text-foreground">{driverTripSummary.open}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <Calendar className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Recurring</p>
                    <p className="text-2xl font-semibold text-foreground">{driverTripSummary.recurring}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <Sparkles className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Auto-accept</p>
                    <p className="text-2xl font-semibold text-foreground">{driverTripSummary.autoAccept}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="border-dashed">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Recurring series</CardTitle>
                <CardDescription>
                  Templates expand into scheduled trips. Use “Expand 30d” to fill the next month from a saved
                  pattern.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {templatesLoading ? (
                  <p className="text-sm text-muted-foreground">Loading templates…</p>
                ) : tripTemplates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No templates yet. When you post a trip, you can save a recurring series from the Post Trip page.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {tripTemplates.map((t) => (
                      <li
                        key={t.id}
                        className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <div className="text-sm font-medium text-foreground">{t.label ?? "Untitled"}</div>
                          <div className="text-xs text-muted-foreground">
                            {Array.isArray(t.days_of_week) && t.days_of_week.length > 0
                              ? `Days: ${formatWeekdays(t.days_of_week)}`
                              : "No weekdays set"}
                            {t.active === false ? " • inactive" : ""}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={expandingTemplateId === t.id}
                          onClick={() => void handleExpandTemplate(t.id)}
                        >
                          {expandingTemplateId === t.id ? "Expanding…" : "Expand 30 days"}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {loading ? (
              <Card>
                <CardContent className="py-10 text-sm text-muted-foreground">Loading trips…</CardContent>
              </Card>
            ) : driverTrips.length === 0 ? (
              <EmptyState role="driver" />
            ) : (
              driverTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  role="driver"
                  onRate={(t) => handleRate(t, "driver")}
                  onCancel={handleCancel}
                  onReview={handleReviewRequest}
                  reviewingRequestId={reviewingRequestId}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="rider" className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <Clock className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Pending requests</p>
                    <p className="text-2xl font-semibold text-foreground">{riderTripSummary.pending}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <CheckCircle className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Accepted rides</p>
                    <p className="text-2xl font-semibold text-foreground">{riderTripSummary.accepted}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {loading ? (
              <Card>
                <CardContent className="py-10 text-sm text-muted-foreground">Loading trips…</CardContent>
              </Card>
            ) : riderTrips.length === 0 ? (
              <EmptyState role="rider" />
            ) : (
              riderTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  role="rider"
                  onRate={(t) => handleRate(t, "rider")}
                  onCancel={handleCancel}
                  onEditRequest={handleOpenEditRequest}
                />
              ))
            )}
          </TabsContent>
        </Tabs>

        {processingTripId && (
          <p className="mt-3 text-xs text-muted-foreground">Processing request...</p>
        )}
      </div>

      <RatingModal
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        trip={selectedTrip}
        ratingFor={selectedRole === "driver" ? "rider" : "driver"}
      />

      <Dialog open={!!editingTrip} onOpenChange={(open) => !open && setEditingTrip(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Ride Request</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-seats">Requested seats</Label>
              <input
                id="edit-seats"
                type="number"
                min={1}
                value={editSeats}
                onChange={(e) => setEditSeats(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-md border px-3 py-2 text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Seats left right now: {editingTrip?.seatsAvailable ?? "—"}
              </p>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="edit-luggage">Needs luggage/storage space</Label>
              </div>
              <Switch id="edit-luggage" checked={editNeedsLuggage} onCheckedChange={setEditNeedsLuggage} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-message">Message (optional)</Label>
              <textarea
                id="edit-message"
                value={editMessage}
                onChange={(e) => setEditMessage(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingTrip(null)} disabled={isEditingRequest}>
              Cancel
            </Button>
            <Button onClick={handleSaveEditRequest} disabled={isEditingRequest}>
              {isEditingRequest ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
