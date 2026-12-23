# DRT Setup & Deployment Guide (GitHub + Vercel + Supabase)

This guide covers everything needed to connect **Daily Routine Tracker (DRT)** to your own **GitHub**, **Supabase**, and **Vercel** accounts without exposing secrets.

---

## 1. Prerequisites
- Node.js 20+ (LTS) and npm
- Git
- A **Supabase** project
- A **GitHub** repository
- A **Vercel** account (connected to your GitHub repo)
- A custom **SMTP** provider (for production user verification, invitation setup emails, and password resets)

---

## 2. Local Development Setup

1. Install dependencies:
   ```sh
   npm install
   ```
2. Copy `.env.example` to `.env.local` (never commit `.env` or `.env.local`):
   ```sh
   cp .env.example .env.local
   ```
3. Fill in your Supabase public keys in `.env.local`:
   - `VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY`
4. Start the local development server:
   ```sh
   npm run dev
   ```
   - Even without Supabase env vars configured, **View Only** mode (`/demo` or clicking **View Only** on `/login`) runs completely in memory.

---

## 3. Supabase Project Setup

### A. Database Migrations & Storage
Run both SQL migrations in `supabase/migrations/` against your Supabase project (via `supabase db push` or the Supabase SQL Editor in exact timestamp order):
1. `supabase/migrations/20261208000001_initial_schema.sql`
2. `supabase/migrations/20261208000002_rls_and_storage.sql`

These create all 11 tables, constraints, indexes, strict per-user RLS policies (blocking disabled accounts and owner cross-user reads), and the private `avatars` storage bucket.

### B. Authentication & SMTP Settings
In **Supabase Dashboard → Authentication**:
1. **Sign-Up / Providers → Email**:
   - Disable open public sign-up (`enable_signup = false` in `supabase/config.toml`; registration is handled exclusively via the `invitations` Edge Function).
   - Enable email confirmations (`Confirm email` ON).
2. **URL Configuration**:
   - **Site URL**: `https://your-site.vercel.app` (or `http://localhost:5173` locally)
   - **Redirect URLs**:
     - `https://your-site.vercel.app/login`
     - `https://your-site.vercel.app/set-password`
     - `http://localhost:5173/login`
     - `http://localhost:5173/set-password`
3. **Custom SMTP** (required before adding real users; Supabase's built-in mailer only sends to project team members):
   - Configure your SMTP host, port, username, password, and verified sender email in **Authentication → SMTP Settings**.

### C. Edge Function Secrets & Deployment
Set these secrets in **Supabase Dashboard → Edge Functions → Secrets** (or `supabase secrets set`):
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (**server-only — NEVER prefix with `VITE_`**)
- `OWNER_BOOTSTRAP_SECRET` (a long random secret you generate for one-time owner creation)
- `APP_ORIGIN` (e.g., `https://your-site.vercel.app`)
- Optional `INVITE_PEPPER` (long random string for HMAC-hashing invitation passwords)

Deploy all 8 Edge Functions:
```sh
supabase functions deploy owner-setup --no-verify-jwt
supabase functions deploy auth-login --no-verify-jwt
supabase functions deploy invitations --no-verify-jwt
supabase functions deploy admin-users --no-verify-jwt
supabase functions deploy save-progress --no-verify-jwt
supabase functions deploy sync-history --no-verify-jwt
supabase functions deploy profile-update --no-verify-jwt
supabase functions deploy delete-user-data --no-verify-jwt
```
> Note: All authenticated Edge Functions perform strict JWT verification and active-account status checks internally via `requireActiveUser()` in `supabase/functions/_shared/supabaseAdmin.ts`.

---

## 4. Initial Owner Account Setup (Secure, No Hardcoded Password)
1. Open `/owner-setup` on your deployed app (or local app connected to Supabase).
2. Enter your `OWNER_BOOTSTRAP_SECRET`, desired owner username, unique owner email, and initial password.
3. Visit `/owner-login` and sign in with that username and initial password.
4. You will be immediately required to set a new personal password on `/set-password` before entering DRT.
5. After setup, optionally remove or rotate `OWNER_BOOTSTRAP_SECRET`.

---

## 5. GitHub & Vercel Deployment

### GitHub
1. Create a fresh private GitHub repository.
2. Push your local repository:
   ```sh
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git branch -M main
   git push -u origin main
   ```

### Vercel
1. Import the GitHub repository in **Vercel → Add New Project**.
2. Vercel automatically detects `vercel.json` (`framework: vite`, `buildCommand: npm run build`, `outputDirectory: dist`, SPA rewrites, and PWA headers for `/sw.js` & `/manifest.webmanifest`).
3. Add Environment Variables in **Vercel → Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. Deploy.

---

## 6. Verification Commands
```sh
npm run typecheck
npm test
npm run build
```
