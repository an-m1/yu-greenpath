"use client"

import React from "react"

import { useState } from "react"
import { Search, MapPin, Calendar, Clock, Users, Navigation, Filter } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RideRequestModal } from "@/components/ride-request-modal"
import { RidePreferencesPanel, defaultPreferences } from "@/components/ride-preferences"
import type { RidePreferences } from "@/components/ride-preferences"

// Mock data for available rides
const mockRides = [
  {
    id: "1",
    driverName: "Sarah",
    pickupArea: "Vaughan Metropolitan Centre",
    destination: "York University (Keele Campus)",
    departureTime: "8:00 AM - 8:30 AM",
    date: "2026-01-28",
    seatsAvailable: 3,
    detourDistance: "1.2 km",
    matchScore: "High",
    costPerRider: 5,
    notes: "Taking Highway 7, can stop at Pioneer Village station",
  },
  {
    id: "2",
    driverName: "Michael",
    pickupArea: "Richmond Hill Centre",
    destination: "York University (Keele Campus)",
    departureTime: "9:00 AM - 9:30 AM",
    date: "2026-01-28",
    seatsAvailable: 2,
    detourDistance: "0.8 km",
    matchScore: "High",
    costPerRider: 7,
    notes: "Regular commuter, happy to chat or keep quiet",
  },
  {
    id: "3",
    driverName: "Priya",
    pickupArea: "Scarborough Town Centre",
    destination: "York University (Keele Campus)",
    departureTime: "7:30 AM - 8:00 AM",
    date: "2026-01-28",
    seatsAvailable: 1,
    detourDistance: "3.5 km",
    matchScore: "Medium",
    costPerRider: 10,
    notes: "Taking 401, music usually playing",
  },
  {
    id: "4",
    driverName: "James",
    pickupArea: "Finch Station",
    destination: "York University (Glendon Campus)",
    departureTime: "10:00 AM - 10:30 AM",
    date: "2026-01-29",
    seatsAvailable: 4,
    detourDistance: "0.5 km",
    matchScore: "High",
    costPerRider: 3,
    notes: "",
  },
  {
    id: "5",
    driverName: "Emma",
    pickupArea: "Mississauga City Centre",
    destination: "York University (Keele Campus)",
    departureTime: "8:30 AM - 9:00 AM",
    date: "2026-01-28",
    seatsAvailable: 2,
    detourDistance: "5.2 km",
    matchScore: "Low",
    costPerRider: 12,
    notes: "Coming from 403, prefer morning podcasts",
  },
]

type Ride = typeof mockRides[number]

function getMatchScoreColor(score: string) {
  switch (score) {
    case "High":
      return "bg-green-100 text-green-800 border-green-200"
    case "Medium":
      return "bg-yellow-100 text-yellow-800 border-yellow-200"
    case "Low":
      return "bg-orange-100 text-orange-800 border-orange-200"
    default:
      return "bg-muted text-muted-foreground"
  }
}

