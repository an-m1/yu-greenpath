"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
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
} from "lucide-react"
import { authedFetch } from "@/lib/authedFetch"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { RatingModal } from "@/components/rating-modal"

type TripStatus = "Open" | "Requested" | "Confirmed" | "Completed" | "Cancelled"

type Role = "driver" | "rider"

interface Trip {
  id: string
  pickupArea: string
  destination: string
  departureTime: string
  date: string
  status: TripStatus
  costPerRider: number

  // driver-specific
  seatsAvailable?: number
  seatsRequested?: number
  riders?: { name: string; status: string }[]

  // rider-specific
  driverName?: string
}

type ApiTripsResponse = {
  ok?: boolean
  error?: string
  trips?: unknown[]
}

type ApiDeleteTripResponse = {
  ok?: boolean
  error?: string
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

const tripStatusSet = new Set<TripStatus>([
  "Open",
  "Requested",
  "Confirmed",
  "Completed",
  "Cancelled",
])

function getStatusBadge(status: TripStatus) {
  switch (status) {
    case "Open":
      return (
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
          Open
        </Badge>
      )
    case "Requested":
      return (
        <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
          Requested
        </Badge>
      )
    case "Confirmed":
      return (
        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
          Confirmed
        </Badge>
      )
    case "Completed":
      return (
        <Badge variant="outline" className="bg-muted text-muted-foreground">
          Completed
        </Badge>
      )
    case "Cancelled":
      return (
        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
          Cancelled
        </Badge>
      )
    default:
      return <Badge variant="outline">{status}</Badge>
  }
}

function TripCard({
  trip,
  role,
  onRate,
  onCancel,
}: {
  trip: Trip
  role: Role
  onRate?: (trip: Trip) => void
  onCancel?: (trip: Trip) => Promise<void>
}) {
  const handleAccept = (riderName: string) => {
    // TODO: Connect to backend to accept rider
    console.log("Accept rider:", riderName)
  }

  const handleDecline = (riderName: string) => {
    // TODO: Connect to backend to decline rider
    console.log("Decline rider:", riderName)
  }

  const handleCancel = async () => {
    if (!onCancel) return
    await onCancel(trip)
  }

  const handleMarkComplete = () => {
    // TODO: Connect to backend to mark trip as complete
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
            {getStatusBadge(trip.status)}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end">
                {trip.status === "Confirmed" && (
                  <DropdownMenuItem onClick={handleMarkComplete}>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Mark as Complete
                  </DropdownMenuItem>
                )}

                {(trip.status === "Open" || trip.status === "Requested") && (
                  <DropdownMenuItem onClick={handleCancel} className="text-destructive">
                    <XCircle className="h-4 w-4 mr-2" />
                    Cancel Trip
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

            {role === "driver" && trip.seatsAvailable !== undefined && (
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
          </div>

          {/* Driver-specific: Rider requests */}
          {role === "driver" && trip.riders && trip.riders.length > 0 && (
            <div className="pt-3 border-t border-border">
              <p className="text-sm font-medium text-foreground mb-2">Riders</p>
              <div className="space-y-2">
                {trip.riders.map((rider) => (
                  <div
                    key={rider.name}
                    className="flex items-center justify-between p-2 rounded-lg bg-muted"
                  >
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="text-sm font-medium text-primary">
                          {rider.name.charAt(0)}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{rider.name}</p>
                        <p className="text-xs text-muted-foreground">{rider.status}</p>
                      </div>
                    </div>

                    {rider.status === "Pending" && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => handleDecline(rider.name)}>
                          Decline
                        </Button>
                        <Button size="sm" onClick={() => handleAccept(rider.name)}>
                          Accept
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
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

/**
 * Maps your API shape into the UI Trip shape.
 * Update this mapping to match your backend fields.
 */
function mapApiTripToUiTrip(t: unknown): Trip {
  // best-effort mapping based on your snippet:
  // { id, from_text, to_text, created_at, ... }
  const trip = isRecord(t) ? t : {}
  const date =
    getString(trip.date) ?? (getString(trip.created_at) ? String(trip.created_at).slice(0, 10) : "")

  const statusValue = getString(trip.status)
  const status: TripStatus =
    statusValue && tripStatusSet.has(statusValue as TripStatus) ? (statusValue as TripStatus) : "Open"

  const costValue = trip.costPerRider ?? trip.cost_per_rider ?? trip.price

  const riders = Array.isArray(trip.riders)
    ? trip.riders
        .map((rider) => {
          if (!isRecord(rider)) return null
          return {
            name: getString(rider.name) ?? "Unknown",
            status: getString(rider.status) ?? "Pending",
          }
        })
        .filter((rider): rider is { name: string; status: string } => rider !== null)
    : undefined

  return {
    id: String(trip.id ?? ""),
    pickupArea: getString(trip.pickupArea) ?? getString(trip.from_text) ?? getString(trip.from) ?? "—",
    destination: getString(trip.destination) ?? getString(trip.to_text) ?? getString(trip.to) ?? "—",
    departureTime:
      getString(trip.departureTime) ??
      getString(trip.time_window) ??
      getString(trip.departure_time) ??
      "—",
    date,
    status,
    costPerRider: getNumber(costValue) ?? 0,

    seatsAvailable: getNumber(trip.seatsAvailable ?? trip.seats_available),
    seatsRequested: getNumber(trip.seatsRequested ?? trip.seats_requested),
    riders,
    driverName: getString(trip.driverName) ?? getString(trip.driver_name),
  }
}

export default function MyTripsPage() {
  const [showRatingModal, setShowRatingModal] = useState(false)
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null)
  const [selectedRole, setSelectedRole] = useState<Role>("driver")

  const [driverTrips, setDriverTrips] = useState<Trip[]>([])
  const [riderTrips, setRiderTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [cancellingTripId, setCancellingTripId] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      try {
        setLoading(true)
        setErr(null)

        // Option A: backend returns { ok, trips } and each trip has a "role" field.
        // Option B: backend returns only user's trips; you can split by t.role or some flag.
        const res = await authedFetch("/api/trips")
        const data: ApiTripsResponse = await res.json()

        if (!data?.ok) throw new Error(data?.error || "Failed to load trips")

        const trips: Trip[] = (data.trips ?? []).map(mapApiTripToUiTrip)

        // Split by role if backend provides it, else fall back to "type" or "is_driver"
        const d: Trip[] = []
        const r: Trip[] = []

        for (const raw of data.trips ?? []) {
          const uiTrip = mapApiTripToUiTrip(raw)
          const rawTrip = isRecord(raw) ? raw : {}
          const roleValue = getString(rawTrip.role) ?? getString(rawTrip.type)
          const role: Role = roleValue === "rider" || rawTrip.is_driver === false ? "rider" : "driver"
          if (role === "driver") d.push(uiTrip)
          else r.push(uiTrip)
        }

        // If backend doesn't provide a role at all, show everything under "As Driver" by default
        setDriverTrips(d.length ? d : trips)
        setRiderTrips(r)
      } catch (e: unknown) {
        setErr(e instanceof Error ? e.message : "Error")
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const handleRate = (trip: Trip, role: Role) => {
    setSelectedTrip(trip)
    setSelectedRole(role)
    setShowRatingModal(true)
  }

  const handleCancelTrip = async (trip: Trip) => {
    try {
      setErr(null)
      setCancellingTripId(trip.id)
      const res = await authedFetch(`/api/trips?id=${encodeURIComponent(trip.id)}`, {
        method: "DELETE",
      })
      const data: ApiDeleteTripResponse = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to cancel trip")
      }

      setDriverTrips((prev) => prev.filter((t) => t.id !== trip.id))
      setRiderTrips((prev) => prev.filter((t) => t.id !== trip.id))
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to cancel trip")
    } finally {
      setCancellingTripId(null)
    }
  }

  const tabsDisabled = useMemo(() => loading, [loading])

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">My Trips</h1>
          <p className="text-muted-foreground">Manage your posted trips and ride requests</p>
          {err && <p className="mt-3 text-sm text-destructive">{err}</p>}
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
                  onCancel={handleCancelTrip}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="rider" className="space-y-4">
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
                  onCancel={handleCancelTrip}
                />
              ))
            )}
          </TabsContent>
        </Tabs>

        {cancellingTripId && (
          <p className="mt-3 text-xs text-muted-foreground">Cancelling trip...</p>
        )}
      </div>

      <RatingModal
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        trip={selectedTrip}
        ratingFor={selectedRole === "driver" ? "rider" : "driver"}
      />
    </div>
  )
}
