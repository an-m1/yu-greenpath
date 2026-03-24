import Link from "next/link"
import Image from "next/image"
import { Car, MapPin, Shield, Clock, CheckCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

const steps = [
  {
    title: "Post or find a trip",
    description: "Share your route as a driver or search for rides as a passenger",
    image: "/images/step-signup.jpg",
  },
  {
    title: "Get matched along similar routes",
    description: "Our system finds compatible trips based on route overlap and timing",
    image: "/images/step-match.jpg",
  },
  {
    title: "Share the ride with verified York members",
    description: "Connect with verified students and staff for a safe commute",
    image: "/images/step-ride.jpg",
  },
]

const trustIndicators = [
  {
    icon: Shield,
    title: "York-only access",
    description: "Verified @my.yorku.ca email required",
  },
  {
    icon: Clock,
    title: "No live tracking",
    description: "Your privacy is protected at all times",
  },
  {
    icon: CheckCircle,
    title: "Pilot project",
    description: "Safety-first design with community focus",
  },
]

export default function HomePage() {
  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-muted/30">
        <div className="container mx-auto px-4 py-12 md:py-20">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-secondary text-secondary-foreground text-sm font-medium mb-6">
                <Car className="h-4 w-4" />
                York University Partnered Campus Carpool
              </div>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground mb-6 text-balance">
                Share the ride.{" "}
                <span className="text-primary">Cut the commute.</span>
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground mb-8 max-w-2xl text-pretty">
                Luup's Green Path connects verified York University students and staff for shared rides 
                along similar routes. Save money, reduce emissions, and make your commute social.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Button asChild size="lg" className="text-base">
                  <Link href="/find-ride">
                    <MapPin className="h-5 w-5 mr-2" />
                    Find a Ride
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="text-base bg-transparent">
                  <Link href="/post-trip">
                    <Car className="h-5 w-5 mr-2" />
                    Post a Trip
                  </Link>
                </Button>
              </div>
            </div>
            <div className="relative hidden lg:block">
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden shadow-xl">
                <Image
                  src="/images/hero-carpool.jpg"
                  alt="Happy students carpooling together"
                  fill
                  className="object-cover"
                  priority
                />
              </div>
              <div className="absolute -bottom-4 -left-4 bg-card rounded-xl p-4 shadow-lg border border-border">
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2">
                    <div className="h-8 w-8 rounded-full bg-primary/20 border-2 border-card" />
                    <div className="h-8 w-8 rounded-full bg-secondary border-2 border-card" />
                    <div className="h-8 w-8 rounded-full bg-muted border-2 border-card" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">500+ rides shared</p>
                    <p className="text-xs text-muted-foreground">This semester</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="absolute inset-0 -z-10 h-full w-full bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(178,34,52,0.08),transparent)]" />
      </section>

      {/* How It Works Section */}
      <section className="py-16 md:py-24 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              How It Works
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Get started in three simple steps
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {steps.map((step, index) => (
              <Card key={step.title} className="relative border-0 bg-muted/30 shadow-none overflow-hidden">
                <div className="relative aspect-[4/3] w-full">
                  <Image
                    src={step.image || "/placeholder.svg"}
                    alt={step.title}
                    fill
                    className="object-cover"
                  />
                  <div className="absolute top-3 left-3 flex items-center justify-center h-8 w-8 rounded-full bg-primary text-primary-foreground text-sm font-bold shadow-md">
                    {index + 1}
                  </div>
                </div>
                <CardContent className="pt-5 pb-6 px-6 text-center">
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    {step.title}
                  </h3>
                  <p className="text-muted-foreground text-sm">
                    {step.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Trust Indicators Section */}
      <section className="py-16 md:py-24 bg-muted/30">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Built for Safety & Privacy
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Green Path is designed with your security in mind
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
            {trustIndicators.map((indicator) => {
              const Icon = indicator.icon
              return (
                <div
                  key={indicator.title}
                  className="flex flex-col items-center text-center p-6 rounded-xl bg-background border border-border"
                >
                  <div className="flex items-center justify-center h-12 w-12 rounded-full bg-primary/10 mb-4">
                    <Icon className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-1">
                    {indicator.title}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {indicator.description}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 md:py-24 bg-primary">
        <div className="container mx-auto px-4">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-primary-foreground mb-4">
              Ready to share your commute?
            </h2>
            <p className="text-primary-foreground/80 text-lg mb-8">
              Join the Luup carpool community today and start saving on your daily commute.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button asChild size="lg" variant="secondary" className="text-base">
                <Link href="/auth">Get Started</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="text-base bg-transparent border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
                <Link href="/find-ride">Browse Rides</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-6 bg-background border-t border-border">
        <div className="container mx-auto px-4">
          <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-[minmax(0,540px)_250px] md:justify-center md:items-center">
            <div className="space-y-2 text-center md:text-left">
              <div className="flex items-center justify-center gap-2 md:justify-start">
                <Image
                  src="/images/luup-logo-1.png"
                  alt="Luup"
                  width={80}
                  height={32}
                  className="h-8 w-auto"
                />
                <span className="font-semibold text-foreground">Green Path</span>
              </div>
              <p className="text-sm text-muted-foreground">
                A York University campus carpool pilot project.{" "}
                <Link href="/auth" className="text-primary hover:underline">
                  Sign in
                </Link>{" "}
                to get started.
              </p>
              <p className="text-sm text-muted-foreground">
                Find out more about{" "}
                <a
                  href="https://luupnow.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  Luup
                </a>{" "}
                at{" "}
                <a
                  href="https://luupnow.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  luupnow.com
                </a>
                .
              </p>
            </div>

            <div className="mx-auto w-full max-w-[250px] rounded-2xl border border-border bg-muted/30 p-4 text-center md:mx-0">
              <h3 className="text-lg font-semibold text-foreground">Get the Luup app</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">Scan to download</p>
              <div className="mt-3 flex justify-center">
                <Image
                  src="/images/luup-qr-code.png"
                  alt="Luup app download QR code"
                  width={160}
                  height={160}
                  className="h-auto w-[160px] rounded-xl border border-border bg-white p-2"
                />
              </div>
              <a
                href="https://luupnow.com/"
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
              >
                Visit luupnow.com
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
