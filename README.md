# Gym Owner Management Console

Full-stack gym management web application built for **Gym Management** to manage members, subscriptions, fee dues, expenses, daily attendance, group classes, trial bookings, enquiries, and profit analytics.

## Features

- **Dashboard & Analytics**: Revenue, expenses, net profit, overdue/due-soon alerts, and monthly trend charts.
- **Members & Subscriptions**: Member profiles, admission workflow, freeze/resume controls, body stat logs, subscription period history, and renewal tracking.
- **Fees & Receipts**: Fee collection with discounts, admission fees, PT add-ons, sequential receipt generation, printable receipts with verification QR, and WhatsApp reminder links.
- **Classes & Trial Bookings**: Group class templates, dated session scheduling with capacity bars, member & walk-in/lead trial bookings, automatic waitlist promotion on cancellation, session roster check-in, and one-tap trial-to-member conversion.
- **Enquiries & Lead Pipeline**: Walk-in, Instagram, Referral, and Google lead tracking across stages (`new`, `contacted`, `trial`, `joined`, `lost`) with quick **Book Trial** and **Join** actions.
- **Attendance & Retention**: One-tap daily check-ins (also synced automatically when checking into a class session) and absence follow-up list.
- **Expenses, Plans & Reports**: Categorized expense tracking (recurring and one-time), membership plan management (soft-archived when linked to records), monthly reports, and print/PDF view.
- **Authentication & Cloud Persistence**: Google sign-in via Firebase Auth with server-verified ID tokens and workspace-isolated PostgreSQL storage via Drizzle ORM.
- **Installable PWA & Dark Mode**: Responsive mobile-first layout, install prompt, splash screen, offline indicator, and light/dark theme toggle synced to settings.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v6, Zustand v5, Recharts v3, React Hook Form + Zod, Lucide Icons, Motion, Sonner, `@fontsource/sora`
- **Backend**: Node.js, Express 4 (`server.ts` via `tsx`), Zod input validation, Firebase Admin SDK (Bearer ID token verification)
- **Database**: PostgreSQL (Cloud SQL) with Drizzle ORM (`pg`, `drizzle-orm`, `drizzle-kit`)
- **PWA**: `vite-plugin-pwa`

## Project Structure

```text
├── public/
│   ├── assets/aistudio/bodylanguage_6b6c51f0.png   # Gym logo
│   └── icon.svg, pwa-*.png, apple-touch-icon.png   # PWA icons
├── src/
│   ├── app/AppShell.tsx              # Sidebar, mobile bottom nav, search & fee alerts
│   ├── components/                   # Reusable UI, common, mobile, and PWA components
│   ├── db/
│   │   ├── schema.ts                 # Drizzle PostgreSQL schema (14 tables)
│   │   ├── drizzle.config.ts         # Drizzle Kit config (uses SQL_ADMIN_* creds)
│   │   ├── index.ts                  # Lazy pg.Pool connection (uses SQL_* creds)
│   │   ├── gymService.ts             # Transactional data-access layer
│   │   └── seedServer.ts             # First-login sample data & class schedule seeder
│   ├── features/
│   │   ├── auth/LoginPage.tsx
│   │   ├── dashboard/DashboardPage.tsx
│   │   ├── members/                  # Members list, profile, admission/edit sheet
│   │   ├── classes/ClassesPage.tsx   # Schedule, Trial Bookings, Class Templates
│   │   ├── fees/                     # Fee dues & Collect Fee flow
│   │   ├── expenses/                 # Expense list & form sheet
│   │   ├── attendance/AttendancePage.tsx
│   │   ├── plans/PlansPage.tsx
│   │   ├── enquiries/EnquiriesPage.tsx
│   │   ├── reports/ReportsPage.tsx
│   │   └── settings/SettingsPage.tsx
│   ├── lib/                          # API client, Firebase client/admin, fee math, receipts
│   ├── middleware/auth.ts            # Express Firebase token verification middleware
│   ├── store/useGymStore.ts          # Backend-synced Zustand store
│   └── types/index.ts                # Shared TypeScript domain interfaces
├── server.ts                         # Express API + Vite dev middleware / static SPA server
├── index.html
├── vite.config.ts
└── .env.example
```

## Database Schema Overview

Defined in `src/db/schema.ts` using PostgreSQL (`drizzle-orm/pg-core`):

| Table | Purpose |
| --- | --- |
| `users` | Authenticated Google accounts (`uid`, `email`, `display_name`, `role`) |
| `gyms` | Gym profile, branding, WhatsApp template, reminder threshold, and atomic sequences |
| `trainers` | Coach directory and specialties |
| `membership_plans` | Core membership durations and Personal Training add-ons |
| `members` | Member directory, contact info, assigned plan/trainer, and status |
| `member_body_stats` | Timestamped weight, body fat %, and waist measurements |
| `subscriptions` | Normalized membership periods (active, frozen, expired, superseded) |
| `payments` | Fee collection invoices/receipts linked to member and subscription |
| `expenses` | Operational expenses by category and payment mode |
| `attendance_records` | Daily floor check-ins (unique per member per day) |
| `enquiries` | Prospect leads pipeline and trial conversion links |
| `classes` | Reusable group class templates (category, trainer, duration, capacity, room) |
| `class_sessions` | Scheduled dated occurrences of classes |
| `class_bookings` | Member and guest/lead trial reservations with waitlist status |

## Environment Variables

Copy `.env.example` to `.env` and fill in your PostgreSQL connection parameters (never commit real secrets):

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"

SQL_HOST=
SQL_DB_NAME=
SQL_USER=
SQL_PASSWORD=
SQL_ADMIN_USER=
SQL_ADMIN_PASSWORD=
```

Copy `firebase-applet-config.example.json` to `firebase-applet-config.json` in the project root and populate it with your Firebase web app config (`projectId`, `apiKey`, `authDomain`, etc.) for Google sign-in and server-side ID token verification. `firebase-applet-config.json` is listed in `.gitignore` so it is not committed to GitHub.

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Push the PostgreSQL schema**

   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts --force
   ```

3. **Run the development server**

   ```bash
   npm run dev
   ```

   Runs the full-stack Express + Vite server on `http://localhost:3000`.

4. **Type-check and build for production**

   ```bash
   npm run lint
   npm run build
   npm start
   ```

On first Google sign-in, the app automatically initializes your gym workspace in PostgreSQL with sample trainers, plans, members, subscriptions, expenses, enquiries, classes, sessions, and trial bookings. You can reset sample data anytime from **Settings → Reset Demo Data**.

## Security Notes

- All `/api/*` data routes (except `/api/health`) require a valid Firebase Auth Bearer ID token verified by `firebase-admin`.
- Every database query is scoped to the authenticated user's `gym_id` and uses parameterized Drizzle ORM queries with Zod input validation.
- Database credentials stay strictly server-side; raw tokens and secrets are never persisted in browser storage.

## Location

**Body language Gym**  
Sanghvi Garden, A-1, Manpada Road, Near Union Bank, Sagaon, Sudama Nagar, Dombivli East, Thane, Maharashtra 421203  
[View on Google Maps](https://www.google.co.in/maps/place/Body+language+Gym/@19.1961912,73.0944218,18.5z/data=!4m6!3m5!1s0x3be7954059e62ba3:0x4896c44ae9019ae3!8m2!3d19.1961501!4d73.0933809!16s%2Fg%2F11xs_kjbd_)
