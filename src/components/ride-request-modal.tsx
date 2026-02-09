"use client"

import { useState } from "react"
import { MapPin, Navigation, Clock, Users, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"

interface MatchTrip {
  id: string
  start_label?: string
  end_label?: string
  departure_time?: string | null
  seats?: number
  notes?: string | null
  driver_name?: string
}

interface MatchResult {
  score: number
  trip: MatchTrip
}

interface RideRequestModalProps {
  match: MatchResult | null
  isOpen: boolean
  onClose: () => void
}

export function RideRequestModal({ match, isOpen, onClose }: RideRequestModalProps) {
  const [message, setMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  const handleSubmit = async () => {
    setIsSubmitting(true)
    
    // TODO: Connect to backend API to send ride request
    await new Promise((resolve) => setTimeout(resolve, 1500))
    
    setIsSubmitting(false)
    setIsSuccess(true)
    
    // Reset and close after showing success
    setTimeout(() => {
      setMessage("")
      setIsSuccess(false)
      onClose()
    }, 2000)
  }

  if (!match) return null

  const departureTimeLabel = match.trip.departure_time
    ? new Date(match.trip.departure_time).toLocaleString()
    : "Time TBD"
  const driverName = match.trip.driver_name ?? "Driver"
  const pickupLabel = match.trip.start_label ?? "Start"
  const destinationLabel = match.trip.end_label ?? "Destination"
  const seats = match.trip.seats ?? 1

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
                    {seats} seat{seats !== 1 ? "s" : ""} available
                  </span>
                </div>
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
            </div>

            <DialogFooter className="flex gap-2 sm:gap-0">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Sending...
                  </span>
                ) : (
                  "Send Request"
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
