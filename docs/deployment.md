# Production Deployment Guide

Target stack:
- **Backend**: Render (Node.js Web Service)
- **Frontend**: Vercel (Vite React SPA)
- **Database**: MongoDB Atlas

---

## 1. Cookie & CORS Architecture

The backend issues `HttpOnly`, `SameSite=Lax`, `Secure` (in `NODE_ENV=production`) refresh cookies scoped to `/api/v1/auth`.

If the frontend (`*.vercel.app`) and backend (`*.onrender.com`) are hosted on different domains without a proxy, browsers treat them as **cross-site** and will block `SameSite=Lax` refresh cookies on `POST /api/v1/auth/refresh` and `POST /api/v1/auth/logout`.

**Recommended setup (configured in root `vercel.json`):**
1. Vercel proxies `/api/:path*` to your Render backend URL (`https://<your-render-service>.onrender.com/api/:path*`).
2. Vercel sets `VITE_API_BASE_URL=/` so all browser API requests are **same-origin**.
3. Render sets `WEB_ORIGIN` to your exact Vercel origin (e.g. `https://your-app.vercel.app`), which satisfies both CORS and backend CSRF `Origin` validation.

---

## 2. MongoDB Atlas Setup

1. Create a dedicated database user with `readWrite` permission on the application database only (not cluster-wide admin).
2. Restrict Network Access to your Render outbound IPs (or `0.0.0.0/0` only if using Render free tier dynamic IPs, paired with strong credentials).
3. Include the database name in `MONGODB_URI`, e.g.:
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/personal-learning-system?retryWrites=true&w=majority`
4. Enable automated continuous backups or scheduled snapshots in MongoDB Atlas before launching production traffic.

---

## 3. Render Backend Configuration

- **Root Directory**: *(leave empty — monorepo root)*
- **Build Command**: `pnpm install --frozen-lockfile && pnpm --filter @pls/server... build`
- **Start Command**: `pnpm --filter @pls/server start`
- **Health Check Path**: `/api/v1/health`
- **Environment Variables**:
  - `NODE_ENV=production`
  - `MONGODB_URI` *(Atlas connection string)*
  - `JWT_ACCESS_SECRET` *(min 32 random chars)*
  - `JWT_ACCESS_EXPIRES_IN=15m`
  - `REFRESH_TOKEN_SECRET` *(distinct, min 32 random chars)*
  - `REFRESH_TOKEN_EXPIRES_IN=30d`
  - `WEB_ORIGIN` *(comma-separated allowed frontend origins, e.g. `https://your-app.vercel.app`)*
  - `APP_VERSION=0.1.0`

---

## 4. Vercel Frontend Configuration

- **Root Directory**: *(leave empty — monorepo root)*
- **Framework Preset**: Vite
- **Install Command**: `pnpm install --frozen-lockfile`
- **Build Command**: `pnpm --filter @pls/web... build`
- **Output Directory**: `apps/web/dist`
- **Environment Variables**:
  - `VITE_API_BASE_URL=/`
- Update the root `vercel.json` destination URL (`https://pls-server.onrender.com/api/:path*`) to match your actual Render service URL.
