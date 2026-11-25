# PAATHAI — Product Requirements Specification (v1.0 Beta)

**Product:** PAATHAI — *Smarter. Safer. Greener.*  
**Platform:** Android-first mobile app (React Native + Expo) + Flask API + Supabase PostgreSQL + Web Admin Dashboard  

---

## 1. Product Pillars

1. **Mobility Intelligence:** Real multi-modal routing, alternative comparison, and transparent confidence indicators.
2. **Personal Travel Safety:** Transparent route safety estimation, trusted contacts, live journey sharing, and SOS workflow.
3. **Community Intelligence:** Map-based crowd hazard reporting with moderation, confirmation, and expiry.
4. **Environmental Sustainability:** Versioned emission-factor calculations distinguishing estimated savings from measured emissions.
5. **Rewards & Engagement:** Immutable green points ledger, transactional reward redemption, badges, and opt-in leaderboards.

## 2. Core User Journeys (Beta v1.0)

| Journey | End-to-End Flow | Acceptance Rule |
|---|---|---|
| 1. Onboarding & Auth | Splash → Onboarding (3 slides) → Register/Login → Email Verification → Permission Intro → Location Consent → Home | Real Supabase/JWT session, secure token store, protected routes |
| 2. Smart Travel | Home → Plan Trip → Source/Destination Search → Transport Mode → Route Alternatives → Route Selection | Real geocoding & routing APIs; honest error state on outage; no fabricated routes |
| 3. Travel Tracking | Start Trip → Live GPS Tracking → Progress/ETA → Complete Trip → Trip Summary | Backend validation of distance/duration before completion or points award |
| 4. Safety & SOS | Add Trusted Contact → Share Journey → Activate SOS (countdown/fast trigger) → Track Status → Cancel/Resolve | Honest notification delivery states; real backend incident record |
| 5. Community | Crowd Insights → Nearby Reports → Submit Hazard (+ optional image) → Track Verification Status | Unverified reports clearly marked `pending`/`under_review`; rate limited |
| 6. Sustainability | Complete Eligible Trip → Versioned Emission Calculation → Transactional Points Award → Dashboard | Server-side calculation; idempotent trip completion |
| 7. Rewards | View Balance → Browse Rewards → Redeem → View Redemption History | Atomic DB transaction preventing negative balance / double redemption |
| 8. Administration | Admin Login → Review/Verify/Reject Reports → Manage Rewards → Monitor SOS → View Audit Logs | Strict RBAC; immutable `audit_logs` |

## 3. Navigation & Screen Requirements

- **5 Primary Bottom Tabs:** `Home`, `Rank` (Leaderboard), `Dashboard`, `Profile`, `About`.
- **Auth Stack:** Splash, Onboarding (1–3), Login, Register, Forgot Password, Email Verification, Permission Intro, Location Permission.
- **Secondary Stack Screens:** Plan Your Trip, Transport Preferences, Route Results, Ride Tracking, Trip Summary, Crowd Insights, Rewards, Saved Routes, Notifications, Settings, Trusted Contacts, SOS Active View.

## 4. Non-Functional Requirements

- **Security & Privacy (DPDP Act alignment):** HTTPS in production, RLS on sensitive tables, no service-role keys in mobile/admin bundles, explicit consent for foreground/background location, account & data deletion workflow, log redaction.
- **Reliability & Performance:** Low-end Android responsiveness, paginated lists, GPS polling only during active trips, explicit separation of `demo_mode` from production mode (production never silently falls back to mock data).
- **Honest Status Classification:** Every module tracked as `Production-ready`, `Beta-ready`, `Experimental`, `Simulated`, or `Not yet integrated`.
