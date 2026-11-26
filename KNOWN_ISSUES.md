# PAATHAI — Known Issues & Feature Maturity Matrix

## Feature Maturity Classification

| Feature | Classification | Notes |
|---|---|---|
| Auth, Profiles, Preferences, DPDP Privacy | **Beta-ready** | Local JWT verified in tests; Supabase Auth JWT verification implemented, awaiting live Supabase project credentials. |
| Geocoding & Route Alternatives | **Beta-ready** | Real Nominatim + OSRM integration; public endpoints have rate limits—production scale requires dedicated OSRM/Nominatim or commercial provider. |
| Route Safety Scoring | **Beta-ready (Estimate)** | Deterministic corridor scoring from community reports with explicit confidence & disclaimer; municipal crime/streetlight feeds not yet integrated. |
| Environmental Impact Engine | **Beta-ready** | Documented `2024.1` emission factors; clearly labeled as estimates vs passenger car baseline. |
| Live GPS Trip Tracking | **Beta-ready** | Server-side drift/speed validation implemented & tested; requires physical Android device field test. |
| SOS & Trusted Contacts | **Beta-ready (Partial Delivery)** | Backend incident state machine & trusted contacts CRUD work; automated SMS gateway is **Not yet integrated** (honestly recorded as `not_configured`; app provides `tel:112` shortcut + share token). |
| Community Hazard Reporting | **Beta-ready** | Validation, duplicate check, voting, and admin verification work; local disk image storage used when Supabase Storage bucket creds are absent. |
| Rewards, Ledger & Leaderboard | **Beta-ready** | Transactional DB ledger, idempotent redemption, and opt-in privacy verified in automated tests. |
| Web Admin Console | **Beta-ready** | RBAC, moderation, SOS monitoring, and audit logs implemented. |
| Android APK / AAB Binary | **Ready for EAS Build (Auth Required)** | `adb`, `java`, `gradle`, and `ANDROID_HOME` are not installed locally, and `npx eas-cli whoami` reported `Not logged in`. Android native project generation (`expo prebuild --platform android`) succeeded cleanly; run `npx eas-cli login` then `npx eas-cli build --platform android --profile preview` inside `mobile/` to produce the downloadable `.apk`. |
