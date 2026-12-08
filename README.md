# TripSplit

A collaborative, mobile-first group trip planner with multi-stop routes, mid-trip joiners/leavers, deterministic integer-minor-unit expense tracking, live balances, and an end-of-trip analysis with an exact minimised settlement plan.

- **Live URL**: https://tripsplit-xi-seven.vercel.app
- **GitHub Repository**: https://github.com/Aman-Goswami2510/tripsplit
- **Demo Video**: _Placeholder — record 2-min walkthrough of Rajasthan Trip_

---

## Screenshots

| Landing (Desktop 1280px)                                   | Landing (Mobile 390px)                                   | Route Timeline & Map                            |
| ---------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------- |
| ![Landing Desktop](public/screenshots/landing-desktop.png) | ![Landing Mobile](public/screenshots/landing-mobile.png) | ![Route Timeline](public/screenshots/route.png) |

| Live Balances                                     | Trip Analysis & Settlement                      |
| ------------------------------------------------- | ----------------------------------------------- |
| ![Live Balances](public/screenshots/balances.png) | ![Trip Summary](public/screenshots/summary.png) |

---

## Design System and Motion

- **Design Tokens ([design-system.md](docs/design-system.md))**: 10-step tinted cool-slate neutrals (`#f6f7f5` light / `#091119` dark) with a single teal primary (`#0d9488` / `#2dd4bf`), warm sand/amber secondary highlight used sparingly, `Plus Jakarta Sans` (`display: swap`, `tabular-nums`, thin space `₹\u2009`, minus `−`), and strict 8/12/16/24px radius scale.
- **Restrained Glassmorphism**: `.glass`, `.glass-strong`, and `.glass-subtle` (`backdrop-filter: blur(16px) saturate(140%)`, inner top highlight, teal-tinted elevation shadows, `prefers-reduced-transparency` fallback) are applied selectively to floating/overlay chrome (sticky header, hero card, create/join card, mobile tab bar, sheets, toasts), while scrolling lists remain crisp solid cards.
- **Motion System ([motion.ts](lib/motion.ts))**: Centralized durations (`instant 90ms`, `fast 160ms`, `base 240ms`, `slow 400ms`, `scene 700ms`), standard/enter/exit cubic-beziers, and one physical spring (`stiffness: 380, damping: 32, mass: 0.9`) loaded via `<LazyMotion features={domAnimation}>`.
- **14s Hero Story Scene**: Synchronized single-`rAF` clock (imperative SVG tangent updates with 0 per-frame React re-renders, paused on `document.hidden` / offscreen, static on `prefers-reduced-motion`, interval-based on mobile) driving the Rajasthan route drawing, moving vehicles, Day 3 `Ajmer` insertion, Day 4 `Neha` arrival, and live balances computed directly via `/lib/finance`.
- **Inner-Page Polish**: Shared `layoutId` tab pills, animated dashed route connectors, 6-second Undo delete toast with progress bar, center-anchored balance bars, path-drawing settlement arrows, canvas confetti on trip close/settle, desktop keyboard shortcuts (`N`, `/`, `?`), and custom `404`/`error`/offline states.

---

## Key Features

