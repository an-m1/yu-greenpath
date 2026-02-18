# URideYork – Project Setup & UI Integration

This project is a **Next.js App Router application** that uses UI components generated from **v0.dev** and integrates them into a real development environment for continued feature and backend work.

---

## 🚀 Getting Started (For All Team Members)

### 1️⃣ Clone the repository

```bash
git clone https://github.com/an-m1/yu-greenpath.git
cd yu-greenpath
```

### 2️⃣ Install dependencies

```bash
npm install
```

### 3️⃣ Run the development server

```bash
npm run dev
```

Open your browser at:

👉 [http://localhost:3000](http://localhost:3000)

---



<details>
  <summary>Technical Mumbo Jumbo</summary>


# How We Integrated the v0 UI into a Real Next.js App  
This section documents the initial frontend integration process so future contributors understand how the project was set up.

## 🎯 Goal

Take UI generated from **v0.dev** and run it inside a proper **Next.js App Router project** that we can extend with real functionality and a backend.

---

## 1️⃣ Imported the v0 Code

We copied the generated UI into our real app structure:

| From (v0 project) | To (Next.js project) |
| ----------------- | -------------------- |
| `components/`     | `src/components/`    |
| `app/`            | `src/app/`           |
| `public/`         | `public/`            |

---

## 2️⃣ Fixed Route Conflicts

Next.js was showing the default starter page because there were **two `app/` folders**:

• `app/` (root) → default template
• `src/app/` → our v0 UI

Next prioritizes the root folder, so we renamed the old one:

```bash
mv app app__old
```

---

## 3️⃣ Cleared Next.js Cache & Restarted

```bash
rm -rf .next
npm run dev
```

---

## 4️⃣ Fixed Tailwind Animation Import

v0 added this line to `globals.css`:

```css
@import 'tw-animate-css';
```

This package does not resolve correctly in many local setups, so we **removed this import** to fix build errors.

---

## 5️⃣ Fixed the `@/` Import Alias

v0 uses path aliases like:

```ts
import { Button } from "@/components/ui/button"
```

But our project did not yet know that `@` = `src/`.

We updated **tsconfig.json**:

```json
"baseUrl": ".",
"paths": {
  "@/*": ["src/*"]
}
```

---

## 6️⃣ Installed Missing UI Dependencies

The v0 UI relies on several libraries that are not included in a fresh Next.js app.

### Core UI Utilities

```bash
npm install clsx tailwind-merge class-variance-authority
```

### Icons

```bash
npm install lucide-react
```

### Radix UI (used by sheets, dialogs, dropdowns, etc.)

```bash
npm install @radix-ui/react-dialog \
@radix-ui/react-dropdown-menu \
@radix-ui/react-label \
@radix-ui/react-select \
@radix-ui/react-slot \
@radix-ui/react-tabs
```

### Vercel Analytics (used in layout)

```bash
npm install @vercel/analytics
```

---

## 7️⃣ Created Missing Utility File

v0 expects a helper file at:

```
src/lib/utils.ts
```

We created it with:

```ts
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

This enables Tailwind class merging for all UI components.

---

## 8️⃣ Final Restart

```bash
rm -rf .next
npm run dev
```

✔ The UI rendered successfully inside the real Next.js environment.

---

  ### Some Javascript
  ```js
  function logSomething(something) {
    console.log('Something', something);
  }
  ```
</details>


# ✅ Current Project Status

We now have:

• v0-generated UI
• Running inside a proper **Next.js App Router project**
• Correct path aliasing
• All required UI libraries installed
• A clean structure ready for backend integration and feature development

---

Future updates to UI from v0 can be merged into the existing `src/` structure without repeating the entire setup process.

---

## Ride Request Flow Developer Notes

### What changed

- Rider requests now support:
  - `passengerCount` (stored as `requested_seats`)
  - `needsStorage` (stored as `needs_luggage`)
- Driver accept uses an atomic DB function (`accept_trip_request_atomic`) to avoid seat oversell in concurrent accepts.
- Seat availability is computed from accepted requests (`trip_requests.status = 'ACCEPTED'`) instead of maintaining a separate `seats_remaining` column.
- Match results now include lightweight preference compatibility:
  - `preference_match_percent`
  - `preference_mismatches`
  - Mismatches are not filtered out.

### Required migrations

Apply these in Supabase SQL editor:

- `supabase/migrations/20260216_trip_requests.sql`
- `supabase/migrations/20260216_trip_cancellations.sql`
- `supabase/migrations/20260216_trip_request_events.sql`
- `supabase/migrations/20260216_accept_trip_request_atomic.sql`

### Local test flow

1. Start app: `npm run dev`
2. As rider, open `Find Ride`, request with passenger count + storage toggle.
3. As driver, open `My Trips` and confirm notification shows passenger count/storage.
4. Accept request and verify seat count drops by passenger count.
5. Edit rider request and verify driver gets: `Rider updated request details.`
6. Cancel rider request and confirm seats become available again.
7. Cancel driver trip and verify rider sees cancellation notification/history.

### Basic logic tests

Run:

```bash
npm run test:logic
```

This validates seat decrement/increment and key request status transition guards.
