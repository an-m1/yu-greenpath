"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Mail, Lock, ArrowRight, Shield } from "lucide-react";

import { createSupabaseBrowserClient } from "@/lib/supabaseClient";
import { safeGetBrowserSession } from "@/lib/browser-session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function AuthPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"" | "rider" | "driver" | "both">("");

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [isLoading, setIsLoading] = useState(false);

  const [error, setError] = useState<string>("");
  const [msg, setMsg] = useState<string>("");

  const validate = () => {
    setError("");
    setMsg("");

    if (!email.endsWith("@my.yorku.ca") && !email.endsWith("@yorku.ca")) {
      setError("Please use your York University email (@my.yorku.ca or @yorku.ca)");
      return false;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return false;
    }

    if (mode === "signup") {
      if (!fullName.trim()) {
        setError("Full name is required");
        return false;
      }
      if (!role) {
        setError("Please select your role (rider, driver, or both)");
        return false;
      }
    }

    return true;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: phone.trim() || null,
              role,
            },
          },
        });
        if (error) {
          setError(error.message);
        } else {
          setMsg("Signed up! Check your email if confirmation is enabled.");
          const session = await safeGetBrowserSession(supabase, { silent: true });
          if (session && (role === "driver" || role === "both")) {
            window.location.href = "/onboarding/driver";
          }
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setError(error.message);
        } else {
          if (role || fullName.trim() || phone.trim()) {
            await supabase.auth.updateUser({
              data: {
                ...(fullName.trim() ? { full_name: fullName.trim() } : {}),
                ...(phone.trim() ? { phone: phone.trim() } : {}),
                ...(role ? { role } : {}),
              },
            });
          }
          setMsg("Signed in!");
          window.location.href = "/my-trips";
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    setError("");
    setMsg("");
    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signOut();
      if (error) setError(error.message);
      else setMsg("Signed out.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex">
      {/* Left side - Image (hidden on mobile) */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-primary/5">
        <Image
          src="/images/auth-community.jpg"
          alt="York University students community"
          fill
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-primary/60 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-8 text-primary-foreground">
          <h2 className="text-3xl font-bold mb-2 text-balance">Join the York carpool community</h2>
          <p className="text-primary-foreground/90 text-lg">
            Connect with fellow students and staff for safer, greener commutes.
          </p>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="flex-1 flex items-center justify-center p-4 bg-muted/30">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <Link href="/" className="inline-flex items-center gap-2 mb-4">
              <Image
                src="/images/luup-logo-1.png"
                alt="Luup"
                width={120}
                height={48}
                className="h-10 w-auto"
              />
            </Link>
            <h1 className="text-2xl font-bold text-foreground">Welcome to Green Path</h1>
            <p className="text-muted-foreground mt-2">Sign in to start sharing rides</p>
          </div>

          <Card className="border-border shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-xl">Sign In / Sign Up</CardTitle>
              <CardDescription>Use your York University email to continue</CardDescription>
            </CardHeader>

            <CardContent>
              {/* Mode toggle */}
              <div className="flex gap-2 mb-4">
                <Button
                  type="button"
                  variant={mode === "signin" ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => {
                    setMode("signin");
                    setError("");
                    setMsg("");
                  }}
                  disabled={isLoading}
                >
                  Sign In
                </Button>
                <Button
                  type="button"
                  variant={mode === "signup" ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => {
                    setMode("signup");
                    setError("");
                    setMsg("");
                  }}
                  disabled={isLoading}
                >
                  Sign Up
                </Button>
              </div>

              <form
                onSubmit={handleAuth}
                className="space-y-4"
                data-1p-ignore="true"
                data-lpignore="true"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="yourname@my.yorku.ca"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                      required
                      autoComplete="email"
                      data-1p-ignore="true"
                      data-lpignore="true"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Must be a valid @my.yorku.ca or @yorku.ca email
                  </p>
                </div>

                {mode === "signup" ? (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name *</Label>
                      <Input
                        id="fullName"
                        placeholder="Your full name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone (optional)</Label>
                      <Input
                        id="phone"
                        placeholder="(555) 555-5555"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Role *</Label>
                      <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select rider/driver/both" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="rider">Rider</SelectItem>
                          <SelectItem value="driver">Driver</SelectItem>
                          <SelectItem value="both">Both</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                ) : null}

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10"
                      required
                      minLength={8}
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      data-1p-ignore="true"
                      data-lpignore="true"
                    />
                  </div>
                </div>

                {!!error && (
                  <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
                    {error}
                  </div>
                )}

                {!!msg && !error && (
                  <div className="p-3 rounded-lg bg-primary/10 text-foreground text-sm">
                    {msg}
                  </div>
                )}

                <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
                  {isLoading ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      {mode === "signup" ? "Creating account..." : "Signing in..."}
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      {mode === "signup" ? "Create account" : "Continue"}
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleSignOut}
                  disabled={isLoading}
                >
                  Sign Out
                </Button>
              </form>
            </CardContent>

            <CardFooter className="flex flex-col gap-4 pt-0">
              <div className="relative w-full">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">Verification required</span>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted text-sm">
                <Shield className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                <p className="text-muted-foreground">
                  Email verification is required before you can post trips or request rides. This
                  ensures all users are verified York University members.
                </p>
              </div>
            </CardFooter>
          </Card>

          <p className="text-center text-sm text-muted-foreground mt-6">
            By continuing, you agree to Green Path&apos;s{" "}
            <Link href="#" className="text-primary hover:underline">Terms of Service</Link>
            {" "}and{" "}
            <Link href="#" className="text-primary hover:underline">Privacy Policy</Link>
           </p>
        </div>
      </div>
    </div>
  );
}
