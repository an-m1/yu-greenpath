"use client"

import dynamic from "next/dynamic"

const NavigationNoSSR = dynamic(
  () => import("@/components/navigation").then((m) => m.Navigation),
  { ssr: false }
)

export function NavigationClient() {
  return <NavigationNoSSR />
}
