"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

type CollapsibleContextValue = {
  open: boolean
  setOpen: (open: boolean) => void
}

const CollapsibleContext = React.createContext<CollapsibleContextValue | null>(null)

export function Collapsible({
  open,
  onOpenChange,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
}) {
  const value = React.useMemo(
    () => ({ open, setOpen: onOpenChange }),
    [open, onOpenChange]
  )

  return <CollapsibleContext.Provider value={value}>{children}</CollapsibleContext.Provider>
}

export function CollapsibleTrigger({
  className,
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const ctx = React.useContext(CollapsibleContext)
  if (!ctx) {
    throw new Error("CollapsibleTrigger must be used within Collapsible")
  }

  return (
    <button
      type="button"
      className={cn(className)}
      onClick={(e) => {
        onClick?.(e)
        ctx.setOpen(!ctx.open)
      }}
      {...props}
    />
  )
}

export function CollapsibleContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(CollapsibleContext)
  if (!ctx) {
    throw new Error("CollapsibleContent must be used within Collapsible")
  }

  if (!ctx.open) return null

  return (
    <div className={cn(className)} {...props}>
      {children}
    </div>
  )
}
