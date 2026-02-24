import React from "react"
import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import { Analytics } from "@vercel/analytics/react"
import { PwaPrompts } from "@/components/pwa-prompts"
import "./globals.css"
import "leaflet/dist/leaflet.css"


export const metadata: Metadata = {
  title: 'Green Path - Campus Carpool',
  description: 'Share the ride. Cut the commute. York University campus carpool matching platform.',
  generator: 'v0.app',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Green Path',
  },
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#B22234',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

const inter = Inter({ subsets: ["latin"] })

import { NavigationClient } from "@/components/navigation-client"

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} antialiased`} suppressHydrationWarning>
        <header className="fixed top-0 left-0 right-0 z-[1200] bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b border-border">
          <NavigationClient />
        </header>
        <main className="min-h-screen pt-16 pb-20 md:pb-0">
          {children}
        </main>
        <PwaPrompts />
        {process.env.NODE_ENV === "production" && <Analytics />}
      </body>
    </html>
  )
}
