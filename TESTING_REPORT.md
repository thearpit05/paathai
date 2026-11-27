# PAATHAI v1.1 — Testing Report

**Date:** 2026-11-27  
**Scope:** Full v1.0 regression + v1.1 Smart Mobility & Safety Upgrade

| Suite | Command | Scope & Cases Tested | Actual Result |
|---|---|---|---|
| Backend Regression + v1.1 Integration & Security | `.\.venv\Scripts\python.exe -m pytest tests -v` | 10 tests: auth lifecycle, OSRM outage `503` vs route alternatives, GPS drift/speed-spoofing & idempotency, SOS/contacts IDOR, hazard voting & admin RBAC, atomic rewards & opt-in leaderboard, 1-char & partial location autocomplete + proximity + favourites/recents + `503` outage, route comparison tags + transit cost honesty + accessibility unavailable notice, Overpass safe places + `24/7` verification rule, Journey Guardian deviation/stop/delay + deduplication + safe check-in, offline batch sync idempotency, Hindi/English voice assistant + SOS safety guard, travel budget & expenses, AI report draft confirmation, eco challenges + duplicate claim prevention, admin analytics breakdown. | **10 passed in 7.30s** |
| Expo SDK Doctor | `npx --yes expo-doctor` | 18 project & dependency compatibility checks | **18/18 checks passed** |
| Mobile TypeScript | `npm run typecheck` (`tsc --noEmit`) | Strict type checking across all screens, stores, and API clients | **Passed (0 errors)** |
| Mobile Unit Tests | `npm test` (`jest`) | `tests/schemas.test.ts` (4 tests) + `tests/offline.test.ts` (2 tests: offline queue deduplication & flush) | **2 suites, 6 tests passed** |
| Mobile Android Hermes Bundle Export | `npx expo export --platform android` | Metro + Hermes bytecode compilation across all Expo Router screens | **Passed (`2834 modules`, `5.54 MB` `.hbc`)** |
| Admin Production Build | `npm run build` (`tsc && vite build`) | Admin TypeScript & Vite bundle compilation | **Passed (`27 modules`, `1.07s`)** |
