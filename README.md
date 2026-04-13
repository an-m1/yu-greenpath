# Green Path

Green Path is a route-aware campus ridesharing platform built for York University commuters. The application helps riders find suitable drivers and allows drivers to post trips, manage incoming requests, and coordinate rides based on route fit, timing, seat availability, and ride preferences.

This project was developed as the **A7 C4 Capstone Project** in partnership with **Luup (formerly RideAlike)**.

## Project Information

- **Project Name:** Green Path
- **Team:** A7
- **Partner:** Luup (formerly RideAlike)
- **Submission Date:** April 13, 2026
- **Lead Developer / Primary Implementer:** Ankit Modhera

## Table of Contents

- [Project Overview](#project-overview)
- [Problem Statement](#problem-statement)
- [Solution Overview](#solution-overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Getting Started (Local Setup)](#getting-started-local-setup)
- [Environment Variables](#environment-variables)
- [Deployment](#deployment)
- [Database Details (Supabase)](#database-details-supabase)
- [API / Backend Overview](#api--backend-overview)
- [Frontend Overview](#frontend-overview)
- [Testing](#testing)
- [Future Improvements](#future-improvements)
- [Contributors / Credits](#contributors--credits)

## Project Overview

Green Path is a full-stack web application for matching riders and drivers traveling along similar routes to and from York University. It combines trip posting, ride search, live request views, route visualization, and rider-driver compatibility logic into a single web application.

The platform is designed to reduce commuting friction by:

- making shared rides easier to discover,
- improving confidence through route and preference transparency,
- supporting recurring and one-off trip scenarios,
- and providing a more structured alternative to informal rideshare coordination.

## Problem Statement

Students and commuters often struggle to coordinate rides in a way that is safe, efficient, and easy to trust. Existing options are often fragmented, do not consider campus-specific travel patterns, and provide limited visibility into whether a rider and driver are a practical match.

The main problems addressed by Green Path are:

- difficulty finding riders or drivers traveling along similar routes,
- lack of transparency around comfort and accessibility preferences,
- manual coordination of seat availability and ride requests,
- and poor visibility into live or upcoming ride opportunities.

## Solution Overview

Green Path provides a route-aware matching workflow where:

1. drivers can post trips with route, time, seat count, and ride preferences,
2. riders can search for matching trips based on origin, destination, and personal preferences,
3. the system ranks results using route alignment, timing, and preference compatibility,
4. users can review compatibility details before selecting a ride,
5. and both sides can manage ride requests within the app.

The application is implemented as a **single Next.js App Router project**. There is no separate standalone backend repository. Instead:

- the **frontend** is rendered through Next.js pages and React components,
- the **backend** is implemented with Next.js Route Handlers under `src/app/api`,
- and **Supabase** provides the hosted PostgreSQL database, authentication, and supporting backend infrastructure.

## Key Features

- York University-focused commuter ridesharing workflow
- Rider trip search with route-aware matching
- Driver trip posting and trip management
- Live ride request view for nearby riders and drivers
- Preference-based compatibility scoring and breakdown overlays
- Ride request lifecycle management
- Seat availability tracking
- Supabase-backed authentication and profile storage
- Driver verification support
- Address autocomplete and route generation
- Route map visualization using OpenStreetMap tiles
- Realtime trip-request support toggles

## Tech Stack

### Frontend

- **Next.js 16** with **App Router**
- **React 19**
- **TypeScript**
- **Tailwind CSS 4**
- **Radix UI** primitives
- **Lucide React** icons
- **Leaflet / React Leaflet** for maps

### Backend

- **Next.js Route Handlers** (`src/app/api/*`)
- **Supabase SSR and Supabase JS**
- **PostgreSQL** hosted on Supabase

### Infrastructure / Services

- **Supabase** for database and authentication
- **Geoapify** for address autocomplete
- **OpenStreetMap tiles** for map rendering
- **Vercel** for deployment

### Tooling

- **ESLint**
- **TypeScript type checking**
- **Node test runner**
- **tsx** for TypeScript-based tests

## System Architecture

Green Path uses a unified full-stack architecture:

- **Client layer:** React components render the UI for search, posting trips, profile management, and trip management.
- **Application layer:** Next.js pages and client components handle user interaction and page-level state.
- **API layer:** Next.js Route Handlers process matching, trip creation, profile updates, ride requests, geocoding, routing, and health checks.
- **Data layer:** Supabase stores users, profiles, trips, ride requests, templates, and related preference data.
- **External service layer:** Geoapify supports autocomplete; OpenStreetMap tiles support map rendering.

### High-Level Request Flow

1. A user interacts with a page in `src/app`.
2. The frontend calls an internal API route in `src/app/api`.
3. The API route validates input and reads/writes data through Supabase.
4. Matching and compatibility logic is computed in shared utility modules under `src/lib`.
5. Results are returned to the frontend and rendered in cards, dialogs, and map views.

## Project Structure

This repository does **not** use separate `/frontend` and `/backend` top-level folders. Both are contained in one Next.js codebase.

```text
.
├── public/                      # Static assets, icons, images, manifest
├── src/
│   ├── app/
│   │   ├── api/                 # Backend API routes (Route Handlers)
│   │   │   ├── autocomplete/
│   │   │   ├── confirm/
│   │   │   ├── env-check/
│   │   │   ├── geocode/
│   │   │   ├── health/
│   │   │   ├── match/
│   │   │   ├── profile/
│   │   │   ├── ride-requests/
│   │   │   ├── route/
│   │   │   ├── saved-routes/
│   │   │   ├── trip-templates/
│   │   │   └── trips/
│   │   ├── auth/                # Authentication pages and callback route
│   │   ├── find-ride/           # Rider search and matching UI
│   │   ├── live-ride/           # Live request / nearby rider-driver view
│   │   ├── my-trips/            # User trip and request management
│   │   ├── onboarding/          # Driver onboarding flow
│   │   ├── post-trip/           # Driver trip creation UI
│   │   ├── profile/             # Profile and ride preference management
│   │   ├── globals.css          # Global styles
│   │   └── layout.tsx           # Root app layout
│   ├── components/              # Reusable UI and feature components
│   │   └── ui/                  # Shared design-system style components
│   ├── hooks/                   # Custom React hooks
│   └── lib/                     # Shared business logic, matching, utilities, Supabase clients
├── supabase/
│   └── migrations/              # SQL migrations for schema evolution
├── tests/                       # Logic and matching tests
├── package.json
├── tsconfig.json
└── README.md
```

### Important Directories

- `src/app`: pages, layouts, and API route handlers
- `src/components`: reusable React components
- `src/lib`: core logic such as matching, request compatibility, Supabase access, and utility helpers
- `supabase/migrations`: database schema updates that must be applied to Supabase
- `tests`: test coverage for business logic and matching behavior

## Getting Started (Local Setup)

This section is written so a new developer can run the project locally without prior knowledge of the codebase.

### Prerequisites

Before starting, make sure you have:

- **Node.js 20+** installed
- **npm** installed
- access to the team’s **Supabase project**
- a **Geoapify API key** for autocomplete features

### 1. Clone the Repository

```bash
git clone https://github.com/an-m1/yu-greenpath.git
cd yu-greenpath
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Create the Environment File

Create a local environment file:

```bash
cp .env.local.example .env.local
```

If `.env.local.example` does not exist yet in your clone, create `.env.local` manually and copy the variables from the [Environment Variables](#environment-variables) section below.

### 4. Add Environment Variables

Populate `.env.local` with valid values for:

- Supabase project URL
- Supabase anon key
- Supabase service role key
- Geoapify API key
- optional map / feature flags

Do **not** commit real secrets to the repository.

### 5. Apply Supabase Database Migrations

This project depends on the SQL files inside `supabase/migrations/`.

Apply the migration files to your Supabase project in chronological order:

```text
supabase/migrations/20260216_trip_request_pipeline_reconcile.sql
supabase/migrations/20260322_preferences_and status.sql
supabase/migrations/20260322_trip_requests_realtime.sql
supabase/migrations/20260323_mvp_v2_core.sql
```

Recommended approach:

1. Open the Supabase dashboard.
2. Go to the SQL Editor.
3. Run each migration file in order.
4. Confirm the required tables, columns, and functions are created successfully.

### 6. Start the Development Server

```bash
npm run dev
```

The app will be available at:

```text
http://localhost:3000
```

### 7. Verify Your Setup

Open the health endpoint in your browser:

```text
http://localhost:3000/api/health
```

Expected result:

```json
{
  "ok": true,
  "status": "healthy",
  "timestamp": "..."
}
```

You can also use:

```text
http://localhost:3000/api/env-check
```

to confirm that required environment variables are being detected by the server.

## Environment Variables

Create a `.env.local` file in the project root and configure the following values.

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Geoapify
GEOAPIFY_KEY=
GEOAPIFY_DEFAULT_COUNTRY=ca

# Frontend API endpoint overrides
NEXT_PUBLIC_GEOCODE_ENDPOINT=/api/geocode
NEXT_PUBLIC_ROUTE_ENDPOINT=/api/route

# Maps
NEXT_PUBLIC_OSM_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png

# Feature / matching configuration
NEXT_PUBLIC_ENABLE_TRIP_REQUESTS_REALTIME=true
NEXT_PUBLIC_REQUIRE_DRIVER_VERIFICATION_FOR_POST=false
REQUIRE_DRIVER_VERIFICATION_FOR_POST=false
MATCH_MIN_PREFERENCE_PERCENT=0
```

### Variable Notes

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL used by both client and server code.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: public browser-safe key used by the client-side app.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only secret used for privileged database operations. Never expose this in client code.
- `GEOAPIFY_KEY`: required for autocomplete suggestions.
- `GEOAPIFY_DEFAULT_COUNTRY`: optional country filter for autocomplete results.
- `NEXT_PUBLIC_GEOCODE_ENDPOINT`: frontend geocoding endpoint override.
- `NEXT_PUBLIC_ROUTE_ENDPOINT`: frontend routing endpoint override.
- `NEXT_PUBLIC_OSM_TILE_URL`: optional custom tile provider for maps.
- `NEXT_PUBLIC_ENABLE_TRIP_REQUESTS_REALTIME`: enables or disables realtime trip request behavior on the frontend.
- `NEXT_PUBLIC_REQUIRE_DRIVER_VERIFICATION_FOR_POST`: frontend flag for trip-posting verification requirements.
- `REQUIRE_DRIVER_VERIFICATION_FOR_POST`: server-side enforcement of driver verification requirement.
- `MATCH_MIN_PREFERENCE_PERCENT`: minimum preference threshold used by matching logic.

### Security Reminder

- Never commit real `.env.local` secrets.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code.
- If secrets are accidentally committed, rotate them immediately in the provider dashboard.

## Deployment

The application is intended to be deployed on **Vercel**.

### Production Hosting

- **Platform:** Vercel
- **Framework preset:** Next.js
- **Database:** Supabase
- **Maps / Autocomplete:** external APIs remain configured through environment variables

### Deployment Process

1. Push the repository to GitHub.
2. Import the repository into Vercel.
3. Set all required environment variables in the Vercel project settings.
4. Redeploy after updating environment variables or database schema.
5. Ensure the production Supabase instance has the latest migrations applied.

### Environment Variables on Vercel

At minimum, configure these in Vercel:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEOAPIFY_KEY`
- any optional feature flags required by your environment

### Production URL

Replace this placeholder with the live deployment URL:

```text
https://green-path.vercel.app
```

If a custom domain is used, document it here as the official production entry point.

## Database Details (Supabase)

Supabase is the primary backend data platform for Green Path.

### What Supabase Is Used For

- PostgreSQL database hosting
- Authentication and session handling
- profile and trip data storage
- ride request persistence
- server-side and client-side data access via Supabase SDKs

### How Supabase Connects to the App

The connection is implemented in:

- `src/lib/supabase/client.ts` for browser-side access
- `src/lib/supabase/server.ts` for server-side and admin access

The server module creates:

- a **session-aware server client** that respects user auth state and cookies
- a **token-based server client** for Bearer-token API access
- a **server-only admin client** that uses the service role key for privileged operations

### Database Schema Source

Schema changes are maintained in:

```text
supabase/migrations/
```

Current migration files in the repository:

- `20260216_trip_request_pipeline_reconcile.sql`
- `20260322_preferences_and status.sql`
- `20260322_trip_requests_realtime.sql`
- `20260323_mvp_v2_core.sql`

### Expected Data Domains

Although the full schema should always be confirmed from the migrations, the application clearly operates around these core data domains:

- user profiles
- rider preferences
- driver preferences
- trips
- trip requests
- trip templates
- saved routes
- verification-related profile data

## API / Backend Overview

There is **no separate Express, Nest, or Strapi backend** in this project. The backend is implemented inside the Next.js app using Route Handlers.

### Backend Location

```text
src/app/api/
```

### Main API Areas

- `api/health`: health check endpoint
- `api/env-check`: confirms server env availability
- `api/profile`: profile fetch and update logic
- `api/match`: rider-driver matching
- `api/trips`: trip creation, retrieval, and management
- `api/ride-requests`: ride request lifecycle
- `api/trip-templates`: recurring or templated trip support
- `api/saved-routes`: saved route management
- `api/geocode`: address geocoding
- `api/route`: route generation
- `api/autocomplete`: search suggestions using Geoapify
- `api/confirm`: trip confirmation flow

### Shared Backend Logic

Core backend and matching logic lives in `src/lib`, including:

- `matching.ts`
- `request-compatibility.ts`
- `trip-request-ranking.ts`
- `match-explanations.ts`
- `preferences-schema.ts`
- `preference-breakdown.ts`

These modules contain the business logic that powers:

- route-aware match scoring
- hard and soft preference evaluation
- ride request prioritization
- preference compatibility explanations

## Frontend Overview

The frontend is built with **Next.js App Router**, **React**, and **TypeScript**.

### Primary User-Facing Pages

- `/` - landing page
- `/auth` - sign-in / sign-up flow
- `/find-ride` - rider search and scheduled trip matching
- `/post-trip` - driver trip creation
- `/live-ride` - live nearby rider/driver experience
- `/my-trips` - trip and ride-request management
- `/profile` - user profile and ride preference settings
- `/onboarding/driver` - driver onboarding flow

### Frontend Implementation Pattern

- route pages are stored in `src/app`
- reusable interface components are stored in `src/components`
- shared UI primitives are stored in `src/components/ui`
- maps are rendered through dedicated map components
- page-level state is primarily handled in React components
- shared logic is extracted into `src/lib`

### Frontend Notes for New Developers

- The project uses the `@/` import alias for `src/`
- styling is based on Tailwind CSS
- many UI components use Radix primitives
- the app mixes server-rendered routes with client components where interactivity is required

## Testing

Run the available checks before merging changes:

```bash
npm run typecheck
npm run test
```

Available scripts:

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run typecheck
npm run test:logic
npm run test:matching
npm run test
```

## Future Improvements

- add stronger end-to-end test coverage
- introduce role-based admin tooling
- improve trip analytics and operational dashboards
- add push notifications and richer realtime updates
- improve mobile-first UX for ride request flows
- add production-grade monitoring and error reporting
- expand driver verification workflows
- add recurring trip automation and scheduling controls
- improve route visualization and detour explanation detail

## Contributors / Credits

This project was completed by **Team A7** for the C4 Capstone Project.

### Team Members

- **Ankit Modhera** - Lead Developer, primary implementer, core architecture and feature delivery
- Diana Noorafkan
- Shays Fattahian
- Lok Ching Lee
- David Au-Young
- Wing Jiang

### Partner

- **Luup (formerly RideAlike)**

### Acknowledgment

Special recognition to **Ankit Modhera** for leading development and serving as the primary implementation owner across the project’s core application architecture, frontend integration, backend feature delivery, and matching workflow implementation.
