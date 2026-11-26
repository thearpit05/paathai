# PAATHAI — Android Beta Release Checklist

## Build & Configuration
- [x] Application ID set (`com.paathai.mobile`) in `mobile/app.json`
- [x] Version (`1.0.0-beta.1`) and `versionCode` (`1`) configured
- [x] Android permissions declared (`ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `POST_NOTIFICATIONS`, `CAMERA`, `READ_MEDIA_IMAGES`)
- [x] EAS build profiles (`development`, `preview`, `production`) configured in `mobile/eas.json`
- [ ] Physical Android APK/AAB generated via `eas build` (requires Expo EAS credentials / local Android SDK)
- [ ] Physical device & emulator verification completed (login, map rendering, live GPS, SOS, image upload)

## Backend & Security
- [x] API endpoints versioned under `/api/v1`
- [x] Supabase SQL migrations & RLS policies authored
- [x] Backend `pytest` security & transaction test suite passing
- [ ] Production Supabase credentials & HTTPS endpoint configured
- [ ] External SMS/WhatsApp provider wired for automated SOS contact dispatch (currently logs incident and generates share token + `tel:112` button)
