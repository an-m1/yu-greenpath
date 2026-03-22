"use client"

import { useEffect, useState } from "react"
import { User, Mail, Shield, Car, Star, Upload, CheckCircle, AlertCircle, Save, Route as RouteIcon, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { safeGetBrowserSession } from "@/lib/browser-session"
import { createSupabaseBrowserClient } from "@/lib/supabaseClient"
import { authedFetch } from "@/lib/authedFetch"
import { RidePreferencesPanel, defaultPreferences, type RidePreferences } from "@/components/ride-preferences"

export default function ProfilePage() {
  const [isLoading, setIsLoading] = useState(true)
  const [email, setEmail] = useState("")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [role, setRole] = useState<"rider" | "driver" | "both" | "">("")
  const [initials, setInitials] = useState("U")
  const [verified, setVerified] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showSaveSuccess, setShowSaveSuccess] = useState(false)

  // Vehicle info
  const [vehicleMake, setVehicleMake] = useState("")
  const [vehicleModel, setVehicleModel] = useState("")
  const [vehicleYear, setVehicleYear] = useState("")
  const [vehicleColor, setVehicleColor] = useState("")
  const [licensePlate, setLicensePlate] = useState("")
  const [riderPrefs, setRiderPrefs] = useState<RidePreferences>(defaultPreferences)
  const [driverPrefs, setDriverPrefs] = useState<RidePreferences>(defaultPreferences)
  const [prefsLoading, setPrefsLoading] = useState(true)
  const [autoAcceptDefault, setAutoAcceptDefault] = useState(false)
  const [driverVerificationStatus, setDriverVerificationStatus] = useState<"none" | "pending" | "verified" | "rejected">("none")
  const [verificationSkipped, setVerificationSkipped] = useState(false)
  const [savedRoutes, setSavedRoutes] = useState<
    Array<{ id: string; label: string; start_label?: string | null; end_label?: string | null }>
  >([])
  const [routesLoading, setRoutesLoading] = useState(true)
  const [preferenceView, setPreferenceView] = useState<"rider" | "driver">("rider")

  useEffect(() => {
    const loadProfile = async () => {
      const supabase = createSupabaseBrowserClient()
      const session = await safeGetBrowserSession(supabase, { silent: true })
      const user = session?.user
      if (!user) {
        setIsLoading(false)
        return
      }

      const fullName = (user.user_metadata?.full_name as string | undefined) ?? ""
      setName(fullName)
      setPhone((user.user_metadata?.phone as string | undefined) ?? "")
      const userRole = user.user_metadata?.role
      setRole(userRole === "rider" || userRole === "driver" || userRole === "both" ? userRole : "")
      setEmail(user.email ?? "")
      setVerified(Boolean(user.email_confirmed_at))

      const initialsFromName =
        fullName
          .split(" ")
          .filter(Boolean)
          .map((n) => n[0])
          .join("")
          .slice(0, 2) || "U"
      setInitials(initialsFromName.toUpperCase())
      setIsLoading(false)
    }

    loadProfile()
  }, [])

  useEffect(() => {
    const loadPrefs = async () => {
      try {
        const res = await authedFetch("/api/profile")
        const data = await res.json().catch(() => ({}))
        if (data?.ok && data.profile) {
          if (data.profile.rider_preferences) setRiderPrefs({ ...defaultPreferences, ...data.profile.rider_preferences })
          if (data.profile.driver_preferences) setDriverPrefs({ ...defaultPreferences, ...data.profile.driver_preferences })
          if (typeof data.profile.auto_accept_default === "boolean") setAutoAcceptDefault(data.profile.auto_accept_default)
          if (data.profile.driver_verification_status) setDriverVerificationStatus(data.profile.driver_verification_status)
          setVerificationSkipped(Boolean(data.profile.onboarding_driver_verification_skipped))
          if (data.profile.vehicle_make) setVehicleMake(data.profile.vehicle_make)
          if (data.profile.vehicle_model) setVehicleModel(data.profile.vehicle_model)
          if (data.profile.vehicle_year) setVehicleYear(data.profile.vehicle_year)
          if (data.profile.vehicle_color) setVehicleColor(data.profile.vehicle_color)
          if (data.profile.license_plate) setLicensePlate(data.profile.license_plate)
        }
      } catch {
        // profiles table may not exist yet
      } finally {
        setPrefsLoading(false)
      }
    }
    void loadPrefs()
  }, [])

  useEffect(() => {
    const loadSavedRoutes = async () => {
      try {
        const res = await authedFetch("/api/saved-routes")
        const data = await res.json().catch(() => ({}))
        if (res.ok && Array.isArray(data?.routes)) {
          setSavedRoutes(
            data.routes.map((route: { id: string; label?: string; start_label?: string | null; end_label?: string | null }) => ({
              id: route.id,
              label: route.label ?? "Saved route",
              start_label: route.start_label ?? null,
              end_label: route.end_label ?? null,
            }))
          )
        }
      } catch {
        // ignore
      } finally {
        setRoutesLoading(false)
      }
    }
    void loadSavedRoutes()
  }, [])

  useEffect(() => {
    if (role === "driver") {
      setPreferenceView("driver")
    } else {
      setPreferenceView("rider")
    }
  }, [role])

  const handleSavePreferences = async () => {
    setIsSaving(true)
    try {
      const res = await authedFetch("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          rider_preferences: riderPrefs,
          driver_preferences: driverPrefs,
          auto_accept_default: autoAcceptDefault,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) throw new Error(data?.error || "Failed to save preferences")
      setShowSaveSuccess(true)
      setTimeout(() => setShowSaveSuccess(false), 3000)
    } catch {
      setShowSaveSuccess(false)
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          <Card className="border-border shadow-sm">
            <CardContent className="py-12 text-sm text-muted-foreground">Loading profile…</CardContent>
          </Card>
        </div>
      </div>
    )
  }

  const handleSaveProfile = async () => {
    setIsSaving(true)
    try {
      const supabase = createSupabaseBrowserClient()
      await supabase.auth.updateUser({
        data: {
          full_name: name.trim(),
          phone: phone.trim() || null,
          role: role || null,
        },
      })

      await authedFetch("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          vehicle_make: vehicleMake,
          vehicle_model: vehicleModel,
          vehicle_year: vehicleYear,
          vehicle_color: vehicleColor,
          license_plate: licensePlate,
        }),
      })

      setShowSaveSuccess(true)
      setTimeout(() => setShowSaveSuccess(false), 3000)
    } finally {
      setIsSaving(false)
    }
  }

  const handleUploadLicense = () => {
    // TODO: Implement file upload for driver's license
    console.log("[v0] Upload driver's license")
  }

  const handleDeleteSavedRoute = async (id: string) => {
    try {
      const res = await authedFetch(`/api/saved-routes?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) throw new Error(data?.error || "Failed to delete route")
      setSavedRoutes((current) => current.filter((route) => route.id !== id))
    } catch {
      // ignore
    }
  }

  const showRiderPreferences = role === "rider" || role === "both" || role === ""
  const showDriverPreferences = role === "driver" || role === "both"
  const showDriverTab = role === "driver" || role === "both"

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Profile</h1>
          <p className="text-muted-foreground">
            Manage your account and verification status
          </p>
        </div>

        {/* Profile Card */}
        <Card className="mb-6 border-border shadow-sm">
          <CardHeader>
            <div className="flex items-start gap-4">
              <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-2xl font-bold text-primary">
                  {initials}
                </span>
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <CardTitle className="text-xl">{name || "Your Profile"}</CardTitle>
                  {verified && (
                    <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Verified
                    </Badge>
                  )}
                </div>
                <CardDescription className="flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  {email || "Not signed in"}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Account role</p>
                <p className="mt-1 text-sm font-medium capitalize text-foreground">{role || "Not set"}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Driver verification</p>
                <p className="mt-1 text-sm font-medium capitalize text-foreground">
                  {driverVerificationStatus === "pending" ? "Pending review" : driverVerificationStatus}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Saved routes</p>
                <p className="mt-1 text-sm font-medium text-foreground">{savedRoutes.length}</p>
              </div>
            </div>

            {/* Rating Summary */}
            <div className="flex items-center gap-6 p-4 rounded-lg bg-muted">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                  <span className="text-lg font-semibold text-foreground">4.7</span>
                </div>
                <span className="text-sm text-muted-foreground">rating</span>
              </div>
              <div className="h-8 w-px bg-border" />
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold text-foreground">0</span>
                <span className="text-sm text-muted-foreground">trips completed</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-4">
              <div className="p-3 rounded-lg border border-border">
                <p className="text-sm text-muted-foreground">Trips as Driver</p>
                <p className="text-xl font-semibold text-foreground">0</p>
              </div>
              <div className="p-3 rounded-lg border border-border">
                <p className="text-sm text-muted-foreground">Trips as Rider</p>
                <p className="text-xl font-semibold text-foreground">0</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs for different settings */}
        <Tabs defaultValue="personal" className="space-y-6">
          <TabsList className={`grid w-full ${showDriverTab ? "grid-cols-3" : "grid-cols-2"}`}>
            <TabsTrigger value="personal">Personal Info</TabsTrigger>
            <TabsTrigger value="preferences">Ride preferences</TabsTrigger>
            {showDriverTab && <TabsTrigger value="driver">Driver</TabsTrigger>}
          </TabsList>

          {/* Personal Info Tab */}
          <TabsContent value="personal">
            <Card className="border-border shadow-sm">
              <CardHeader>
                <CardTitle className="text-lg">Personal Information</CardTitle>
                <CardDescription>
                  Update your profile details
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="pl-10"
                      disabled={isLoading}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">York Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      value={email}
                      disabled
                      className="pl-10 bg-muted"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Email cannot be changed. Contact support if needed.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={isLoading}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="role">Role</Label>
                  <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
                    <SelectTrigger id="role">
                      <SelectValue placeholder="Select rider/driver/both" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rider">Rider</SelectItem>
                      <SelectItem value="driver">Driver</SelectItem>
                      <SelectItem value="both">Both</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
              <CardFooter className="flex justify-between">
                {showSaveSuccess && (
                  <span className="text-sm text-green-600 flex items-center gap-1">
                    <CheckCircle className="h-4 w-4" />
                    Changes saved
                  </span>
                )}
                {!showSaveSuccess && <span />}
                <Button onClick={handleSaveProfile} disabled={isSaving}>
                  {isSaving ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      Saving...
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Save className="h-4 w-4" />
                      Save Profile
                    </span>
                  )}
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>

          <TabsContent value="preferences">
            <div className="space-y-6">
              {(showRiderPreferences || showDriverPreferences) && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Preference defaults</CardTitle>
                    <CardDescription>
                      Keep profile defaults concise. Open only the rider or driver set you want to edit.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {showRiderPreferences && showDriverPreferences && (
                      <div className="inline-flex rounded-full border bg-muted/40 p-1">
                        <button
                          type="button"
                          onClick={() => setPreferenceView("rider")}
                          className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                            preferenceView === "rider" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
                          }`}
                        >
                          Rider
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreferenceView("driver")}
                          className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                            preferenceView === "driver" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
                          }`}
                        >
                          Driver
                        </button>
                      </div>
                    )}

                    {prefsLoading ? (
                      <p className="text-sm text-muted-foreground">Loading…</p>
                    ) : (
                      <>
                        {showRiderPreferences && preferenceView === "rider" && (
                          <div className="space-y-3">
                            <div>
                              <p className="text-sm font-medium text-foreground">Rider defaults</p>
                              <p className="text-xs text-muted-foreground">
                                Used automatically when you search for rides in Schedule or Live.
                              </p>
                            </div>
                            <RidePreferencesPanel mode="rider" preferences={riderPrefs} onChange={setRiderPrefs} />
                          </div>
                        )}

                        {showDriverPreferences && preferenceView === "driver" && (
                          <div className="space-y-4">
                            <div>
                              <p className="text-sm font-medium text-foreground">Driver defaults</p>
                              <p className="text-xs text-muted-foreground">
                                Starting point when you post or manage recurring trips.
                              </p>
                            </div>
                            <div className="flex items-center justify-between rounded-lg border border-border p-4">
                              <div>
                                <p className="text-sm font-medium text-foreground">Auto-accept trip requests by default</p>
                                <p className="text-xs text-muted-foreground">
                                  This becomes the default on new trips. You can still change it for a specific post.
                                </p>
                              </div>
                              <Switch checked={autoAcceptDefault} onCheckedChange={setAutoAcceptDefault} />
                            </div>
                            <RidePreferencesPanel mode="driver" preferences={driverPrefs} onChange={setDriverPrefs} />
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Saved routes</CardTitle>
                  <CardDescription>Reuse common commutes across Find a Ride and Post a Trip.</CardDescription>
                </CardHeader>
                <CardContent>
                  {routesLoading ? (
                    <p className="text-sm text-muted-foreground">Loading routes…</p>
                  ) : savedRoutes.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No saved routes yet. Save one from Find a Ride or Post a Trip after plotting a route.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {savedRoutes.map((route) => (
                        <div key={route.id} className="flex items-center justify-between rounded-lg border border-border p-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <RouteIcon className="h-4 w-4 text-muted-foreground" />
                              <p className="text-sm font-medium text-foreground">{route.label}</p>
                            </div>
                            <p className="truncate text-xs text-muted-foreground">
                              {route.start_label ?? "Start"} to {route.end_label ?? "Destination"}
                            </p>
                          </div>
                          <Button variant="ghost" size="icon" onClick={() => void handleDeleteSavedRoute(route.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              <div className="flex justify-end">
                <Button onClick={() => void handleSavePreferences()} disabled={isSaving || prefsLoading}>
                  Save preferences
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* Driver Verification Tab */}
          {showDriverTab && (
          <TabsContent value="driver">
            <div className="space-y-6">
              {/* Verification Status */}
              <Card className="border-border shadow-sm">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">Driver Verification</CardTitle>
                      <CardDescription>
                        Verify your identity to post trips as a driver
                      </CardDescription>
                    </div>
                    {driverVerificationStatus === "verified" ? (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Verified
                      </Badge>
                    ) : driverVerificationStatus === "pending" ? (
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                        <AlertCircle className="h-3 w-3 mr-1" />
                        Pending Review
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                        <AlertCircle className="h-3 w-3 mr-1" />
                        Not Verified
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                    {driverVerificationStatus === "verified"
                      ? "You are verified to drive on Green Path."
                      : driverVerificationStatus === "pending"
                        ? "Your verification was submitted and is awaiting review."
                        : verificationSkipped
                          ? "You skipped verification during onboarding. You can finish it any time."
                          : "Verification helps riders trust recurring commuter matches and may be required before posting."}
                  </div>
                  <div className="p-4 rounded-lg border-2 border-dashed border-border hover:border-primary/50 transition-colors cursor-pointer" onClick={handleUploadLicense}>
                    <div className="flex flex-col items-center justify-center py-6">
                      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-3">
                        <Upload className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <p className="font-medium text-foreground mb-1">Upload Driver&apos;s License</p>
                      <p className="text-sm text-muted-foreground text-center">
                        Click or drag to upload a photo of your valid driver&apos;s license
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-3">
                    Your license will be reviewed within 24-48 hours. We only verify that you have a valid license.
                  </p>
                </CardContent>
              </Card>

              {/* Vehicle Information */}
              <Card className="border-border shadow-sm">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Car className="h-5 w-5" />
                    Vehicle Information
                  </CardTitle>
                  <CardDescription>
                    Optional: Add your vehicle details for rider reference
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="make">Make</Label>
                      <Input
                        id="make"
                        placeholder="e.g., Toyota"
                        value={vehicleMake}
                        onChange={(e) => setVehicleMake(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="model">Model</Label>
                      <Input
                        id="model"
                        placeholder="e.g., Camry"
                        value={vehicleModel}
                        onChange={(e) => setVehicleModel(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="year">Year</Label>
                      <Input
                        id="year"
                        placeholder="e.g., 2020"
                        value={vehicleYear}
                        onChange={(e) => setVehicleYear(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="color">Color</Label>
                      <Input
                        id="color"
                        placeholder="e.g., Silver"
                        value={vehicleColor}
                        onChange={(e) => setVehicleColor(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="plate">License Plate (optional)</Label>
                    <Input
                      id="plate"
                      placeholder="e.g., ABC 123"
                      value={licensePlate}
                      onChange={(e) => setLicensePlate(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      This is only shared with confirmed riders
                    </p>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button onClick={handleSaveProfile} disabled={isSaving} className="w-full">
                    {isSaving ? (
                      <span className="flex items-center gap-2">
                        <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                        Saving...
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Save className="h-4 w-4" />
                        Save Vehicle Info
                      </span>
                    )}
                  </Button>
                </CardFooter>
              </Card>

              {/* Safety Notice */}
              <div className="flex items-start gap-3 p-4 rounded-lg bg-muted">
                <Shield className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium text-foreground mb-1">Your Safety Matters</p>
                  <p className="text-sm text-muted-foreground">
                    Driver verification helps ensure all drivers on Green Path are properly licensed. 
                    Your personal documents are stored securely and never shared with other users.
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  )
}
