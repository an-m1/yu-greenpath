"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

export function PwaPrompts() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null)
  const [showUpdate, setShowUpdate] = useState(false)
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null)

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.unregister())
      })
      if ("caches" in window) {
        caches.keys().then((keys) => {
          keys.forEach((key) => caches.delete(key))
        })
      }
      return
    }

    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        setRegistration(reg)
        if (reg.waiting) setShowUpdate(true)

        reg.addEventListener("updatefound", () => {
          const worker = reg.installing
          if (!worker) return
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              setShowUpdate(true)
            }
          })
        })
      })
      .catch(() => {
        // Ignore SW errors in unsupported environments
      })

    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as InstallPromptEvent)
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall)

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall)
    }
  }, [])

  const handleInstall = async () => {
    if (!installEvent) return
    await installEvent.prompt()
    await installEvent.userChoice
    setInstallEvent(null)
  }

  const handleUpdate = async () => {
    if (!registration?.waiting) return
    registration.waiting.postMessage({ type: "SKIP_WAITING" })
    setShowUpdate(false)
  }

  return (
    <>
      {installEvent && (
        <div className="fixed bottom-4 left-1/2 z-[1300] w-[90%] max-w-md -translate-x-1/2 rounded-xl border border-border bg-background/95 p-4 shadow-lg backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm">
              <div className="font-medium">Install URideYork</div>
              <div className="text-muted-foreground">Add it to your home screen for quick access.</div>
            </div>
            <Button size="sm" onClick={handleInstall}>Install</Button>
          </div>
        </div>
      )}

      {showUpdate && (
        <div className="fixed bottom-4 left-1/2 z-[1300] w-[90%] max-w-md -translate-x-1/2 rounded-xl border border-border bg-background/95 p-4 shadow-lg backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm">
              <div className="font-medium">Update available</div>
              <div className="text-muted-foreground">Refresh to get the latest version.</div>
            </div>
            <Button size="sm" onClick={handleUpdate}>Update</Button>
          </div>
        </div>
      )}
    </>
  )
}
