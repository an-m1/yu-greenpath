"use client"

import React from "react"

import { useState } from "react"
import {
  Volume2,
  VolumeX,
  MessageCircle,
  MessageSquareOff,
  Thermometer,
  Wind,
  Luggage,
  Accessibility,
  ShieldCheck,
  ChevronDown,
  Languages,
  Car,
  Route,
  Clock,
  Cigarette,
  Dog,
  Music,
  Sparkles,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"

// --- Preference Types ---

export interface RidePreferences {
  // Route & logistics
  maxDetourKm: number
  timeFlexibilityMin: number
  // Sensory & comfort
  noiseLevelPreference: number // 0 = silent, 100 = loud music ok
  musicOk: boolean
  scentFree: boolean
  temperaturePreference: number // 0 = cold, 100 = warm
  // Vehicle & space
  luggageSpace: "none" | "small" | "medium" | "large"
  vehicleSize: "compact" | "sedan" | "suv" | "van"
  // Communication style
  conversationLevel: number // 0 = silent, 100 = very chatty
  // Language
  languages: string[]
  // Rules
  smokingOk: boolean
  petsOk: boolean
  // Accessibility (opt-in)
  wheelchairAccessible: boolean
  mobilityAidSpace: boolean
  // Safety & trust
  verifiedOnly: boolean
  sameGenderPreference: boolean
  // New MVP hard/soft preference model (kept alongside existing fields)
  quietRide: "prefer" | "neutral" | "avoid"
  conversation: "prefer" | "neutral" | "avoid"
  music: "prefer" | "neutral" | "avoid"
  sameProgram: "prefer" | "neutral"
  requireDriverGender: "female" | "male" | "nonbinary" | null
  requireAccessibility: boolean
  requirePetsAllowed: boolean
  genderOnly: "female" | "male" | "nonbinary" | null
  gender: "female" | "male" | "nonbinary" | "prefer_not"
  program: string
}

export const defaultPreferences: RidePreferences = {
  maxDetourKm: 5,
  timeFlexibilityMin: 15,
  noiseLevelPreference: 50,
  musicOk: true,
  scentFree: false,
  temperaturePreference: 50,
  luggageSpace: "small",
  vehicleSize: "sedan",
  conversationLevel: 50,
  languages: ["English"],
  smokingOk: false,
  petsOk: false,
  wheelchairAccessible: false,
  mobilityAidSpace: false,
  verifiedOnly: true,
  sameGenderPreference: false,
  quietRide: "neutral",
  conversation: "neutral",
  music: "neutral",
  sameProgram: "neutral",
  requireDriverGender: null,
  requireAccessibility: false,
  requirePetsAllowed: false,
  genderOnly: null,
  gender: "prefer_not",
  program: "",
}

// --- Chip Toggle ---

function ChipToggle({
  label,
  selected,
  onToggle,
  icon,
}: {
  label: string
  selected: boolean
  onToggle: () => void
  icon?: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-all border",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        selected
          ? "bg-primary text-primary-foreground border-primary shadow-sm"
          : "bg-card text-foreground border-border hover:bg-accent hover:text-accent-foreground"
      )}
    >
      {icon}
      {label}
    </button>
  )
}

// --- Spectrum Slider ---

function SpectrumSlider({
  label,
  leftLabel,
  rightLabel,
  leftIcon,
  rightIcon,
  value,
  onChange,
}: {
  label: string
  leftLabel: string
  rightLabel: string
  leftIcon: React.ReactNode
  rightIcon: React.ReactNode
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className="space-y-3">
      <Label className="text-sm font-medium text-foreground">{label}</Label>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 text-muted-foreground shrink-0 w-20">
          {leftIcon}
          <span className="text-xs">{leftLabel}</span>
        </div>
        <Slider
          value={[value]}
          onValueChange={([v]) => onChange(v)}
          min={0}
          max={100}
          step={1}
          className="flex-1"
        />
        <div className="flex items-center gap-1.5 text-muted-foreground shrink-0 w-20 justify-end">
          <span className="text-xs">{rightLabel}</span>
          {rightIcon}
        </div>
      </div>
    </div>
  )
}

// --- Expandable Section ---

