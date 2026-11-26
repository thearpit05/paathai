# PAATHAI — Privacy Policy & DPDP Act Alignment (Beta v1.0)

**Effective Date:** 2026-11-26  
**Controller:** PAATHAI Mobility Platform  

## 1. Data Collected & Purpose Limitation
- **Account Data:** Name, email address, optional phone number, and city to create and secure your account.
- **Location Data:** Collected **only** when you actively plan routes, track an active trip, submit a hazard report, or trigger SOS. Background location requires separate explicit consent.
- **Safety Data:** Trusted contact names/numbers and active SOS coordinates strictly for emergency sharing.
- **Community Content:** Hazard descriptions and optional photos submitted for road safety awareness.

## 2. Consent & User Rights (India DPDP Act Alignment)
- Explicit consent is captured at registration (`dpdp_consent`).
- Public leaderboards are **opt-in by default** (`leaderboard_opt_in = false`).
- You may withdraw background location consent, opt out of leaderboards, or request account deactivation and data deletion directly in **Profile → Privacy & Settings** (`POST /api/v1/users/me/delete-request`).

## 3. Data Retention & Sharing
- PAATHAI does not sell personal location histories.
- Journey share tokens expire automatically within 1–24 hours.
- Hazard reports carry category-based expiry windows (4 hours to 14 days).
- SOS incidents are never fabricated as sent to police/112; users are instructed to dial 112 directly in emergencies.
