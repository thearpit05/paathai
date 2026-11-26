# PAATHAI — Deployment Guide

## 1. Supabase Setup
1. Create a Supabase project and enable `postgis` extension.
2. Execute `supabase/migrations/0001_initial_schema.sql`, `0002_rls_policies.sql`, and `0003_seed_reference_data.sql`.
3. Create a Storage bucket named `hazard-evidence` for community report photos.
4. Promote your initial operator account by inserting a row in `admin_roles (user_id, role)` with `'super_admin'`.

## 2. Backend Deployment (Flask + Gunicorn)
Configure production environment variables (`ALLOW_LOCAL_AUTH=false`, `DEMO_MODE=false`, `DATABASE_URL`, `SUPABASE_JWT_SECRET`, `APP_SECRET_KEY`, `CORS_ORIGINS`):
```bash
gunicorn -w 2 -b 0.0.0.0:5000 "app:create_app()"
```

## 3. Admin Web Deployment
Build `admin/dist/` via `npm run build` with `VITE_API_URL` pointing to the HTTPS API URL, and host on Vercel, Cloudflare Pages, or Nginx behind HTTPS.

## 4. Android Mobile Build
Configure `mobile/.env` with `EXPO_PUBLIC_API_URL=https://api.yourdomain.com/api/v1` and run `eas build --platform android --profile preview`.