function PreferenceSection({
  title,
  icon,
  defaultOpen = false,
  children,
}: {
  title: string
  icon: React.ReactNode
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex w-full items-center justify-between rounded-xl bg-muted/50 px-4 py-3 transition-colors hover:bg-muted group">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {icon}
          </div>
          <span className="text-sm font-semibold text-foreground">{title}</span>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-4 pb-2 px-1">
        <div className="space-y-5">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

// --- Main Component ---

export function RidePreferencesPanel({
  mode,
  preferences,
  onChange,
}: {
  mode: "driver" | "rider"
  preferences: RidePreferences
  onChange: (prefs: RidePreferences) => void
}) {
  const update = (partial: Partial<RidePreferences>) => {
    onChange({ ...preferences, ...partial })
  }

  const toggleLanguage = (lang: string) => {
    const current = preferences.languages
    if (current.includes(lang)) {
      if (current.length > 1) {
        update({ languages: current.filter((l) => l !== lang) })
      }
    } else {
      update({ languages: [...current, lang] })
    }
  }

  const toggleLuggage = (size: RidePreferences["luggageSpace"]) => {
    update({ luggageSpace: size })
  }

  const toggleVehicleSize = (size: RidePreferences["vehicleSize"]) => {
    update({ vehicleSize: size })
  }

  return (
    <Card className="border-border shadow-sm overflow-hidden">
      <CardHeader className="bg-muted/30 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-lg">Ride Preferences</CardTitle>
            <p className="text-sm text-muted-foreground mt-0.5">
              {mode === "driver"
                ? "Set preferences for riders joining your trip"
                : "Tell us what makes you comfortable"}
            </p>
            <p className="text-xs text-amber-700 mt-1">
              Selecting more preferences can reduce your match chances.
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-5 space-y-3">
        {/* Route & Logistics */}
        <PreferenceSection
          title="Route & Logistics"
          icon={<Route className="h-4 w-4" />}
          defaultOpen={true}
        >
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">
              {mode === "driver" ? "Max detour you'd take" : "Max detour you'd accept"}
            </Label>
            <div className="flex items-center gap-4">
              <Slider
                value={[preferences.maxDetourKm]}
                onValueChange={([v]) => update({ maxDetourKm: v })}
                min={0}
                max={20}
                step={0.5}
                className="flex-1"
              />
              <span className="text-sm font-medium text-foreground w-16 text-right tabular-nums">
                {preferences.maxDetourKm} km
              </span>
            </div>
          </div>
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">Time flexibility</Label>
            <div className="flex items-center gap-4">
              <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
              <Slider
                value={[preferences.timeFlexibilityMin]}
                onValueChange={([v]) => update({ timeFlexibilityMin: v })}
                min={0}
                max={60}
                step={5}
                className="flex-1"
              />
              <span className="text-sm font-medium text-foreground w-16 text-right tabular-nums">
                {preferences.timeFlexibilityMin} min
              </span>
            </div>
          </div>
        </PreferenceSection>

        {/* Sensory & Comfort */}
        <PreferenceSection
          title="Sensory & Comfort"
          icon={<Thermometer className="h-4 w-4" />}
        >
          <SpectrumSlider
            label="Noise level"
            leftLabel="Quiet"
            rightLabel="Loud OK"
            leftIcon={<VolumeX className="h-3.5 w-3.5" />}
            rightIcon={<Volume2 className="h-3.5 w-3.5" />}
            value={preferences.noiseLevelPreference}
            onChange={(v) => update({ noiseLevelPreference: v })}
          />
          <SpectrumSlider
            label="Temperature"
            leftLabel="Cool"
            rightLabel="Warm"
            leftIcon={<Wind className="h-3.5 w-3.5" />}
            rightIcon={<Thermometer className="h-3.5 w-3.5" />}
            value={preferences.temperaturePreference}
            onChange={(v) => update({ temperaturePreference: v })}
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Music className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="music-ok" className="text-sm cursor-pointer">
                Music is okay
              </Label>
            </div>
            <Switch
              id="music-ok"
              checked={preferences.musicOk}
              onCheckedChange={(checked) => update({ musicOk: checked })}
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wind className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="scent-free" className="text-sm cursor-pointer">
                Scent-free preferred
              </Label>
            </div>
            <Switch
              id="scent-free"
              checked={preferences.scentFree}
              onCheckedChange={(checked) => update({ scentFree: checked })}
            />
          </div>
        </PreferenceSection>

        {/* Vehicle & Space */}
        <PreferenceSection
          title="Vehicle & Space"
          icon={<Car className="h-4 w-4" />}
        >
          {mode === "driver" ? (
            <div className="space-y-3">
              <Label className="text-sm font-medium text-foreground">Your vehicle size</Label>
              <div className="flex flex-wrap gap-2">
                {(["compact", "sedan", "suv", "van"] as const).map((size) => (
                  <ChipToggle
                    key={size}
                    label={size.charAt(0).toUpperCase() + size.slice(1)}
                    selected={preferences.vehicleSize === size}
                    onToggle={() => toggleVehicleSize(size)}
                    icon={<Car className="h-3.5 w-3.5" />}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <Label className="text-sm font-medium text-foreground">Preferred vehicle size</Label>
              <div className="flex flex-wrap gap-2">
                {(["compact", "sedan", "suv", "van"] as const).map((size) => (
                  <ChipToggle
                    key={size}
                    label={size.charAt(0).toUpperCase() + size.slice(1)}
                    selected={preferences.vehicleSize === size}
                    onToggle={() => toggleVehicleSize(size)}
                    icon={<Car className="h-3.5 w-3.5" />}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">
              {mode === "driver" ? "Luggage space available" : "Luggage space needed"}
            </Label>
            <div className="flex flex-wrap gap-2">
              {(["none", "small", "medium", "large"] as const).map((size) => (
                <ChipToggle
                  key={size}
                  label={size.charAt(0).toUpperCase() + size.slice(1)}
                  selected={preferences.luggageSpace === size}
                  onToggle={() => toggleLuggage(size)}
                  icon={<Luggage className="h-3.5 w-3.5" />}
                />
              ))}
            </div>
          </div>
        </PreferenceSection>

        {/* Communication Style */}
        <PreferenceSection
          title="Communication Style"
          icon={<MessageCircle className="h-4 w-4" />}
        >
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">Quiet ride</Label>
            <div className="flex flex-wrap gap-2">
              {(["prefer", "neutral", "avoid"] as const).map((v) => (
                <ChipToggle
                  key={`quiet-${v}`}
                  label={v.charAt(0).toUpperCase() + v.slice(1)}
                  selected={preferences.quietRide === v}
                  onToggle={() => update({ quietRide: v })}
                />
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">Conversation</Label>
            <div className="flex flex-wrap gap-2">
              {(["prefer", "neutral", "avoid"] as const).map((v) => (
                <ChipToggle
                  key={`conversation-${v}`}
                  label={v.charAt(0).toUpperCase() + v.slice(1)}
                  selected={preferences.conversation === v}
                  onToggle={() => update({ conversation: v })}
                />
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">Music</Label>
            <div className="flex flex-wrap gap-2">
              {(["prefer", "neutral", "avoid"] as const).map((v) => (
                <ChipToggle
                  key={`music-${v}`}
                  label={v.charAt(0).toUpperCase() + v.slice(1)}
                  selected={preferences.music === v}
                  onToggle={() => update({ music: v })}
                />
              ))}
            </div>
          </div>
          <SpectrumSlider
            label="Conversation level"
            leftLabel="Silent"
            rightLabel="Chatty"
            leftIcon={<MessageSquareOff className="h-3.5 w-3.5" />}
            rightIcon={<MessageCircle className="h-3.5 w-3.5" />}
            value={preferences.conversationLevel}
            onChange={(v) => update({ conversationLevel: v })}
          />
        </PreferenceSection>

        {/* Language */}
        <PreferenceSection
          title="Language"
          icon={<Languages className="h-4 w-4" />}
        >
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">Languages spoken</Label>
            <div className="flex flex-wrap gap-2">
              {[
                "English",
                "French",
                "Mandarin",
                "Cantonese",
                "Hindi",
                "Urdu",
                "Punjabi",
                "Arabic",
                "Spanish",
                "Korean",
                "Tamil",
                "Tagalog",
              ].map((lang) => (
                <ChipToggle
                  key={lang}
                  label={lang}
                  selected={preferences.languages.includes(lang)}
                  onToggle={() => toggleLanguage(lang)}
                />
              ))}
            </div>
          </div>
        </PreferenceSection>

        {/* Rules */}
        <PreferenceSection
          title="Vehicle Rules"
          icon={<Cigarette className="h-4 w-4" />}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cigarette className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="smoking-ok" className="text-sm cursor-pointer">
                {mode === "driver" ? "Smoking allowed in vehicle" : "Okay with smoking"}
              </Label>
            </div>
            <Switch
              id="smoking-ok"
              checked={preferences.smokingOk}
              onCheckedChange={(checked) => update({ smokingOk: checked })}
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Dog className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="pets-ok" className="text-sm cursor-pointer">
                {mode === "driver" ? "Pets welcome" : "Okay with pets"}
              </Label>
            </div>
            <Switch
              id="pets-ok"
              checked={preferences.petsOk}
              onCheckedChange={(checked) => update({ petsOk: checked })}
            />
          </div>
        </PreferenceSection>

        {/* Accessibility */}
        <PreferenceSection
          title="Accessibility & Comfort"
          icon={<Accessibility className="h-4 w-4" />}
        >
          <p className="text-xs text-muted-foreground -mt-2">
            These are entirely optional. Share only what helps make your ride more comfortable.
          </p>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Accessibility className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="wheelchair" className="text-sm cursor-pointer">
                {mode === "driver"
                  ? "Vehicle is wheelchair accessible"
                  : "Wheelchair accessible needed"}
              </Label>
            </div>
            <Switch
              id="wheelchair"
              checked={preferences.wheelchairAccessible}
              onCheckedChange={(checked) =>
                update({ wheelchairAccessible: checked })
              }
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Car className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="mobility-aid" className="text-sm cursor-pointer">
                {mode === "driver"
                  ? "Space for mobility aids"
                  : "Need space for mobility aid"}
              </Label>
            </div>
            <Switch
              id="mobility-aid"
              checked={preferences.mobilityAidSpace}
              onCheckedChange={(checked) =>
                update({ mobilityAidSpace: checked })
              }
            />
          </div>
        </PreferenceSection>

        {/* Safety & Trust */}
        <PreferenceSection
          title="Safety & Trust"
          icon={<ShieldCheck className="h-4 w-4" />}
        >
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">Your profile gender (optional)</Label>
            <div className="flex flex-wrap gap-2">
              {(["female", "male", "nonbinary", "prefer_not"] as const).map((g) => (
                <ChipToggle
                  key={`gender-${g}`}
                  label={g === "prefer_not" ? "Prefer not" : g.charAt(0).toUpperCase() + g.slice(1)}
                  selected={preferences.gender === g}
                  onToggle={() => update({ gender: g })}
                />
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="program" className="text-sm font-medium text-foreground">
              Program (optional)
            </Label>
            <input
              id="program"
              className="w-full rounded-md border px-3 py-2 text-sm"
              placeholder="e.g., Lassonde"
              value={preferences.program}
              onChange={(e) => update({ program: e.target.value })}
            />
          </div>
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">
              {mode === "driver" ? "Driver rule: gender-only" : "Rider requirement: driver gender"}
            </Label>
            <div className="flex flex-wrap gap-2">
              {(mode === "driver"
                ? ([null, "female", "male", "nonbinary"] as const)
                : ([null, "female", "male", "nonbinary"] as const)
              ).map((g) => (
                <ChipToggle
                  key={`gender-constraint-${String(g)}`}
                  label={g === null ? "Any" : g.charAt(0).toUpperCase() + g.slice(1)}
                  selected={mode === "driver" ? preferences.genderOnly === g : preferences.requireDriverGender === g}
                  onToggle={() =>
                    mode === "driver"
                      ? update({ genderOnly: g })
                      : update({ requireDriverGender: g })
                  }
                />
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">Same program preference</Label>
            <div className="flex flex-wrap gap-2">
              {(["neutral", "prefer"] as const).map((v) => (
                <ChipToggle
                  key={`same-program-${v}`}
                  label={v === "prefer" ? "Prefer same" : "Neutral"}
                  selected={preferences.sameProgram === v}
                  onToggle={() => update({ sameProgram: v })}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="verified-only" className="text-sm cursor-pointer">
                Verified York members only
              </Label>
            </div>
            <Switch
              id="verified-only"
              checked={preferences.verifiedOnly}
              onCheckedChange={(checked) => update({ verifiedOnly: checked })}
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              <Label htmlFor="same-gender" className="text-sm cursor-pointer">
                Same gender preference
              </Label>
            </div>
            <Switch
              id="same-gender"
              checked={preferences.sameGenderPreference}
              onCheckedChange={(checked) =>
                update({ sameGenderPreference: checked })
              }
            />
          </div>
          {mode === "rider" && (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Accessibility className="h-4 w-4 text-muted-foreground" />
                  <Label htmlFor="require-accessibility" className="text-sm cursor-pointer">
                    Require accessibility support (hard)
                  </Label>
                </div>
                <Switch
                  id="require-accessibility"
                  checked={preferences.requireAccessibility}
                  onCheckedChange={(checked) => update({ requireAccessibility: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Dog className="h-4 w-4 text-muted-foreground" />
                  <Label htmlFor="require-pets-allowed" className="text-sm cursor-pointer">
                    Require pets allowed (hard)
                  </Label>
                </div>
                <Switch
                  id="require-pets-allowed"
                  checked={preferences.requirePetsAllowed}
                  onCheckedChange={(checked) => update({ requirePetsAllowed: checked })}
                />
              </div>
            </>
          )}
        </PreferenceSection>
      </CardContent>
    </Card>
  )
}