export default function FindRidePage() {
  const [pickup, setPickup] = useState("")
  const [destination, setDestination] = useState("")
  const [date, setDate] = useState("")
  const [timeWindow, setTimeWindow] = useState("")
  const [searchResults, setSearchResults] = useState<Ride[]>([])
  const [hasSearched, setHasSearched] = useState(false)
  const [selectedRide, setSelectedRide] = useState<Ride | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [showPreferences, setShowPreferences] = useState(false)
  const [riderPreferences, setRiderPreferences] = useState<RidePreferences>(defaultPreferences)

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setHasSearched(true)
    // TODO: Connect to backend search API
    // For now, filter mock data based on basic criteria
    const filtered = mockRides.filter((ride) => {
      if (destination && !ride.destination.toLowerCase().includes(destination.toLowerCase())) {
        return false
      }
      if (date && ride.date !== date) {
        return false
      }
      return true
    })
    setSearchResults(filtered)
  }

  const handleRequestRide = (ride: Ride) => {
    setSelectedRide(ride)
    setIsModalOpen(true)
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Find a Ride</h1>
          <p className="text-muted-foreground">
            Search for available rides that match your route and schedule
          </p>
        </div>

        {/* Search Form */}
        <Card className="mb-8 border-border shadow-sm">
          <CardContent className="pt-6">
            <form onSubmit={handleSearch} className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="pickup">Pickup Location</Label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="pickup"
                      placeholder="Enter your pickup area"
                      value={pickup}
                      onChange={(e) => setPickup(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="destination">Destination</Label>
                  <div className="relative">
                    <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="destination"
                      placeholder="York University Campus"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="date">Date</Label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="timeWindow">Time Window</Label>
                  <Select value={timeWindow} onValueChange={setTimeWindow}>
                    <SelectTrigger>
                      <Clock className="h-4 w-4 text-muted-foreground mr-2" />
                      <SelectValue placeholder="Select time window" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="early-morning">Early Morning (6:00 - 8:00 AM)</SelectItem>
                      <SelectItem value="morning">Morning (8:00 - 10:00 AM)</SelectItem>
                      <SelectItem value="late-morning">Late Morning (10:00 AM - 12:00 PM)</SelectItem>
                      <SelectItem value="afternoon">Afternoon (12:00 - 4:00 PM)</SelectItem>
                      <SelectItem value="evening">Evening (4:00 - 7:00 PM)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button type="submit" className="w-full sm:w-auto" size="lg">
                  <Search className="h-4 w-4 mr-2" />
                  Search Rides
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => setShowPreferences(!showPreferences)}
                  className="w-full sm:w-auto bg-transparent"
                >
                  <Filter className="h-4 w-4 mr-2" />
                  {showPreferences ? "Hide Preferences" : "Ride Preferences"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Preferences Panel */}
        {showPreferences && (
          <div className="mb-8 animate-in slide-in-from-top-2 fade-in duration-300">
            <RidePreferencesPanel
              mode="rider"
              preferences={riderPreferences}
              onChange={setRiderPreferences}
            />
          </div>
        )}

        {/* Results */}
        <div className="space-y-4">
          {hasSearched && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {searchResults.length} ride{searchResults.length !== 1 ? "s" : ""} found
              </p>
              <Button variant="outline" size="sm">
                <Filter className="h-4 w-4 mr-2" />
                Filters
              </Button>
            </div>
          )}

          {hasSearched && searchResults.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12">
                <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Search className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium text-foreground mb-2">No rides found</h3>
                <p className="text-muted-foreground text-center text-sm max-w-sm">
                  Try adjusting your search criteria or check back later for new rides
                </p>
              </CardContent>
            </Card>
          )}

          {searchResults.map((ride) => (
            <Card key={ride.id} className="border-border hover:border-primary/30 transition-colors">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-primary font-semibold">
                        {ride.driverName.charAt(0)}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{ride.driverName}</p>
                      <p className="text-sm text-muted-foreground">Driver</p>
                    </div>
                  </div>
                  <Badge variant="outline" className={getMatchScoreColor(ride.matchScore)}>
                    {ride.matchScore} Match
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pb-3">
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-foreground">{ride.pickupArea}</p>
                      <p className="text-xs text-muted-foreground">Pickup area</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Navigation className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-foreground">{ride.destination}</p>
                      <p className="text-xs text-muted-foreground">Destination</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      {ride.departureTime}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Users className="h-4 w-4" />
                      {ride.seatsAvailable} seat{ride.seatsAvailable !== 1 ? "s" : ""} available
                    </div>
                    <div className="text-sm text-muted-foreground">
                      ~{ride.detourDistance} detour
                    </div>
                  </div>
                  {ride.notes && (
                    <p className="text-sm text-muted-foreground italic">
                      &ldquo;{ride.notes}&rdquo;
                    </p>
                  )}
                </div>
              </CardContent>
              <CardFooter className="pt-0">
                <div className="flex items-center justify-between w-full">
                  <p className="text-sm font-medium text-foreground">
                    ${ride.costPerRider} <span className="text-muted-foreground font-normal">per rider</span>
                  </p>
                  <Button onClick={() => handleRequestRide(ride)}>
                    Request Ride
                  </Button>
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>

      {/* Ride Request Modal */}
      <RideRequestModal
        ride={selectedRide}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  )
}