- **Route Planner**: Vertical timeline with unlimited stops, mid-route stop insertion (inheriting the split leg's travel mode), drag-and-drop + mobile arrow reordering, per-leg travel modes (`car`, `bus`, `train`, `flight`, `bike`, `walk`), Nominatim place autocomplete with manual fallback, overlap warnings, great-circle distance & speed-based duration estimates, and an interactive Leaflet + OpenStreetMap map.
- **Mid-Trip Joiners & Leavers**: Automatic `joined_at` timestamp on join and admin-controlled `left_at` timestamp. Late joiners and early leavers are automatically excluded from expenses outside their active window, with an admin-only `"Include anyway"` (`explicit_override`) option enforced in both UI and database RPCs.
- **Fast Expense Entry (`<= 4` taps)**: Bottom-sheet form with big numeric amount, category chips, payer, date/time, pre-selected eligible members, **Equal / Exact / Percent / Shares** splits, live share & remainder preview, fixed/planned `"Upcoming costs"` with one-tap confirmation, and optional receipt upload.
- **Live Balances & "Why do I owe this?"**: Real-time per-person Paid / Consumed / Net breakdown, live simplified debts, and per-expense audit trail.
- **Close Trip & 5-Part Analysis**: Total & per-person spend, Category Donut + table, Day-wise spending bar chart, Paid vs Consumed grouped bars + table, and Minimal Settlement Plan with mark-as-settled, UPI deep link (`upi://pay`), WhatsApp summary share, CSV export, and Print/PDF export.
- **Extras**: Real-time sync with `"Live / Reconnecting"` indicator + 10s polling fallback, AI stop tips via `/api/suggest` (Gemini with DB cache, 8s timeout, rate-limit, and static fallback), one-click `"Try demo trip"` (Rajasthan Trip), activity feed, dark mode, PWA manifest + service worker with offline read cache, and optimistic-locking conflict detection.

---

## Architecture

```
+-------------------------------------------------------------------+
|                        Next.js App Router                         |
|  Landing (/)   |   Join (/join/[code])   |   Workspace (/trip/id) |
|  UI Components (Tailwind, Recharts, Leaflet, @dnd-kit, QRCode)    |
|  Pure Finance Engine (/lib/finance) & Route Logic (/lib/route)    |
+---------------------------------+---------------------------------+
                                  |
          +-----------------------+-----------------------+
          |                                               |
          v                                               v
+-----------------------------+             +-----------------------+
|   Supabase (PostgreSQL)     |             |  Next.js API Route    |
|  - RLS on every table       |             |  POST /api/suggest    |
|  - SECURITY DEFINER RPCs    |             |  - Gemini 2.5 Flash   |
|  - Realtime Publications    |             |  - 8s timeout + cache |
|  - Anonymous Auth           |             |  - Static fallback    |
|  - Private receipts bucket  |             +-----------------------+
+-----------------------------+
```

---

## How the Late-Joiner & Early-Leaver Logic Works

Every trip member has:

- `joined_at` (`timestamptz`, server-set to `now()` when joining via `join_trip`, or `start_date` for the creator)
- `left_at` (`timestamptz | null`, set by a Trip Admin via `mark_member_left`)

A member is **eligible** for an expense at `expense_at` if and only if:

```
expense_at >= joined_at  AND  (left_at IS NULL OR expense_at < left_at)
```

1. **UI**: Ineligible members are unchecked and greyed out with a badge (`"Joined Day 4"` or `"Left Day 3"`). Only a Trip Admin sees the `"Include anyway"` button (`explicit_override = true`).
2. **Database**: The `save_expense` `SECURITY DEFINER` RPC re-checks eligibility against `members.joined_at` and `members.left_at` and rejects any `explicit_override = true` unless the caller is a Trip Admin.

---

## How Settlement / Debt Simplification Works

1. All amounts are stored as **integer minor units** (`bigint` paise/cents) — zero floating-point arithmetic.
2. Each member's net balance is `net[m] = paid[m] - consumed[m]` over `'confirmed'` expenses (`sum(net) === 0` is enforced in code and tests).
3. `simplifyDebts`:
   - Filters out zero-balance members.
   - When non-zero members `<= 14`: runs **exact bitmask DP** over zero-sum subsets to find the maximum number of disjoint zero-sum groups `G`. A group of `k` members needs `k - 1` transfers, so total transfers = `N - G` (provably minimal).
   - When non-zero members `> 14`: falls back to greedy max-creditor / max-debtor matching.
   - **Worked Example (Rajasthan Trip)**:
     - Aman paid ₹9,000 hotel (split 3 ways: Aman, Riya, Karan = ₹3,000 each).
     - Riya paid ₹2,400 dinner on Day 2 (split 3 ways = ₹800 each).
     - Neha joined on Day 4 (not charged for hotel or dinner).
     - Karan paid ₹1,200 scooter rental on Day 4 (split 4 ways = ₹300 each).
     - Nets: Aman `+₹4,900`, Riya `-₹1,700`, Karan `-₹2,900`, Neha `-₹300` (sum = `0`).
     - Minimal Settlement (3 transfers): Riya → Aman ₹1,700, Karan → Aman ₹2,900, Neha → Aman ₹300.

---

## Rounding & Concurrency

- **Rounding (Largest-Remainder Method)**: For an equal split of `total` across `n` members sorted deterministically by `member_id` ascending, each gets `floor(total / n)` and the first `total mod n` members receive `+1` minor unit. Shares always sum **exactly** to `total`.
- **Concurrency (Optimistic Locking)**: Mutable tables (`trips`, `stops`, `expenses`) include a `version` integer column. Updates check `version = expected_version` and increment atomically; mismatches return `CONFLICT` and show a `"Someone just changed this"` banner with one-tap reload. Stop reorders run atomically inside `reorder_stops`.

---

## Code Quality & Testing

- **Strict Tooling**: TypeScript `strict: true` with `noUnusedLocals`, `noUnusedParameters`, and `noImplicitReturns`; ESLint (`0` errors, `0` warnings); Prettier + `.editorconfig`; GitHub Actions CI (`.github/workflows/ci.yml`) running `typecheck`, `lint`, `test`, and `build` on every push to `main`.
- **Scripts**: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:coverage`, `npm run test:e2e`, `npm run format`.
- **Coverage**: **27 unit & property tests** (`Vitest` + `fast-check`) achieving **90.5% statement / 91.0% line coverage** across `/lib` (`92.1%` on `/lib/finance`), plus **3 Playwright E2E tests** verified against the live production URL.

---

## Edge-Case Checklist Mapped to Tests

| Edge Case                                                                          | Unit / Property Test                        | E2E Test                      |
| ---------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------- |
| Equal split remainders (`100/3`, `1/3`, `10001/7`)                                 | `tests/unit/finance.test.ts`                | —                             |
| Exact split validation (under/over/exact)                                          | `tests/unit/finance.test.ts`                | —                             |
| Late-joiner exclusion (`Joined Day 4`)                                             | `tests/unit/finance.test.ts`                | `tests/e2e/tripsplit.spec.ts` |
| Early-leaver exclusion (`Left Day 3`)                                              | `tests/unit/finance.test.ts`                | —                             |
| Admin override (`explicit_override`)                                               | `tests/unit/finance.test.ts`                | —                             |
| Payer in split (no self-debt) & subset split                                       | `tests/unit/finance.test.ts`                | —                             |
| Circular debts `A->B->C->A` collapse                                               | `tests/unit/finance.test.ts`                | —                             |
| Greedy-suboptimal case solved by exact DP                                          | `tests/unit/finance.test.ts`                | —                             |
| Large-group fallback (`> 14` members)                                              | `tests/unit/finance.test.ts`                | —                             |
| Planned/fixed costs excluded until confirmed                                       | `tests/unit/finance.test.ts`                | —                             |
| Stop mid-route insert & leg-mode inheritance                                       | `tests/unit/route.test.ts`                  | `tests/e2e/tripsplit.spec.ts` |
| Optimistic-lock conflict detection                                                 | —                                           | `tests/e2e/tripsplit.spec.ts` |
| Property invariants (`sum(shares)==amount`, `sum(nets)==0`, settlement zeroes all) | `tests/unit/finance.test.ts` (`fast-check`) | —                             |

---

## Setup Steps

1. Clone the repo and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase URL, anon key, service role key, and optional `GEMINI_API_KEY`.
3. Push database migrations to Supabase:
   ```bash
   supabase link --project-ref <your-ref>
   supabase db push
   ```
4. Run locally:
   ```bash
   npm run dev
   ```

### Environment Variables

| Variable                        | Scope            | Required | Description                              |
| ------------------------------- | ---------------- | -------- | ---------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Browser + Server | Yes      | Supabase project URL                     |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + Server | Yes      | Supabase anonymous/publishable key       |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server only      | Optional | Service role key for admin scripts       |
| `GEMINI_API_KEY`                | Server only      | Optional | Google Gemini API key for `/api/suggest` |
| `NEXT_PUBLIC_SITE_URL`          | Browser + Server | Yes      | Production URL for share links           |

---

## Declared Open-Source Libraries

- **Next.js** (MIT), **React** (MIT), **TypeScript** (Apache-2.0)
- **Tailwind CSS** (MIT), **lucide-react** (ISC), **clsx** (MIT), **tailwind-merge** (MIT), **class-variance-authority** (Apache-2.0)
- **@supabase/supabase-js**, **@supabase/ssr** (MIT)
- **@tanstack/react-query** (MIT)
- **Recharts** (MIT)
- **@dnd-kit/core**, **@dnd-kit/sortable**, **@dnd-kit/utilities** (MIT)
- **Leaflet** (BSD-2-Clause) + OpenStreetMap tiles
- **date-fns** (MIT), **zod** (MIT), **qrcode** (MIT)
- **Vitest** (MIT), **fast-check** (MIT), **Playwright** (Apache-2.0)
