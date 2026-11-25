# PAATHAI — System Architecture

## 1. High-Level Topology

```
+---------------------------+        HTTPS / REST (JSON)        +-----------------------------+
|  Mobile App (Android)     | --------------------------------> |  Flask Modular Monolith     |
|  React Native + Expo      |    Bearer JWT + Request ID        |  /api/v1/* Blueprints       |
|  Expo Router + TS         |                                   |  Services + Validation      |
+---------------------------+                                   +-----------------------------+
      |             |                                                  |               |
      | Auth /      | Map Tiles / GPS                                  | Service Role  | HTTP Adapters
      | Storage     |                                                  v               v
      v             v                                           +-------------+  +--------------+
+------------+  +---------------+                               | Supabase    |  | OSRM /       |
| Supabase   |  | OSM / Native  |                               | PostgreSQL  |  | Nominatim    |
| Auth       |  | Maps & GPS    |                               | + RLS       |  | Providers    |
+------------+  +---------------+                               +-------------+  +--------------+
                                                                       ^
+---------------------------+        HTTPS / REST (Admin JWT)          |
|  Admin Web Dashboard      | -----------------------------------------+
|  React + Vite + TS        |        via Flask /api/v1/admin/*
+---------------------------+
```

## 2. Repository Structure

```
paathai/
├── mobile/                 # React Native + Expo + TypeScript Android-first app
├── backend/                # Modular Flask REST API (/api/v1/*)
├── admin/                  # Protected Web Admin Dashboard (React + Vite + TypeScript)
├── supabase/
│   └── migrations/         # Version-controlled PostgreSQL + PostGIS + RLS SQL migrations
├── docs/                   # Additional reference specifications
└── *.md                    # Project audit, architecture, security, API, and status docs
```

## 3. Backend Modular Monolith (`backend/app/`)

- **Blueprints:** `auth`, `users`, `routes`, `trips`, `location`, `safety`, `sos`, `crowd`, `rewards`, `badges`, `leaderboard`, `analytics`, `notifications`, `admin`.
- **Layers per domain:** `routes.py` (HTTP transport) → `schemas.py` (Pydantic/validation) → `service.py` (business logic & transactions) → `models.py` (SQLAlchemy ORM).
- **Cross-cutting (`common/`, `middleware/`):**
  - Standardized JSON envelope: `{"success": bool, "data": ..., "message": str, "error": ...}`
  - Request ID middleware & structured JSON logging with secret/PII redaction
  - Rate limiting (per-IP & per-user for auth, reporting, SOS)
  - JWT authentication + RBAC (`user`, `moderator`, `admin`, `super_admin`)
  - Replaceable external provider interfaces (`RoutingProvider`, `GeocodingProvider`, `NotificationDispatcher`)

## 4. Mobile Architecture (`mobile/`)

- **Routing:** `expo-router` with `(auth)`, `(tabs)` (5 tabs), and nested feature stacks (`trips/`, `safety/`, `crowd/`, `rewards/`, `profile/`).
- **State:** `TanStack Query` (server cache), `Zustand` (auth/session/active-trip/preferences state), `React Hook Form` + `Zod` (forms), `expo-secure-store` (sensitive tokens).
- **Design System:** Central `src/design-system/` with PAATHAI palette (`#1EA363` primary green, `#123D30` dark forest, `#0A1F44` navy, `#F4F6F9` background), typography scale, spacing, light/dark theme tokens, and accessible reusable components.

## 5. Admin Web Architecture (`admin/`)

- Separate React + TypeScript application communicating strictly with `/api/v1/admin/*`.
- Protected by admin role authentication; never exposes admin screens inside the mobile client.
- Covers user management, hazard verification/rejection, reward CRUD & redemptions, manual points adjustment with mandatory reason, SOS incident monitoring, platform analytics, and immutable audit log viewer.
