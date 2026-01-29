"use client"

import { useEffect, useState } from "react"
import { User, Mail, Shield, Car, Star, Upload, CheckCircle, AlertCircle, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createSupabaseBrowserClient } from "@/lib/supabaseClient"

export default function ProfilePage() {
  const [mounted, setMounted] = useState(false)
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

  useEffect(() => {
    setMounted(true)
    const loadProfile = async () => {
      const supabase = createSupabaseBrowserClient()
      const { data } = await supabase.auth.getSession()
      const user = data.session?.user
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

  if (!mounted) {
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
    
    const supabase = createSupabaseBrowserClient()
    await supabase.auth.updateUser({
      data: {
        full_name: name.trim(),
        phone: phone.trim() || null,
        role: role || null,
      },
    })
    
    setIsSaving(false)
    setShowSaveSuccess(true)
    
    setTimeout(() => setShowSaveSuccess(false), 3000)
  }

  const handleUploadLicense = () => {
    // TODO: Implement file upload for driver's license
    console.log("[v0] Upload driver's license")
  }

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
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="personal">Personal Info</TabsTrigger>
            <TabsTrigger value="driver">Driver Verification</TabsTrigger>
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

          {/* Driver Verification Tab */}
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
                    {false ? (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Verified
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
                    Driver verification helps ensure all drivers on URideYork are properly licensed. 
                    Your personal documents are stored securely and never shared with other users.
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
