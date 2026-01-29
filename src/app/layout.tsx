import React from "react"
import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { Navigation } from "@/components/navigation"
import { PwaPrompts } from "@/components/pwa-prompts"
import "./globals.css"
import "leaflet/dist/leaflet.css"


const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: 'URideYork - Campus Carpool',
  description: 'Share the ride. Cut the commute. York University campus carpool matching platform.',
  generator: 'v0.app',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'URideYork',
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} antialiased`} suppressHydrationWarning>
        <Navigation />
        <main className="min-h-screen pt-16 pb-20 md:pb-0">
          {children}
        </main>
        <PwaPrompts />
        <Analytics />
      </body>
    </html>
  )
}
