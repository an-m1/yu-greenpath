"use client";

import { useState } from "react";
import Link from "next/link";
import { Car, ShieldCheck, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authedFetch } from "@/lib/authedFetch";

export default function DriverOnboardingPage() {
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [color, setColor] = useState("");
  const [plate, setPlate] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const saveProfile = async (skipVerification: boolean) => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await authedFetch("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          vehicle_make: make.trim(),
          vehicle_model: model.trim(),
          vehicle_year: year.trim(),
          vehicle_color: color.trim(),
          license_plate: plate.trim(),
          driver_verification_status: skipVerification ? "none" : "pending",
          onboarding_driver_verification_skipped: skipVerification,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) throw new Error(data?.error || "Failed to save");
      window.location.href = "/my-trips";
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-10 max-w-lg">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Car className="h-6 w-6 text-primary" />
            <CardTitle>Driver setup</CardTitle>
          </div>
          <CardDescription>
            Green Path works best when drivers share basic vehicle details. You can complete driver verification later
            in Profile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            This setup reduces repeated input later. Your vehicle details and driver defaults carry into Post a Trip,
            and verification status stays visible in Profile.
          </div>
          <div className="rounded-lg border p-3 flex gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Verification is required before you can post trips once enforcement is enabled. For now you can skip
              and finish later.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="make">Make</Label>
              <Input id="make" value={make} onChange={(e) => setMake(e.target.value)} placeholder="e.g. Toyota" />
            </div>
            <div>
              <Label htmlFor="model">Model</Label>
              <Input id="model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. Corolla" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="year">Year</Label>
              <Input id="year" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2020" />
            </div>
            <div>
              <Label htmlFor="color">Color</Label>
              <Input id="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="plate">License plate</Label>
            <Input id="plate" value={plate} onChange={(e) => setPlate(e.target.value)} />
          </div>

          {msg && <p className="text-sm text-destructive">{msg}</p>}

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button className="flex-1" disabled={saving} onClick={() => void saveProfile(false)}>
              Save & continue
            </Button>
            <Button
              type="button"
              variant="outline"
              className="flex-1 bg-transparent"
              disabled={saving}
              onClick={() => void saveProfile(true)}
            >
              <SkipForward className="h-4 w-4 mr-2" />
              Skip for now
            </Button>
          </div>

          <p className="text-center text-sm text-muted-foreground">
            <Link href="/my-trips" className="underline">
              Go to My Trips
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
