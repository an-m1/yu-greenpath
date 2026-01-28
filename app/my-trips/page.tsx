"use client"

import { useState } from "react"
import Link from "next/link"
import { MapPin, Navigation, Clock, Users, Calendar, MoreVertical, CheckCircle, XCircle, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { RatingModal } from "@/components/rating-modal"

type TripStatus = "Open" | "Requested" | "Confirmed" | "Completed" | "Cancelled"

interface Trip {
  id: string
  pickupArea: string
  destination: string
  departureTime: string
  date: string
  status: TripStatus
  seatsAvailable?: number
  seatsRequested?: number
  costPerRider: number
  riders?: { name: string; status: string }[]
  driverName?: string
}

// Mock data for driver trips
const mockDriverTrips: Trip[] = [
  {
    id: "d1",
    pickupArea: "Vaughan Metropolitan Centre",
    destination: "York University (Keele Campus)",
    departureTime: "8:00 AM - 8:30 AM",
    date: "2026-01-28",
    status: "Open",
    seatsAvailable: 3,
    costPerRider: 5,
    riders: [],
  },
  {
    id: "d2",
    pickupArea: "Richmond Hill Centre",
    destination: "York University (Keele Campus)",
    departureTime: "9:00 AM - 9:30 AM",
    date: "2026-01-29",
    status: "Requested",
    seatsAvailable: 2,
    seatsRequested: 1,
    costPerRider: 7,
    riders: [{ name: "Alex", status: "Pending" }],
  },
  {
    id: "d3",
    pickupArea: "Markham",
    destination: "York University (Keele Campus)",
    departureTime: "7:30 AM - 8:00 AM",
    date: "2026-01-27",
    status: "Confirmed",
    seatsAvailable: 1,
    costPerRider: 8,
    riders: [{ name: "Jordan", status: "Confirmed" }, { name: "Sam", status: "Confirmed" }],
  },
  {
    id: "d4",
    pickupArea: "Scarborough",
    destination: "York University (Keele Campus)",
    departureTime: "8:30 AM - 9:00 AM",
    date: "2026-01-20",
    status: "Completed",
    seatsAvailable: 0,
    costPerRider: 10,
    riders: [{ name: "Taylor", status: "Completed" }],
  },
]

// Mock data for rider trips
const mockRiderTrips: Trip[] = [
  {
    id: "r1",
    pickupArea: "Finch Station",
    destination: "York University (Keele Campus)",
    departureTime: "8:30 AM - 9:00 AM",
    date: "2026-01-28",
    status: "Requested",
    costPerRider: 4,
    driverName: "Michael",
  },
  {
    id: "r2",
    pickupArea: "Downsview Station",
    destination: "York University (Keele Campus)",
    departureTime: "9:00 AM - 9:30 AM",
    date: "2026-01-27",
    status: "Confirmed",
    costPerRider: 3,
    driverName: "Sarah",
  },
  {
    id: "r3",
    pickupArea: "Yorkdale Mall",
    destination: "York University (Keele Campus)",
    departureTime: "10:00 AM - 10:30 AM",
    date: "2026-01-15",
    status: "Completed",
    costPerRider: 5,
    driverName: "Priya",
  },
]

function getStatusBadge(status: TripStatus) {
  switch (status) {
    case "Open":
      return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">Open</Badge>
    case "Requested":
      return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">Requested</Badge>
    case "Confirmed":
      return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">Confirmed</Badge>
    case "Completed":
      return <Badge variant="outline" className="bg-muted text-muted-foreground">Completed</Badge>
    case "Cancelled":
      return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">Cancelled</Badge>
    default:
      return <Badge variant="outline">{status}</Badge>
  }
}

function TripCard({ trip, role, onRate }: { trip: Trip; role: "driver" | "rider"; onRate?: (trip: Trip) => void }) {
  const handleAccept = (riderName: string) => {
    // TODO: Connect to backend to accept rider
    console.log("[v0] Accept rider:", riderName)
  }

  const handleDecline = (riderName: string) => {
    // TODO: Connect to backend to decline rider
    console.log("[v0] Decline rider:", riderName)
  }

  const handleCancel = () => {
    // TODO: Connect to backend to cancel trip
    console.log("[v0] Cancel trip:", trip.id)
  }

  const handleMarkComplete = () => {
    // TODO: Connect to backend to mark trip as complete
    console.log("[v0] Mark complete:", trip.id)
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
                  <div key={rider.name} className="flex items-center justify-between p-2 rounded-lg bg-muted">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="text-sm font-medium text-primary">{rider.name.charAt(0)}</span>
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

function EmptyState({ role }: { role: "driver" | "rider" }) {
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
  const [selectedRole, setSelectedRole] = useState<"driver" | "rider">("driver")

  const handleRate = (trip: Trip, role: "driver" | "rider") => {
    setSelectedTrip(trip)
    setSelectedRole(role)
    setShowRatingModal(true)
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">My Trips</h1>
          <p className="text-muted-foreground">
            Manage your posted trips and ride requests
          </p>
        </div>

        <Tabs defaultValue="driver" className="space-y-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="driver">As Driver</TabsTrigger>
            <TabsTrigger value="rider">As Rider</TabsTrigger>
          </TabsList>

          <TabsContent value="driver" className="space-y-4">
            {mockDriverTrips.length === 0 ? (
              <EmptyState role="driver" />
            ) : (
              mockDriverTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  role="driver"
                  onRate={(t) => handleRate(t, "driver")}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="rider" className="space-y-4">
            {mockRiderTrips.length === 0 ? (
              <EmptyState role="rider" />
            ) : (
              mockRiderTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  role="rider"
                  onRate={(t) => handleRate(t, "rider")}
                />
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Rating Modal */}
      <RatingModal
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        trip={selectedTrip}
        ratingFor={selectedRole === "driver" ? "rider" : "driver"}
      />
    </div>
  )
}
