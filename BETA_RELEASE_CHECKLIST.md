# PAATHAI — Android Beta Release Checklist

## Build & Configuration
- [x] Application ID set (`com.paathai.mobile`) in `mobile/app.json`
- [x] Version (`1.0.0-beta.1`) and `versionCode` (`1`) configured
- [x] Branded PNG app icon, adaptive icon, splash icon, and notification icon generated in `mobile/assets/`
- [x] Zero-API-key OpenStreetMap map component (`PaathaiMap.tsx`) replaces Google-Maps-key-dependent `react-native-maps`
- [x] Android permissions & `usesCleartextTraffic: true` verified via `npx expo prebuild --platform android --no-install`
- [x] Runtime-configurable Backend Server URL & health check (`ServerConfigPanel.tsx`) for Render, Cloudflare Tunnel, or hotspot testing
- [x] EAS build profiles (`development`, `preview` APK, `production` AAB) configured in `mobile/eas.json`
- [x] Free Render deployment Blueprint added in `render.yaml`
- [ ] Expo EAS authentication (`eas login`) & `eas build --platform android --profile preview` to download `.apk`
- [ ] Physical device verification completed (login, map rendering, live GPS, SOS, image upload)

## Backend & Security
- [x] API endpoints versioned under `/api/v1`
- [x] Supabase SQL migrations & RLS policies authored
- [x] Backend `pytest` security & transaction test suite passing
- [ ] Production Supabase credentials & HTTPS endpoint configured
- [ ] External SMS/WhatsApp provider wired for automated SOS contact dispatch (currently logs incident and generates share token + `tel:112` button)
