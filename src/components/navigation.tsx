"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Search, PlusCircle, Calendar, User, Menu, X, Zap } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { safeGetBrowserSession } from "@/lib/browser-session"
import { createSupabaseBrowserClient } from "@/lib/supabaseClient"
import type { AuthChangeEvent, Session } from "@supabase/supabase-js"

const navItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/live-ride", label: "Live", icon: Zap, isLive: true },
  { href: "/find-ride", label: "Schedule", icon: Search },
  { href: "/post-trip", label: "Post Trip", icon: PlusCircle },
  { href: "/my-trips", label: "My Trips", icon: Calendar },
  { href: "/profile", label: "Profile", icon: User },
]

export function Navigation() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<"rider" | "driver" | "both" | null>(null)

  useEffect(() => {
    const supabase = createSupabaseBrowserClient()
    void safeGetBrowserSession(supabase, { silent: true }).then((session) => {
      setSession(session)
      const r = session?.user?.user_metadata?.role
      setRole(r === "rider" || r === "driver" || r === "both" ? r : null)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, newSession: Session | null) => {
      setSession(newSession)
      const r = newSession?.user?.user_metadata?.role
      setRole(r === "rider" || r === "driver" || r === "both" ? r : null)
    })

    return () => {
      sub.subscription.unsubscribe()
    }
  }, [])

  const visibleNavItems = useMemo(() => {
    if (role === "rider") {
      return navItems.filter((item) => item.href !== "/post-trip")
    }
    return navItems
  }, [role])

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient()
    await supabase.auth.signOut()
  }

  return (
    <>
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/images/luup-logo-2.png"
              alt="Luup"
              width={120}
              height={48}
              className="h-9 w-auto"
            />
            <span className="font-semibold text-lg text-foreground hidden sm:block">Green Path</span>
          </Link>

          {/* Desktop Links */}
          <nav className="hidden md:flex items-center gap-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href
              const isLive = 'isLive' in item && item.isLive
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            {session ? (
              <Button variant="outline" onClick={handleSignOut}>
                Log out
              </Button>
            ) : (
              <Button asChild>
                <Link href="/auth">Sign in</Link>
              </Button>
            )}
          </div>

          {/* Mobile Menu Button */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild className="md:hidden">
              <Button variant="ghost" size="icon">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64">
              <nav className="flex flex-col gap-2 mt-8">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon
                  const isActive = pathname === item.href
                  const isLive = 'isLive' in item && item.isLive
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "relative flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      )}
                    >
                        <Icon className={cn("h-4 w-4", isLive && "animate-pulse")} />
                      {item.label}
                                        {isLive && !isActive && (
                      <span className="absolute -top-1 -right-1 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                      </span>
                    )}
                    </Link>
                  )
                })}
                {session ? (
                  <Button variant="outline" onClick={handleSignOut}>
                    Log out
                  </Button>
                ) : (
                  <Button asChild>
                    <Link href="/auth" onClick={() => setOpen(false)}>
                      Sign in
                    </Link>
                  </Button>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-[1200] bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-t border-border md:hidden">
        <div className="flex items-center justify-around h-16">
          {visibleNavItems.map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href
             const isLive = 'isLive' in item && item.isLive
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-1 w-full h-full text-xs font-medium transition-colors",
                  isActive
                    ? "text-primary"
                     : "text-muted-foreground",
                      isLive && !isActive && "text-primary"
                )}
              >
                   <div className="relative">
                  <Icon className={cn("h-5 w-5", (isActive || isLive) && "text-primary", isLive && "animate-pulse")} />
                  {isLive && !isActive && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
                    </span>
                  )}
                </div>
                <span className="truncate max-w-[60px]">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
