"use client"

import { useState } from "react"
import { MapPin, Navigation, Clock, Users, User } from "lucide-react"
import { authedFetch } from "@/lib/authedFetch"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

interface MatchTrip {
  id: string
  start_label?: string
  end_label?: string
  departure_time?: string | null
  seats?: number
  seats_left?: number
  notes?: string | null
  driver_name?: string
  preference_match_percent?: number
}

interface MatchResult {
  score: number
  trip: MatchTrip
  summary?: string
  hard_requirements_met?: string[]
}

interface RideRequestModalProps {
  match: MatchResult | null
  isOpen: boolean
  onClose: () => void
  onSubmitted?: () => Promise<void> | void
  riderPreferencesSnapshot?: unknown
  riderStart?: { lat: number; lng: number } | null
  riderEnd?: { lat: number; lng: number } | null
}

export function RideRequestModal({
  match,
  isOpen,
  onClose,
  onSubmitted,
  riderPreferencesSnapshot,
  riderStart,
  riderEnd,
}: RideRequestModalProps) {
  const [message, setMessage] = useState("")
  const [passengerCount, setPassengerCount] = useState(1)
  const [needsStorage, setNeedsStorage] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (!match) return
    const seatsLeft = Math.max(0, match.trip.seats_left ?? match.trip.seats ?? 1)
    if (seatsLeft <= 0) {
      setError("This trip is full.")
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      const res = await authedFetch("/api/ride-requests", {
        method: "POST",
        body: JSON.stringify({
          trip_id: match.trip.id,
          passenger_count: passengerCount,
          requested_seats: passengerCount,
          needs_storage: needsStorage,
          needs_luggage: needsStorage,
          message: message.trim() || null,
          rider_preferences_snapshot: riderPreferencesSnapshot ?? undefined,
          rider_start_lat: riderStart?.lat,
          rider_start_lng: riderStart?.lng,
          rider_end_lat: riderEnd?.lat,
          rider_end_lng: riderEnd?.lng,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to send request")
      }

      await onSubmitted?.()
      setIsSuccess(true)
      setTimeout(() => {
        setMessage("")
        setPassengerCount(1)
        setNeedsStorage(false)
        setError(null)
        setIsSuccess(false)
        onClose()
      }, 1600)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send request")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!match) return null

  const departureTimeLabel = match.trip.departure_time
    ? new Date(match.trip.departure_time).toLocaleString()
    : "Time TBD"
  const driverName = match.trip.driver_name ?? "Driver"
  const pickupLabel = match.trip.start_label ?? "Start"
  const destinationLabel = match.trip.end_label ?? "Destination"
  const seats = Math.max(0, match.trip.seats_left ?? match.trip.seats ?? 1)
  const preferenceFit = typeof match.trip.preference_match_percent === "number" ? match.trip.preference_match_percent : null

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        {isSuccess ? (
          <div className="flex flex-col items-center justify-center py-8">
            <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
              <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">Request Sent!</h3>
            <p className="text-muted-foreground text-center text-sm">
              The driver will review your request and respond soon.
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Request Ride</DialogTitle>
              <DialogDescription>
                Send a request to join this trip. The driver will review and confirm.
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4 py-4">
              {/* Driver Info */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <User className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium text-foreground">{driverName}</p>
                  <p className="text-sm text-muted-foreground">Trip owner</p>
                </div>
              </div>

              {/* Route Summary */}
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{pickupLabel}</p>
                    <p className="text-xs text-muted-foreground">Pickup area</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Navigation className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{destinationLabel}</p>
                    <p className="text-xs text-muted-foreground">Destination</p>
                  </div>
                </div>
              </div>

              {/* Time & Cost */}
              <div className="flex flex-wrap gap-4 p-3 rounded-lg bg-muted">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-foreground">{departureTimeLabel}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-foreground">
                    {seats} seat{seats !== 1 ? "s" : ""} left
                  </span>
                </div>
                {preferenceFit !== null && (
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-foreground">{preferenceFit}% preference fit</span>
                  </div>
                )}
              </div>

              {match.summary && (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm text-foreground">
                  {match.summary}
                </div>
              )}

              {Array.isArray(match.hard_requirements_met) && match.hard_requirements_met.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {match.hard_requirements_met.map((item) => (
                    <span key={item} className="rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
                      {item}
                    </span>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="passengerCount">Passenger count</Label>
                <input
                  id="passengerCount"
                  type="number"
                  min={1}
                  max={Math.max(1, seats)}
                  value={passengerCount}
                  onChange={(e) => setPassengerCount(Math.max(1, Math.min(Math.max(1, seats), Number(e.target.value) || 1)))}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="needsStorage">Needs storage space</Label>
                  <p className="text-xs text-muted-foreground">Let the driver know you need extra storage.</p>
                </div>
                <Switch id="needsStorage" checked={needsStorage} onCheckedChange={setNeedsStorage} />
              </div>

              {/* Optional Message */}
              <div className="space-y-2">
                <Label htmlFor="message">Message (optional)</Label>
                <Textarea
                  id="message"
                  placeholder="Introduce yourself or mention your exact pickup point..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={3}
                />
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>

            <DialogFooter className="flex gap-2 sm:gap-0">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={isSubmitting || seats <= 0}>
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Sending...
                  </span>
                ) : (
                  seats <= 0 ? "Full" : "Send Request"
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
