# PAATHAI — Smarter. Safer. Greener.

**PAATHAI** is an Android-first AI-assisted smart mobility, personal travel safety, and sustainability platform built with React Native + Expo + TypeScript, a modular Python/Flask REST API, Supabase PostgreSQL + RLS, and a protected React/Vite Web Admin Console.

---

## Core Features (Beta v1.0)
- **Smart Multi-Modal Routing:** OpenStreetMap/Nominatim geocoding and OSRM route alternatives across Walking, Cycling, Public Transit, Two-Wheeler, and Car.
- **Transparent Safety Scoring:** Corridor hazard evaluation based on community reports, recency decay, and data confidence indicators (with explicit estimate disclaimers).
- **Documented Environmental Impact:** Versioned passenger-km CO2 emission factors (UK DESNZ/DEFRA, IPCC AR6, India GHG Program).
- **Live GPS Trip Tracking:** Foreground location tracking with server-side GPS drift/teleport filtering, speed plausibility checks, and idempotent trip completion.
- **Safety & SOS Workflow:** Trusted contacts (up to 5), token-scoped live journey sharing, SOS incident lifecycle with honest delivery statuses, and one-tap `tel:112` shortcut.
- **Community Hazard Intelligence:** Map & list hazard reports, image upload validation, duplicate proximity detection, community confirmation/dispute votes, and admin moderation.
- **Transactional Eco Rewards & Opt-In Leaderboards:** Immutable `point_transactions` ledger, atomic reward redemption, badges, and privacy-first opt-in leaderboards.
- **Protected Web Admin Console:** Separate React + Vite operations console with RBAC, report moderation, user status controls, points adjustment, SOS monitoring, and immutable audit logs.

---

## Folder Structure
```
paathai/
├── mobile/                 # React Native + Expo + Expo Router (TypeScript)
├── backend/                # Modular Flask REST API (/api/v1/*)
├── admin/                  # Protected Web Admin Dashboard (React + Vite + TS)
├── supabase/migrations/    # PostgreSQL + PostGIS + RLS SQL migrations & seeds
└── *.md                    # Architecture, API, Security, Privacy, Testing & Release docs
```

---

## Prerequisites
- **Node.js** 20+ (tested on `v24.21.0`) & **npm** (`11.19.0`)
- **Python** 3.11+ (tested on `3.11.8`)
- **Git** 2.40+
- **Supabase Project** (for staging/production PostgreSQL + Auth + Storage)
- **Android SDK / `adb`** or **Expo EAS Account** (required for generating and testing Android APK/AAB binaries)

---

## Setup & Running Locally

### 1. Database (Supabase PostgreSQL)
Apply the SQL files in `supabase/migrations/` in numeric order:
1. `0001_initial_schema.sql`
2. `0002_rls_policies.sql`
3. `0003_seed_reference_data.sql`

### 2. Backend (Flask API)
```powershell
cd backend
cp .env.example .env
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```
The API listens on `http://0.0.0.0:5000` with health check at `GET /api/v1/health`.

### 3. Mobile Application (Expo / Android)
```powershell
cd mobile
cp .env.example .env
npm install --legacy-peer-deps
npm run typecheck
npm start
```

### 4. Web Admin Console
```powershell
cd admin
cp .env.example .env
npm install
npm run dev
```

---

## Running Automated Tests
```powershell
# Backend integration & security tests
cd backend
.\.venv\Scripts\python.exe -m pytest tests -v

# Mobile validation & typecheck
cd mobile
npm run typecheck
npm test

# Admin build check
cd admin
npm run build
```

---

## Android Beta Build (EAS)
1. Install EAS CLI (`npm install -g eas-cli`) and authenticate (`eas login`).
2. Configure `EXPO_PUBLIC_API_URL` to your HTTPS production/staging Flask API URL.
3. Build internal preview APK:
   ```powershell
   cd mobile
   eas build --platform android --profile preview
   ```
4. Build production Play Store AAB:
   ```powershell
   eas build --platform android --profile production
   ```
