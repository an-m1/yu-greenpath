"use client";

import React, { useState } from "react";
import {
  MapPin,
  Navigation,
  Calendar,
  Clock,
  Users,
  DollarSign,
  FileText,
  AlertCircle,
  CheckCircle,
} from "lucide-react";

import { authedFetch } from "@/lib/authedFetch";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function PostTripPage() {
  const [startArea, setStartArea] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");
  const [seats, setSeats] = useState("");
  const [costPerRider, setCostPerRider] = useState("");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!startArea.trim()) newErrors.startArea = "Start area is required";
    if (!destination.trim()) newErrors.destination = "Destination is required";
    if (!date) newErrors.date = "Date is required";
    if (!timeFrom) newErrors.timeFrom = "Start time is required";
    if (!timeTo) newErrors.timeTo = "End time is required";
    if (!seats) newErrors.seats = "Number of seats is required";

    // Optional: basic time window check (only if both provided)
    if (timeFrom && timeTo && timeFrom > timeTo) {
      newErrors.timeTo = "End time must be after start time";
    }

    // Optional: cost validation if present
    if (costPerRider && Number(costPerRider) < 0) {
      newErrors.costPerRider = "Cost can’t be negative";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const resetForm = () => {
    setStartArea("");
    setDestination("");
    setDate("");
    setTimeFrom("");
    setTimeTo("");
    setSeats("");
    setCostPerRider("");
    setNotes("");
    setErrors({});
    setMsg(null);
    setIsSuccess(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (!validate()) return;

    setIsSubmitting(true);
    try {
      // 🔥 Combined: submit to backend using authedFetch
      const res = await authedFetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: startArea,
          to: destination,

          // include extra fields (your API can ignore what it doesn't use)
          date,
          timeFrom,
          timeTo,
          seats: Number(seats),
          costPerRider: costPerRider === "" ? null : Number(costPerRider),
          notes,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && (data.ok === undefined || data.ok === true)) {
        setIsSuccess(true);
      } else {
        setMsg(data.error || "Could not create trip.");
      }
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-xl mx-auto">
          <Card className="border-border shadow-sm">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
                <CheckCircle className="h-8 w-8 text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                Trip Posted!
              </h2>
              <p className="text-muted-foreground text-center mb-6 max-w-sm">
                Your trip has been posted successfully. You&apos;ll receive
                notifications when riders request to join.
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
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Post a Trip</h1>
          <p className="text-muted-foreground">
            Share your upcoming trip and offer seats to fellow York members
          </p>
        </div>

        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle>Trip Details</CardTitle>
            <CardDescription>
              Fill in the details of your trip. Riders will see this information when
              searching.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Start Area */}
              <div className="space-y-2">
                <Label htmlFor="startArea">Start Area *</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="startArea"
                    placeholder="e.g., Vaughan Metropolitan Centre"
                    value={startArea}
                    onChange={(e) => setStartArea(e.target.value)}
                    className={`pl-10 ${errors.startArea ? "border-destructive" : ""}`}
                  />
                </div>
                {errors.startArea && (
                  <p className="text-sm text-destructive">{errors.startArea}</p>
                )}
              </div>

              {/* Destination */}
              <div className="space-y-2">
                <Label htmlFor="destination">Destination *</Label>
                <div className="relative">
                  <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="destination"
                    placeholder="e.g., York University (Keele Campus)"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className={`pl-10 ${
                      errors.destination ? "border-destructive" : ""
                    }`}
                  />
                </div>
                {errors.destination && (
                  <p className="text-sm text-destructive">{errors.destination}</p>
                )}
              </div>

              {/* Date */}
              <div className="space-y-2">
                <Label htmlFor="date">Date *</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    id="date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={`pl-10 ${errors.date ? "border-destructive" : ""}`}
                  />
                </div>
                {errors.date && (
                  <p className="text-sm text-destructive">{errors.date}</p>
                )}
              </div>

              {/* Time Window */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="timeFrom">Departure From *</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="timeFrom"
                      type="time"
                      value={timeFrom}
                      onChange={(e) => setTimeFrom(e.target.value)}
                      className={`pl-10 ${
                        errors.timeFrom ? "border-destructive" : ""
                      }`}
                    />
                  </div>
                  {errors.timeFrom && (
                    <p className="text-sm text-destructive">{errors.timeFrom}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="timeTo">Departure To *</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="timeTo"
                      type="time"
                      value={timeTo}
                      onChange={(e) => setTimeTo(e.target.value)}
                      className={`pl-10 ${errors.timeTo ? "border-destructive" : ""}`}
                    />
                  </div>
                  {errors.timeTo && (
                    <p className="text-sm text-destructive">{errors.timeTo}</p>
                  )}
                </div>
              </div>

              {/* Seats */}
              <div className="space-y-2">
                <Label htmlFor="seats">Available Seats *</Label>
                <Select value={seats} onValueChange={setSeats}>
                  <SelectTrigger className={errors.seats ? "border-destructive" : ""}>
                    <Users className="h-4 w-4 text-muted-foreground mr-2" />
                    <SelectValue placeholder="Select number of seats" />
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

              {/* Cost Per Rider */}
              <div className="space-y-2">
                <Label htmlFor="cost">Cost Contribution per Rider (optional)</Label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="cost"
                    type="number"
                    min="0"
                    step="0.50"
                    placeholder="0.00"
                    value={costPerRider}
                    onChange={(e) => setCostPerRider(e.target.value)}
                    className={`pl-10 ${errors.costPerRider ? "border-destructive" : ""}`}
                  />
                </div>
                {errors.costPerRider && (
                  <p className="text-sm text-destructive">{errors.costPerRider}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Leave blank for free rides. Suggested: $3-10 depending on distance.
                </p>
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <Label htmlFor="notes">Additional Notes (optional)</Label>
                <div className="relative">
                  <FileText className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Textarea
                    id="notes"
                    placeholder="e.g., Taking Highway 407, prefer quiet rides, can pick up near subway station..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="pl-10 min-h-[100px]"
                  />
                </div>
              </div>

              {/* API message */}
              {msg && (
                <p className="text-sm text-destructive" role="alert">
                  {msg}
                </p>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Posting Trip...
                  </span>
                ) : (
                  "Post Trip"
                )}
              </Button>
            </form>
          </CardContent>

          <CardFooter>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted w-full">
              <AlertCircle className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-sm text-muted-foreground">
                This platform facilitates matching only. Drivers and riders arrange
                details directly. URideYork is not responsible for payments or ride
                arrangements.
              </p>
            </div>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
