# DispatchIQ — Free-Tier Deployment Guide (Neon + Render + Vercel)

This guide explains how to deploy DispatchIQ for free with automatic GitHub CI/CD: whenever you push commits to `main`, **Vercel** and **Render** automatically rebuild and update your live URLs.

---

## 1. Is This Deployment 100% Free?

**Yes, for an FYP / academic demo, all three platforms have free tiers (no credit card required for basic free tiers on Neon & Vercel, and Render's Free Web Service tier):**

- **Neon (PostgreSQL):** Free tier (0.5 GB storage, auto-suspends when idle, wakes up in ~1–2s).
- **Vercel (React Frontend):** Free Hobby tier (unlimited deployments on `git push`, automatic HTTPS, global CDN).
- **Render (Express Backend + FastAPI ML Service):** Free Web Service tier (automatic `git push` deploys, HTTPS included).
  - **Free-tier caveat:** Render free services spin down after **15 minutes of inactivity**. The first request after sleep takes **30–50 seconds** to wake up. Open the live URL 1–2 minutes before your FYP demo so both services are warm.

---

## 2. Step-by-Step Setup

### Step 1: Provision PostgreSQL on Neon
1. Sign up at [neon.tech](https://neon.tech) and create a project (`dispatchiq`).
2. Copy the **Connection String** (`postgresql://...?sslmode=require`).
3. Run migrations and seed once from your local machine (`backend/`):
   ```powershell
   cd backend
   $env:DATABASE_URL="<PASTE_NEON_CONNECTION_STRING>"
   npx prisma migrate deploy
   npx prisma db seed
   ```

### Step 2: Deploy Backend + ML Service on Render
1. Push your repo to GitHub (if not already pushed).
2. Sign up at [render.com](https://render.com) with GitHub.
3. Click **New + → Blueprint** and select your repository — Render will read [`render.yaml`](../render.yaml) and create both `dispatchiq-backend` and `dispatchiq-ml-service`.
4. After `dispatchiq-ml-service` deploys, copy its HTTPS URL (e.g. `https://dispatchiq-ml-service.onrender.com`).
5. In `dispatchiq-backend` → **Environment**, set:
   - `DATABASE_URL` = your Neon PostgreSQL connection string
   - `ML_SERVICE_URL` = `https://dispatchiq-ml-service.onrender.com`
   - `CORS_ORIGINS` = `https://<your-vercel-app>.vercel.app` (update this right after Step 3!)

### Step 3: Deploy Frontend on Vercel
1. Sign up at [vercel.com](https://vercel.com) with GitHub and import your repository.
2. Vercel automatically detects Vite + [`vercel.json`](../vercel.json) (SPA routing).
3. Add **Environment Variables** in Vercel:
   - `VITE_DATA_SOURCE` = `rest`
   - `VITE_API_BASE_URL` = `https://<your-render-backend>.onrender.com/api/v1`
   - `VITE_SOCKET_URL` = `https://<your-render-backend>.onrender.com`
4. Click **Deploy**, copy your `https://<your-app>.vercel.app` URL, and paste it into Render's `CORS_ORIGINS` env var.

---

## 3. Daily Workflow (Auto-Deploy on `git push`)

Once connected:
- Any time you push changes to your GitHub branch (`git push origin main`):
  - **Vercel** automatically rebuilds and updates the live frontend.
  - **Render** automatically rebuilds and updates the live backend and ML service.
- If you ever change `backend/prisma/schema.prisma`, run `npx prisma migrate deploy` against your Neon `DATABASE_URL`.
